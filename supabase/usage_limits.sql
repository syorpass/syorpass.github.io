-- Limits for public use. Applied to the live project on 2026-12-22.
-- Run after schema.sql, challenges.sql, guests.sql and finished_attempts_guard.sql (it extends one of its policies).
-- Additive: no row is changed or removed, and old rows are not re-checked. Rollback is at the bottom.
-- Check it afterwards with usage_limits_check.sql.
--
-- Why: anyone with a Google account can call the database directly. Without limits one script could fill the free plan's
-- 500 MB in minutes. Per account, in any 24 hours: 5,000 questions started (29 full mocks; the busiest real day by 2026-12-22 was 2,040), 100 runs, 30 challenges
-- hosted. Rows also have a largest size, well above anything the app writes (measured 2026-12-22: largest answer 2.7 KB).

create or replace function private.limit_row_size()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if octet_length(to_jsonb(new)::text) > tg_argv[0]::integer then
    raise exception 'This is too large to save.' using errcode = 'PT413';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_limit_size on public.profiles;
create trigger profiles_limit_size before insert or update on public.profiles for each row execute function private.limit_row_size('16384');
drop trigger if exists setup_drafts_limit_size on public.setup_drafts;
create trigger setup_drafts_limit_size before insert or update on public.setup_drafts for each row execute function private.limit_row_size('16384');
drop trigger if exists attempts_limit_size on public.attempts;
create trigger attempts_limit_size before insert or update on public.attempts for each row execute function private.limit_row_size('131072');
drop trigger if exists attempt_answers_limit_size on public.attempt_answers;
create trigger attempt_answers_limit_size before insert or update on public.attempt_answers for each row execute function private.limit_row_size('24576');
drop trigger if exists challenges_limit_size on public.challenges;
create trigger challenges_limit_size before insert or update on public.challenges for each row execute function private.limit_row_size('16384');

create or replace function private.limit_new_attempts()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  runs integer;
  questions integer;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if tg_op = 'UPDATE' then
    if new.total_questions <> old.total_questions or new.created_at <> old.created_at then
      raise exception 'The size and start of a run cannot change.' using errcode = '42501';
    end if;
    return new;
  end if;
  new.created_at := now();
  if new.total_questions not between 1 and 200 then
    raise exception 'A run has 1 to 200 questions.' using errcode = '22023';
  end if;
  -- One at a time per person, so many requests sent together cannot slip past the count.
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 1));
  select count(*), coalesce(sum(a.total_questions), 0) into runs, questions
    from public.attempts a where a.user_id = new.user_id and a.created_at > now() - interval '24 hours';
  if runs >= 100 or questions + new.total_questions > 5000 then
    raise exception 'That is a lot of practice for one day! Take a break and start a new run later. Your saved runs are safe.' using errcode = 'PT429';
  end if;
  return new;
end;
$$;

drop trigger if exists attempts_limit_new on public.attempts;
create trigger attempts_limit_new before insert or update on public.attempts for each row execute function private.limit_new_attempts();

create or replace function private.limit_new_challenges()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.host_id::text, 2));
  if (select count(*) from public.challenges c where c.host_id = new.host_id and c.created_at > now() - interval '24 hours') >= 30 then
    raise exception 'You have started 30 challenges today. Try again tomorrow.' using errcode = 'PT429';
  end if;
  return new;
end;
$$;

drop trigger if exists challenges_limit_new on public.challenges;
create trigger challenges_limit_new before insert on public.challenges for each row execute function private.limit_new_challenges();

revoke all on function private.limit_row_size() from public, anon, authenticated;
revoke all on function private.limit_new_attempts() from public, anon, authenticated;
revoke all on function private.limit_new_challenges() from public, anon, authenticated;

-- A run holds as many answers as it has questions. (Same policy as finished_attempts_guard.sql plus the position rule.)
alter policy "attempt answers are owned by the signed in user" on public.attempt_answers
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.attempts a
     where a.id = attempt_id and a.user_id = (select auth.uid())
       and attempt_answers.position >= 0 and attempt_answers.position < a.total_questions
  )
);

-- Rollback (loses no data). Then run the two "alter policy" statements in finished_attempts_guard.sql again.
-- drop trigger if exists profiles_limit_size on public.profiles;
-- drop trigger if exists setup_drafts_limit_size on public.setup_drafts;
-- drop trigger if exists attempts_limit_size on public.attempts;
-- drop trigger if exists attempt_answers_limit_size on public.attempt_answers;
-- drop trigger if exists challenges_limit_size on public.challenges;
-- drop trigger if exists attempts_limit_new on public.attempts;
-- drop trigger if exists challenges_limit_new on public.challenges;
-- drop function if exists private.limit_row_size();
-- drop function if exists private.limit_new_attempts();
-- drop function if exists private.limit_new_challenges();

-- Submitted exams stay submitted. Applied to the live project on 2026-12-22.
-- Run after schema.sql, admin_console.sql and guests.sql. Additive: no row or table is changed or removed; two policies
-- are replaced by stricter ones and one unused grant is withdrawn. Rollback is at the bottom.
-- Check it afterwards with finished_attempts_guard_check.sql.
--
-- Rules enforced here for requests from the browser (roles anon and authenticated):
-- * A submitted or timed_out attempt no longer changes. Sending the same submit again succeeds and changes nothing.
-- * Its answers no longer change, except late answers that belong to that submit: nothing newer than the submit, nothing
--   that goes backwards, and the answers must add up to the recorded score.
-- * Anything else fails with code PT409 (HTTP 409); the app then loads the saved result.
-- * Answers and pauses can only point at the caller's own attempt.
-- Owners can still delete a whole attempt. The admin functions and the SQL editor run as the table owner, so they are
-- not affected.

create or replace function private.guard_finished_attempt()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') or old.status not in ('submitted', 'timed_out') then
    return new;
  end if;
  if (new.status, new.submitted_at, new.score, new.percent, new.timed_out)
     is not distinct from (old.status, old.submitted_at, old.score, old.percent, old.timed_out) then
    return old;
  end if;
  raise exception 'This attempt was already submitted.' using errcode = 'PT409';
end;
$$;

-- Named to run before attempts_touch_updated_at (triggers run in name order).
drop trigger if exists attempts_guard_finished on public.attempts;
create trigger attempts_guard_finished before update on public.attempts
for each row execute function private.guard_finished_attempt();

create or replace function private.guard_finished_answers()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  finished uuid[];
begin
  if current_user not in ('anon', 'authenticated') then return null; end if;

  if tg_op = 'INSERT' then
    -- Every answer row is made when the attempt starts, so a finished attempt never gains one.
    if exists (
      select 1 from new_rows n join public.attempts a on a.id = n.attempt_id
       where a.status in ('submitted', 'timed_out')
    ) then
      raise exception 'This attempt was already submitted.' using errcode = 'PT409';
    end if;
    return null;
  end if;

  -- A row moved to another attempt or question has no match in the join below.
  if exists (
    select 1 from old_rows o
     where not exists (select 1 from new_rows n where n.attempt_id = o.attempt_id and n.question_id = o.question_id)
  ) then
    raise exception 'An answer cannot move to another question.' using errcode = '42501';
  end if;

  select array_agg(distinct a.id) into finished
    from new_rows n
    join old_rows o on o.attempt_id = n.attempt_id and o.question_id = n.question_id
    join public.attempts a on a.id = n.attempt_id
   where a.status in ('submitted', 'timed_out')
     and (to_jsonb(n) - 'updated_at') is distinct from (to_jsonb(o) - 'updated_at');
  if finished is null then return null; end if;

  if exists (
    select 1
      from new_rows n
      join old_rows o on o.attempt_id = n.attempt_id and o.question_id = n.question_id
      join public.attempts a on a.id = n.attempt_id
     where a.id = any (finished)
       and (
         (n.prompt, n.choices, n.correct_choice, n.position) is distinct from (o.prompt, o.choices, o.correct_choice, o.position)
         or n.last_answered_at > a.submitted_at
         or n.last_seen_at > a.submitted_at
         or coalesce(n.last_answered_at, '-infinity') < coalesce(o.last_answered_at, '-infinity')
         or coalesce(n.last_seen_at, '-infinity') < coalesce(o.last_seen_at, '-infinity')
         or n.time_spent_seconds < o.time_spent_seconds
         or n.visit_count < o.visit_count
         or n.answer_changes < o.answer_changes
       )
  ) or exists (
    select 1 from public.attempts a
     where a.id = any (finished)
       and a.score is distinct from (
         select count(*) from public.attempt_answers x where x.attempt_id = a.id and x.selected_choice = x.correct_choice
       )
  ) then
    raise exception 'This attempt was already submitted.' using errcode = 'PT409';
  end if;
  return null;
end;
$$;

-- Statement triggers: an upsert reports the rows it really inserted and the rows it really updated separately.
drop trigger if exists attempt_answers_guard_insert on public.attempt_answers;
create trigger attempt_answers_guard_insert after insert on public.attempt_answers
referencing new table as new_rows
for each statement execute function private.guard_finished_answers();

drop trigger if exists attempt_answers_guard_update on public.attempt_answers;
create trigger attempt_answers_guard_update after update on public.attempt_answers
referencing old table as old_rows new table as new_rows
for each statement execute function private.guard_finished_answers();

revoke all on function private.guard_finished_attempt() from public, anon, authenticated;
revoke all on function private.guard_finished_answers() from public, anon, authenticated;

-- The app only deletes whole attempts; the cascade that removes their answers does not need this grant.
revoke delete on public.attempt_answers from authenticated;

-- A foreign key ignores row security, so without this a member could hang rows on someone else's attempt.
alter policy "attempt answers are owned by the signed in user" on public.attempt_answers
using ((select auth.uid()) = user_id)
with check (
  (select auth.uid()) = user_id
  and exists (select 1 from public.attempts a where a.id = attempt_id and a.user_id = (select auth.uid()))
);

alter policy "pause events are owned by the signed in user" on public.pause_events
using ((select auth.uid()) = user_id)
with check (
  (select auth.uid()) = user_id
  and exists (select 1 from public.attempts a where a.id = attempt_id and a.user_id = (select auth.uid()))
);

-- Rollback (returns to schema.sql behaviour, loses no data)
-- drop trigger if exists attempts_guard_finished on public.attempts;
-- drop trigger if exists attempt_answers_guard_insert on public.attempt_answers;
-- drop trigger if exists attempt_answers_guard_update on public.attempt_answers;
-- drop function if exists private.guard_finished_attempt();
-- drop function if exists private.guard_finished_answers();
-- grant delete on public.attempt_answers to authenticated;
-- alter policy "attempt answers are owned by the signed in user" on public.attempt_answers using (auth.uid() = user_id) with check (auth.uid() = user_id);
-- alter policy "pause events are owned by the signed in user" on public.pause_events using (auth.uid() = user_id) with check (auth.uid() = user_id);

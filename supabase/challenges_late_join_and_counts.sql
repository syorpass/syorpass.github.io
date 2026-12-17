-- Late joiners in live games, and up to 200 questions. Written 2026-12-17; NOT applied until the project owner approves.
-- Run after live_challenges.sql. Safe to rerun. Rollback is at the bottom.
--
-- 1. Late join, Kahoot-style: join_challenge() no longer refuses a live game that has started. A late joiner enters
--    at the current question. The existing rules cover the rest:
--    * submit_challenge_answer() accepts only the open live question, so past questions cannot be answered.
--    * Questions answered before the join have no answer row, which counts as unanswered and 0 points.
--    * A game that has ended, revealed (deadline passed) or reached 'done' still refuses every new player.
--    * The 20-player cap still applies.
-- 2. Question counts: a challenge may have 5 to 200 questions (was 5 to 30); a live game at most 100, because a live
--    question takes about 75 s with its countdown, answer and board screens and a live game closes after 3 hours.
--    Both table checks are only loosened.

-- ---- 1. Joining a started live game ----
create or replace function private.join_challenge(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.challenges%rowtype;
  who record;
begin
  if auth.uid() is null then
    raise exception 'Sign in to join a challenge.' using errcode = '42501';
  end if;

  select * into target from public.challenges
  where code = upper(btrim(coalesce(p_code, '')))
  for update;

  if not found or target.ended_at is not null or target.deadline <= now() or target.live_phase = 'done' then
    raise exception 'That code is wrong or the challenge has ended.' using errcode = 'P0002';
  end if;

  if exists (select 1 from public.challenge_players where challenge_id = target.id and user_id = auth.uid()) then
    return jsonb_build_object('id', target.id, 'already_joined', true);
  end if;

  if (select count(*) from public.challenge_players where challenge_id = target.id) >= 20 then
    raise exception 'This challenge is full (20 players).' using errcode = '55000';
  end if;

  select * into who from private.challenge_identity();
  insert into public.challenge_players (challenge_id, user_id, display_name, badge)
  values (target.id, auth.uid(), who.display_name, who.badge);

  return jsonb_build_object('id', target.id, 'already_joined', false);
end;
$$;

-- create or replace keeps the existing grants; restated so a rerun on a fresh database is the same.
revoke all on function private.join_challenge(text) from public, anon;
grant execute on function private.join_challenge(text) to authenticated;


-- ---- 2. Up to 200 questions, 100 live ----
alter table public.challenges drop constraint if exists challenges_question_ids_check;
alter table public.challenges add constraint challenges_question_ids_check check (cardinality(question_ids) between 5 and 200);
alter table public.challenge_answers drop constraint if exists challenge_answers_question_index_check;
alter table public.challenge_answers add constraint challenge_answers_question_index_check check (question_index between 0 and 199);

-- Same as live_challenges.sql except the two count checks; same signature, so its grants and the public wrapper stay.
create or replace function private.create_challenge(
  p_title text,
  p_question_ids text[],
  p_question_timers integer[],
  p_question_types text[],
  p_hours integer,
  p_mode text default 'async'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
  new_code text;
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  tries integer := 0;
  who record;
  chosen_mode text := coalesce(p_mode, 'async');
begin
  if auth.uid() is null then
    raise exception 'Sign in to create a challenge.' using errcode = '42501';
  end if;
  if chosen_mode not in ('async', 'live') then
    raise exception 'A challenge is either async or live.' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_question_ids), 0) not between 5 and 200 then
    raise exception 'A challenge has 5 to 200 questions.' using errcode = '22023';
  end if;
  if chosen_mode = 'live' and cardinality(p_question_ids) > 100 then
    raise exception 'A live game has at most 100 questions.' using errcode = '22023';
  end if;
  if cardinality(p_question_timers) <> cardinality(p_question_ids)
     or exists (select 1 from unnest(p_question_timers) t where t < 10 or t > 180) then
    raise exception 'Each question needs a timer between 10 and 180 seconds.' using errcode = '22023';
  end if;
  if (select count(distinct q) from unnest(p_question_ids) q) <> cardinality(p_question_ids) then
    raise exception 'Questions in a challenge must be different.' using errcode = '22023';
  end if;
  if p_hours is null or p_hours < 1 or p_hours > 72 then
    raise exception 'The deadline must be 1 to 72 hours away.' using errcode = '22023';
  end if;

  loop
    new_code := '';
    for i in 1..6 loop
      new_code := new_code || substr(alphabet, 1 + floor(random() * length(alphabet))::integer, 1);
    end loop;
    exit when not exists (select 1 from public.challenges where code = new_code);
    tries := tries + 1;
    if tries > 20 then
      raise exception 'Could not make a challenge code. Try again.' using errcode = '55000';
    end if;
  end loop;

  insert into public.challenges (code, host_id, title, question_ids, question_timers, question_types, choice_seed, deadline, mode, live_phase)
  values (new_code, auth.uid(), left(btrim(coalesce(nullif(p_title, ''), 'Speed round')), 60), p_question_ids, p_question_timers,
          coalesce(p_question_types, '{}'), floor(random() * 2147483647)::integer, now() + make_interval(hours => p_hours),
          chosen_mode, case when chosen_mode = 'live' then 'lobby' end)
  returning id into new_id;

  select * into who from private.challenge_identity();
  insert into public.challenge_players (challenge_id, user_id, display_name, badge)
  values (new_id, auth.uid(), who.display_name, who.badge);

  return jsonb_build_object('id', new_id, 'code', new_code);
end;
$$;

revoke all on function private.create_challenge(text, text[], integer[], text[], integer, text) from public, anon;
grant execute on function private.create_challenge(text, text[], integer[], text[], integer, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Rollback, in two parts.
--
-- 2. Counts. Only safe while no challenge has more than 30 questions; delete those first:
--   delete from public.challenges where cardinality(question_ids) > 30;
-- Then rerun private.create_challenge from supabase/live_challenges.sql (the "Creating, with a mode" block), and:
-- alter table public.challenge_answers drop constraint challenge_answers_question_index_check;
-- alter table public.challenge_answers add constraint challenge_answers_question_index_check check (question_index between 0 and 29);
-- alter table public.challenges drop constraint challenges_question_ids_check;
-- alter table public.challenges add constraint challenges_question_ids_check check (cardinality(question_ids) between 5 and 30);
--
-- 1. Late join: put back the live_challenges.sql version, which refuses a started live game. Players who already
-- joined late stay in their games. Run this block:
--
-- create or replace function private.join_challenge(p_code text)
-- returns jsonb language plpgsql security definer set search_path = ''
-- as $fn$
-- declare
--   target public.challenges%rowtype;
--   who record;
-- begin
--   if auth.uid() is null then
--     raise exception 'Sign in to join a challenge.' using errcode = '42501';
--   end if;
--   select * into target from public.challenges where code = upper(btrim(coalesce(p_code, ''))) for update;
--   if not found or target.ended_at is not null or target.deadline <= now() then
--     raise exception 'That code is wrong or the challenge has ended.' using errcode = 'P0002';
--   end if;
--   if exists (select 1 from public.challenge_players where challenge_id = target.id and user_id = auth.uid()) then
--     return jsonb_build_object('id', target.id, 'already_joined', true);
--   end if;
--   if target.mode = 'live' and target.live_phase <> 'lobby' then
--     raise exception 'This live game has already started.' using errcode = '55000';
--   end if;
--   if (select count(*) from public.challenge_players where challenge_id = target.id) >= 20 then
--     raise exception 'This challenge is full (20 players).' using errcode = '55000';
--   end if;
--   select * into who from private.challenge_identity();
--   insert into public.challenge_players (challenge_id, user_id, display_name, badge) values (target.id, auth.uid(), who.display_name, who.badge);
--   return jsonb_build_object('id', target.id, 'already_joined', false);
-- end;
-- $fn$;

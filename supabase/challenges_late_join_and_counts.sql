-- Late joiners in live games, and up to 200 questions. Written 2026-12-17; applied to the live project 2026-12-22 (check: 23/23 passed).
-- Run after live_challenges.sql. Safe to rerun, also while games are being played. Undo:
-- supabase/challenges_late_join_and_counts_undo.sql (deletes nothing).
--
-- 1. Late join, Kahoot-style: join_challenge() no longer refuses a live game that has started. A late joiner enters
--    at the current question. The existing rules cover the rest:
--    * submit_challenge_answer() accepts only the open live question, so past questions cannot be answered.
--    * Questions answered before the join have no answer row, which counts as unanswered and 0 points.
--    * A game that has ended, revealed (deadline passed) or reached 'done' still refuses every new player.
--    * The 20-player cap still applies.
-- 2. Question counts: a challenge may have 5 to 200 questions (was 5 to 30); a live game at most 100, because a live
--    question takes up to a minute with its countdown, answer and board screens and a live game closes after 3 hours.
--    Both table checks are only loosened.
-- 3. Two timing gaps closed, both by taking the challenge row's lock first:
--    * submit_challenge_answer(): an answer that landed just as the question closed could be counted toward the next
--      question ("everyone answered"), which then closed before the last player had answered.
--    * finish_challenge(): two last players finishing at the same moment each saw the other as still playing, so the
--      results stayed hidden until the deadline.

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

-- ---- 3. One at a time ----
-- Both are the existing functions with only the lock added; same signatures, so the public wrappers stay.
create or replace function private.submit_challenge_answer(
  p_challenge uuid,
  p_question_index integer,
  p_choice text,
  p_answer_ms integer,
  p_correct boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.challenges%rowtype;
  player public.challenge_players%rowtype;
  timer_ms integer;
  answer_ms integer;
  earned integer;
  added integer;
begin
  -- The lock keeps live_advance() from closing the question between this check and the count below.
  select * into target from public.challenges where id = p_challenge for update;
  select * into player from public.challenge_players where challenge_id = p_challenge and user_id = auth.uid();

  if target.id is null or player.user_id is null then
    raise exception 'You are not in this challenge.' using errcode = '42501';
  end if;
  if player.finished_at is not null then
    raise exception 'You already finished this challenge.' using errcode = '55000';
  end if;
  if target.ended_at is not null or target.deadline <= now() then
    raise exception 'This challenge has ended.' using errcode = '55000';
  end if;
  if p_question_index is null or p_question_index < 0 or p_question_index >= cardinality(target.question_ids) then
    raise exception 'That question is not in this challenge.' using errcode = '22023';
  end if;

  timer_ms := target.question_timers[p_question_index + 1] * 1000;
  answer_ms := least(greatest(coalesce(p_answer_ms, 0), 0), 600000);
  if target.mode = 'live' then
    if target.live_phase is distinct from 'question' or target.live_index is distinct from p_question_index then
      raise exception 'That question is closed.' using errcode = '55000';
    end if;
    answer_ms := floor(extract(epoch from (clock_timestamp() - target.live_phase_at)) * 1000)::integer;
    if answer_ms < 0 then
      raise exception 'That question has not opened yet.' using errcode = '55000';
    end if;
    -- Two seconds of grace for the trip to the server; a late answer still scores 0 below.
    if answer_ms > timer_ms + 2000 then
      raise exception 'Time is up for that question.' using errcode = '55000';
    end if;
  end if;

  -- Correct: 1000 for an instant answer down to 500 at the last second. Wrong, blank or late: 0.
  earned := case
    when coalesce(p_correct, false) and p_choice is not null and answer_ms <= timer_ms
      then greatest(500, least(1000, round(1000 * (1 - (answer_ms::numeric / timer_ms) / 2))::integer))
    else 0
  end;

  -- First write wins: resending the same question (a retry after a dropped connection) changes nothing.
  insert into public.challenge_answers (challenge_id, user_id, question_index, choice, answer_ms, correct, points)
  values (p_challenge, auth.uid(), p_question_index, p_choice, least(answer_ms, 600000), coalesce(p_correct, false) and earned > 0, earned)
  on conflict (challenge_id, user_id, question_index) do nothing;
  get diagnostics added = row_count;

  if added > 0 and target.mode = 'live' then
    update public.challenges set live_answered = live_answered + 1 where id = p_challenge;
  end if;

  return jsonb_build_object('question_index', p_question_index, 'points', earned, 'answer_ms', answer_ms, 'server_now', clock_timestamp());
end;
$$;

create or replace function private.finish_challenge(p_challenge uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  still_playing integer;
begin
  -- One player finishes at a time, so the last one always sees that everyone is done.
  perform 1 from public.challenges where id = p_challenge for update;

  update public.challenge_players
     set finished_at = coalesce(finished_at, now())
   where challenge_id = p_challenge and user_id = auth.uid();
  if not found then
    raise exception 'You are not in this challenge.' using errcode = '42501';
  end if;

  select count(*) into still_playing
  from public.challenge_players
  where challenge_id = p_challenge and finished_at is null;

  if still_playing = 0 then
    update public.challenges set ended_at = coalesce(ended_at, now()) where id = p_challenge;
  end if;

  return jsonb_build_object('revealed', still_playing = 0, 'still_playing', still_playing);
end;
$$;

revoke all on function private.submit_challenge_answer(uuid, integer, text, integer, boolean) from public, anon;
revoke all on function private.finish_challenge(uuid) from public, anon;
grant execute on function private.submit_challenge_answer(uuid, integer, text, integer, boolean) to authenticated;
grant execute on function private.finish_challenge(uuid) to authenticated;

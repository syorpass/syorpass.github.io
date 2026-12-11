-- Live challenges and a custom question count. Written 2026-12-11; NOT applied until the project owner approves.
-- Run after schema.sql, admin_console.sql, challenges.sql and guests.sql. Rollback is at the bottom.
--
-- What changes:
-- * A challenge may have 5 to 30 questions (was 5, 10 or 15). Both checks are only loosened.
-- * challenges gains a mode ('async' as before, or 'live') and the live game state: which question is on,
--   which phase (lobby, question, answer, done), when that phase started, and how many answered the open question.
-- * create_challenge() takes an optional mode. The old 5-argument version is replaced by one with a 6th argument
--   that defaults to 'async', so calls from the current app keep working unchanged.
-- * join_challenge() refuses a live game that has already started.
-- * submit_challenge_answer() in a live game accepts only the open question, and measures the answer time on the
--   server from when the question opened (the time the app sends is ignored there).
-- * Others' answers to one question become readable as soon as that question closes in a live game. Async
--   challenges still hide every answer until the full reveal.
-- * live_advance() moves a live game on. The host may move it at any time; any other player only once the step is
--   due (time is up, everyone answered, or the answer screen has shown long enough), so the game goes on if the
--   host's phone drops. Every call names the step it expects, so two phones pressing at once move it only once.
-- * challenges and challenge_players are added to the realtime publication, so phones hear the next step at once.
--   Realtime applies the same SELECT policies, so outsiders still receive nothing.

-- ---- Columns and loosened checks ----
alter table public.challenges
  add column if not exists mode text not null default 'async',
  add column if not exists live_index integer,
  add column if not exists live_phase text,
  add column if not exists live_phase_at timestamptz,
  add column if not exists live_answered integer not null default 0;

alter table public.challenges drop constraint if exists challenges_mode_check;
alter table public.challenges add constraint challenges_mode_check check (mode in ('async', 'live'));
alter table public.challenges drop constraint if exists challenges_live_phase_check;
alter table public.challenges add constraint challenges_live_phase_check check (live_phase is null or live_phase in ('lobby', 'question', 'answer', 'done'));
alter table public.challenges drop constraint if exists challenges_question_ids_check;
alter table public.challenges add constraint challenges_question_ids_check check (cardinality(question_ids) between 5 and 30);
alter table public.challenge_answers drop constraint if exists challenge_answers_question_index_check;
alter table public.challenge_answers add constraint challenge_answers_question_index_check check (question_index between 0 and 29);

-- ---- Reading answers ----
-- An answer to question p_index is visible to the other players once the whole challenge is revealed, or, in a live
-- game, once that question has closed.
create or replace function private.answer_visible(p_challenge uuid, p_index integer)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.challenges c
    where c.id = p_challenge
      and (c.ended_at is not null or c.deadline <= now()
           or (c.mode = 'live' and (c.live_index > p_index or (c.live_index = p_index and c.live_phase in ('answer', 'done')))))
  );
$$;

revoke all on function private.answer_visible(uuid, integer) from public, anon;
grant execute on function private.answer_visible(uuid, integer) to authenticated;

drop policy if exists "players read own answers, and others' after the reveal" on public.challenge_answers;
create policy "players read own answers, and others' after the reveal"
on public.challenge_answers
for select
to authenticated
using (
  user_id = auth.uid()
  or ((select private.is_challenge_player(challenge_id)) and (select private.answer_visible(challenge_id, question_index)))
);

-- ---- Creating, with a mode ----
drop function if exists public.create_challenge(text, text[], integer[], text[], integer);
drop function if exists private.create_challenge(text, text[], integer[], text[], integer);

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
  if coalesce(cardinality(p_question_ids), 0) not between 5 and 30 then
    raise exception 'A challenge has 5 to 30 questions.' using errcode = '22023';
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

-- ---- Joining: a live game closes its doors once it starts ----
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

  if not found or target.ended_at is not null or target.deadline <= now() then
    raise exception 'That code is wrong or the challenge has ended.' using errcode = 'P0002';
  end if;

  if exists (select 1 from public.challenge_players where challenge_id = target.id and user_id = auth.uid()) then
    return jsonb_build_object('id', target.id, 'already_joined', true);
  end if;

  if target.mode = 'live' and target.live_phase <> 'lobby' then
    raise exception 'This live game has already started.' using errcode = '55000';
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

-- ---- Answering: live answers are timed here ----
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
  select * into target from public.challenges where id = p_challenge;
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

-- ---- Moving a live game on ----
-- p_index and p_phase are the step the caller sees. If the game has already moved past it, nothing happens.
create or replace function private.live_advance(p_challenge uuid, p_index integer, p_phase text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.challenges%rowtype;
  is_host boolean;
  players integer;
  elapsed numeric;
  due boolean;
  last_index integer;
begin
  select * into target from public.challenges where id = p_challenge for update;
  if target.id is null or not exists (select 1 from public.challenge_players where challenge_id = p_challenge and user_id = auth.uid()) then
    raise exception 'You are not in this challenge.' using errcode = '42501';
  end if;
  if target.mode <> 'live' then
    raise exception 'This challenge is not live.' using errcode = '22023';
  end if;

  is_host := target.host_id = auth.uid();
  elapsed := extract(epoch from (clock_timestamp() - coalesce(target.live_phase_at, clock_timestamp())));
  last_index := cardinality(target.question_ids) - 1;

  if target.ended_at is null and target.deadline > now()
     and target.live_phase is not distinct from p_phase and target.live_index is not distinct from p_index then
    if p_phase = 'lobby' then
      if not is_host then
        raise exception 'Only the host can start the game.' using errcode = '42501';
      end if;
      -- Four seconds for the 3-2-1 on every phone.
      update public.challenges set live_phase = 'question', live_index = 0, live_phase_at = clock_timestamp() + interval '4 seconds', live_answered = 0
      where id = p_challenge;
    elsif p_phase = 'question' then
      select count(*) into players from public.challenge_players where challenge_id = p_challenge;
      due := elapsed * 1000 >= target.question_timers[target.live_index + 1] * 1000 + 1000 or target.live_answered >= players;
      if is_host or due then
        update public.challenges set live_phase = 'answer', live_phase_at = clock_timestamp() where id = p_challenge;
      end if;
    elsif p_phase = 'answer' then
      -- The host's phone moves on after about 10 seconds; anyone else may after 12.
      if is_host or elapsed >= 12 then
        if target.live_index >= last_index then
          update public.challenges set live_phase = 'done', live_phase_at = clock_timestamp(), ended_at = coalesce(ended_at, now()) where id = p_challenge;
          update public.challenge_players set finished_at = coalesce(finished_at, now()) where challenge_id = p_challenge;
        else
          update public.challenges set live_phase = 'question', live_index = live_index + 1, live_phase_at = clock_timestamp() + interval '3 seconds', live_answered = 0
          where id = p_challenge;
        end if;
      end if;
    end if;
  end if;

  select * into target from public.challenges where id = p_challenge;
  return jsonb_build_object('live_phase', target.live_phase, 'live_index', target.live_index, 'live_phase_at', target.live_phase_at,
                            'live_answered', target.live_answered, 'ended_at', target.ended_at, 'server_now', clock_timestamp());
end;
$$;

-- ---- Ending: a live game ends for everyone ----
create or replace function private.end_challenge(p_challenge uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.challenges
     set ended_at = coalesce(ended_at, now()),
         live_phase = case when mode = 'live' then 'done' else live_phase end
   where id = p_challenge and host_id = auth.uid();
  if not found then
    raise exception 'Only the host can end this challenge.' using errcode = '42501';
  end if;
  update public.challenge_players set finished_at = coalesce(finished_at, now())
  where challenge_id = p_challenge and exists (select 1 from public.challenges where id = p_challenge and mode = 'live');
  return jsonb_build_object('revealed', true);
end;
$$;

-- The server's clock, so every phone counts down to the same moment.
create or replace function private.challenge_clock()
returns timestamptz
language sql
volatile
security definer
set search_path = ''
as $$ select clock_timestamp(); $$;

revoke all on function private.create_challenge(text, text[], integer[], text[], integer, text) from public, anon;
revoke all on function private.live_advance(uuid, integer, text) from public, anon;
revoke all on function private.challenge_clock() from public, anon;
grant execute on function private.create_challenge(text, text[], integer[], text[], integer, text) to authenticated;
grant execute on function private.live_advance(uuid, integer, text) to authenticated;
grant execute on function private.challenge_clock() to authenticated;

create or replace function public.create_challenge(p_title text, p_question_ids text[], p_question_timers integer[], p_question_types text[], p_hours integer, p_mode text default 'async')
returns jsonb language sql security invoker set search_path = public
as $$ select private.create_challenge($1, $2, $3, $4, $5, $6); $$;

create or replace function public.live_advance(p_challenge uuid, p_index integer, p_phase text)
returns jsonb language sql security invoker set search_path = public
as $$ select private.live_advance($1, $2, $3); $$;

create or replace function public.challenge_clock()
returns timestamptz language sql volatile security invoker set search_path = public
as $$ select private.challenge_clock(); $$;

revoke all on function public.create_challenge(text, text[], integer[], text[], integer, text) from public, anon;
revoke all on function public.live_advance(uuid, integer, text) from public, anon;
revoke all on function public.challenge_clock() from public, anon;
grant execute on function public.create_challenge(text, text[], integer[], text[], integer, text) to authenticated;
grant execute on function public.live_advance(uuid, integer, text) to authenticated;
grant execute on function public.challenge_clock() to authenticated;

-- ---- Realtime ----
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'challenges') then
      alter publication supabase_realtime add table public.challenges;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'challenge_players') then
      alter publication supabase_realtime add table public.challenge_players;
    end if;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- Rollback. Only safe while no live challenge and no challenge longer than 15 questions exists; delete those first:
--   delete from public.challenges where mode = 'live' or cardinality(question_ids) not in (5, 10, 15);
--
-- alter publication supabase_realtime drop table public.challenges, public.challenge_players;
-- drop function if exists public.challenge_clock();
-- drop function if exists public.live_advance(uuid, integer, text);
-- drop function if exists public.create_challenge(text, text[], integer[], text[], integer, text);
-- drop function if exists private.challenge_clock();
-- drop function if exists private.live_advance(uuid, integer, text);
-- drop function if exists private.create_challenge(text, text[], integer[], text[], integer, text);
-- Then rerun, from supabase/challenges.sql: create_challenge, join_challenge, submit_challenge_answer, end_challenge
-- (private and public, with their grants) and the "players read own answers, and others' after the reveal" policy.
-- drop function if exists private.answer_visible(uuid, integer);
-- alter table public.challenge_answers drop constraint challenge_answers_question_index_check;
-- alter table public.challenge_answers add constraint challenge_answers_question_index_check check (question_index between 0 and 14);
-- alter table public.challenges drop constraint challenges_question_ids_check;
-- alter table public.challenges add constraint challenges_question_ids_check check (cardinality(question_ids) in (5, 10, 15));
-- alter table public.challenges drop constraint challenges_mode_check, drop constraint challenges_live_phase_check;
-- alter table public.challenges drop column live_answered, drop column live_phase_at, drop column live_phase,
--   drop column live_index, drop column mode;

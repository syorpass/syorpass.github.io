-- Live security check for supabase/live_challenges.sql, run in the Supabase SQL editor after that file (no passwords).
-- Like challenges_rls_check.sql it acts as three existing members (host A, friend B, outsider C) and as a signed-out
-- visitor by switching the database role and JWT claims, so RLS and grants apply as they do for API requests.
-- To test timing without waiting, it moves the open question's start time back while acting as the table owner.
-- The whole check is one transaction that ALWAYS rolls back: it ends by raising its result.
-- Expected output: an error message that starts with "LIVE CHECK: 30/30 passed".
-- Also run locally against PGlite by qa/2026-12-11-live/sql.cjs.

do $$
declare
  a uuid; b uuid; c uuid;
  cid uuid; ccode text; aid uuid; acode text; r jsonb; n integer; ms integer; phase text; idx integer;
  ids30 text[] := array(select 'x' || g from generate_series(1, 30) g);
  timers30 integer[] := array(select 50 from generate_series(1, 30));
  passed integer := 0; total integer := 0; failures text := '';
begin
  select id into a from auth.users order by created_at limit 1;
  select id into b from auth.users order by created_at offset 1 limit 1;
  select id into c from auth.users order by created_at offset 2 limit 1;
  if c is null then raise exception 'LIVE CHECK: needs at least three accounts in the project.'; end if;

  -- 1 signed-out visitor cannot read the clock or move a game
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  total := total + 1;
  begin
    perform public.challenge_clock();
    failures := failures || ' | anon read the clock';
  exception when others then passed := passed + 1;
  end;

  -- 2 host creates a live game with 20 questions
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  total := total + 1;
  r := public.create_challenge('Live check', ids30[1:20], timers30[1:20], array['test'], 3, 'live');
  cid := (r->>'id')::uuid; ccode := r->>'code';
  select live_phase, mode into phase, ccode from public.challenges where id = cid;
  if phase = 'lobby' and ccode = 'live' then passed := passed + 1; else failures := failures || ' | live create: ' || coalesce(phase, 'null'); end if;
  ccode := r->>'code';

  -- 3-4 a count outside 5-30 is refused
  total := total + 1;
  begin
    perform public.create_challenge('Too many', ids30 || array['x31'], timers30 || array[50], array['test'], 3, 'live');
    failures := failures || ' | 31 questions accepted';
  exception when others then passed := passed + 1;
  end;
  total := total + 1;
  begin
    perform public.create_challenge('Too few', ids30[1:4], timers30[1:4], array['test'], 3);
    failures := failures || ' | 4 questions accepted';
  exception when others then passed := passed + 1;
  end;

  -- 5 friend joins in the lobby
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  total := total + 1;
  r := public.join_challenge(ccode);
  if (r->>'id')::uuid = cid then passed := passed + 1; else failures := failures || ' | friend could not join the lobby'; end if;

  -- 6 a player who is not the host cannot start
  total := total + 1;
  begin
    perform public.live_advance(cid, null, 'lobby');
    failures := failures || ' | non-host started the game';
  exception when others then passed := passed + 1;
  end;

  -- 7 an outsider cannot move the game
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  total := total + 1;
  begin
    perform public.live_advance(cid, null, 'lobby');
    failures := failures || ' | outsider moved the game';
  exception when others then passed := passed + 1;
  end;

  -- 8 host starts: question 1 opens after the countdown
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  total := total + 1;
  r := public.live_advance(cid, null, 'lobby');
  if r->>'live_phase' = 'question' and (r->>'live_index')::integer = 0 and (r->>'live_phase_at')::timestamptz > (r->>'server_now')::timestamptz
    then passed := passed + 1; else failures := failures || ' | start: ' || r::text; end if;

  -- 9 the outsider can no longer join
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  total := total + 1;
  begin
    perform public.join_challenge(ccode);
    failures := failures || ' | joined a started live game';
  exception when others then passed := passed + 1;
  end;

  -- 10 an answer during the countdown is refused
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  total := total + 1;
  begin
    perform public.submit_challenge_answer(cid, 0, 'A', 1, true);
    failures := failures || ' | answered before the question opened';
  exception when others then passed := passed + 1;
  end;

  -- The question opened 5 seconds ago.
  perform set_config('role', 'postgres', true);
  update public.challenges set live_phase_at = clock_timestamp() - interval '5 seconds' where id = cid;
  perform set_config('role', 'authenticated', true);

  -- 11 the friend's answer is timed by the server, not by the 1 ms the app claims
  total := total + 1;
  r := public.submit_challenge_answer(cid, 0, 'A', 1, true);
  ms := (r->>'answer_ms')::integer;
  if ms between 4900 and 8000 and (r->>'points')::integer between 900 and 960 then passed := passed + 1; else failures := failures || ' | server timing: ' || r::text; end if;

  -- 12 a question that is not open is refused
  total := total + 1;
  begin
    perform public.submit_challenge_answer(cid, 1, 'A', 1, true);
    failures := failures || ' | answered a closed question';
  exception when others then passed := passed + 1;
  end;

  -- 13 the friend cannot close the question early while the host has not answered and time is left
  total := total + 1;
  r := public.live_advance(cid, 0, 'question');
  if r->>'live_phase' = 'question' then passed := passed + 1; else failures := failures || ' | friend closed the question early'; end if;

  -- 14 while the question is open the host cannot see the friend's answer
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  total := total + 1;
  select count(*) into n from public.challenge_answers where challenge_id = cid and user_id = b;
  if n = 0 then passed := passed + 1; else failures := failures || ' | answer seen while the question was open'; end if;

  -- 15 the host answers; the answered count is 2
  total := total + 1;
  perform public.submit_challenge_answer(cid, 0, 'B', 1, false);
  select live_answered into n from public.challenges where id = cid;
  if n = 2 then passed := passed + 1; else failures := failures || ' | answered count ' || n; end if;

  -- 16 everyone answered, so the friend may close the question
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  total := total + 1;
  r := public.live_advance(cid, 0, 'question');
  if r->>'live_phase' = 'answer' then passed := passed + 1; else failures := failures || ' | could not close after all answered'; end if;

  -- 17 after the question closes, players see each other's answers to it
  total := total + 1;
  select count(*) into n from public.challenge_answers where challenge_id = cid and question_index = 0;
  if n = 2 then passed := passed + 1; else failures := failures || ' | after close saw ' || n; end if;

  -- 18 the outsider still sees nothing
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  total := total + 1;
  select count(*) into n from public.challenge_answers where challenge_id = cid;
  if n = 0 then passed := passed + 1; else failures := failures || ' | outsider read live answers'; end if;
  total := total + 1;
  select count(*) into n from public.challenges where id = cid;
  if n = 0 then passed := passed + 1; else failures := failures || ' | outsider read the live game'; end if;

  -- 20 the friend cannot skip the answer screen early
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  total := total + 1;
  r := public.live_advance(cid, 0, 'answer');
  if r->>'live_phase' = 'answer' then passed := passed + 1; else failures := failures || ' | friend skipped the answer screen'; end if;

  -- 21 the host moves on to question 2
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  total := total + 1;
  r := public.live_advance(cid, 0, 'answer');
  if r->>'live_phase' = 'question' and (r->>'live_index')::integer = 1 and (r->>'live_answered')::integer = 0 then passed := passed + 1; else failures := failures || ' | next question: ' || r::text; end if;

  -- 22 a second, stale press of the same step changes nothing
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  total := total + 1;
  r := public.live_advance(cid, 0, 'answer');
  if (r->>'live_index')::integer = 1 and r->>'live_phase' = 'question' then passed := passed + 1; else failures := failures || ' | stale press moved the game'; end if;

  -- The second question opened a minute ago (its timer is 50 s).
  perform set_config('role', 'postgres', true);
  update public.challenges set live_phase_at = clock_timestamp() - interval '60 seconds' where id = cid;
  perform set_config('role', 'authenticated', true);

  -- 23 a late answer is refused
  total := total + 1;
  begin
    perform public.submit_challenge_answer(cid, 1, 'A', 1, true);
    failures := failures || ' | late answer accepted';
  exception when others then passed := passed + 1;
  end;

  -- 24 time is up, so the friend may close it even though nobody answered (the host's phone may be gone)
  total := total + 1;
  r := public.live_advance(cid, 1, 'question');
  if r->>'live_phase' = 'answer' then passed := passed + 1; else failures := failures || ' | could not close after time was up'; end if;

  -- 25 only the host can end the game; ending reveals and finishes everyone
  total := total + 1;
  begin
    perform public.end_challenge(cid);
    failures := failures || ' | friend ended the game';
  exception when others then passed := passed + 1;
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  total := total + 1;
  perform public.end_challenge(cid);
  select live_phase into phase from public.challenges where id = cid;
  select count(*) into n from public.challenge_players where challenge_id = cid and finished_at is null;
  if phase = 'done' and n = 0 then passed := passed + 1; else failures := failures || ' | end: ' || coalesce(phase, 'null') || ' ' || n; end if;

  -- 27 async challenges are unchanged: the old 5-argument call still works, and answers stay hidden until the reveal
  total := total + 1;
  r := public.create_challenge('Async check', ids30, timers30, array['test'], 1);
  aid := (r->>'id')::uuid; acode := r->>'code';
  select mode into phase from public.challenges where id = aid;
  if phase = 'async' then passed := passed + 1; else failures := failures || ' | async create: ' || coalesce(phase, 'null'); end if;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform public.join_challenge(acode);

  -- 28 question 30 of a 30-question challenge can be answered, with the app's own timing
  total := total + 1;
  r := public.submit_challenge_answer(aid, 29, 'A', 25000, true);
  if (r->>'points')::integer = 750 then passed := passed + 1; else failures := failures || ' | async q30: ' || r::text; end if;

  -- 29 the host cannot see it before the reveal
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  total := total + 1;
  select count(*) into n from public.challenge_answers where challenge_id = aid and user_id = b;
  if n = 0 then passed := passed + 1; else failures := failures || ' | async answer seen early'; end if;

  -- 30 an async challenge cannot be moved like a live one
  total := total + 1;
  begin
    perform public.live_advance(aid, null, 'lobby');
    failures := failures || ' | async game was advanced';
  exception when others then passed := passed + 1;
  end;

  raise exception 'LIVE CHECK: %/% passed%', passed, total, case when failures = '' then '' else '. Failures:' || failures end;
end;
$$;

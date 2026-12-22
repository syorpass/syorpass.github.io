-- Security check for supabase/challenges_late_join_and_counts.sql, run in the Supabase SQL editor after that file (no passwords).
-- Acts as three existing members (host A, friend B, late joiner C) and as a signed-out visitor by switching the
-- database role and JWT claims, so RLS and grants apply as they do for API requests.
-- The whole check is one transaction that ALWAYS rolls back: it ends by raising its result.
-- Expected output: an error message that starts with "LATE JOIN CHECK: 23/23 passed".
-- Also run locally against PGlite by qa/2026-12-11-live/sql.cjs.

do $$
declare
  a uuid; b uuid; c uuid;
  cid uuid; ccode text; eid uuid; ecode text; r jsonb; n integer;
  ids text[] := array(select 'x' || g from generate_series(1, 5) g);
  timers integer[] := array(select 50 from generate_series(1, 5));
  ids201 text[] := array(select 'y' || g from generate_series(1, 201) g);
  timers201 integer[] := array(select 30 from generate_series(1, 201));
  passed integer := 0; total integer := 0; failures text := '';
begin
  select id into a from auth.users order by created_at limit 1;
  select id into b from auth.users order by created_at offset 1 limit 1;
  select id into c from auth.users order by created_at offset 2 limit 1;
  if c is null then raise exception 'LATE JOIN CHECK: needs at least three accounts in the project.'; end if;

  -- Host A makes a live game, B joins in the lobby, A starts it and both answer question 1, then it moves to question 2.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  r := public.create_challenge('Late check', ids, timers, array['test'], 3, 'live');
  cid := (r->>'id')::uuid; ccode := r->>'code';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform public.join_challenge(ccode);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform public.live_advance(cid, null, 'lobby');
  perform set_config('role', 'postgres', true);
  update public.challenges set live_phase_at = clock_timestamp() - interval '2 seconds' where id = cid;
  perform set_config('role', 'authenticated', true);
  perform public.submit_challenge_answer(cid, 0, 'A', 1, true);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform public.submit_challenge_answer(cid, 0, 'B', 1, false);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform public.live_advance(cid, 0, 'question');
  perform public.live_advance(cid, 0, 'answer');

  -- 1 a signed-out visitor cannot join a started game
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  total := total + 1;
  begin
    perform public.join_challenge(ccode);
    failures := failures || ' | anon joined';
  exception when others then passed := passed + 1;
  end;

  -- 2 before joining, C cannot read the game or its answers
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  total := total + 1;
  select (select count(*) from public.challenges where id = cid) + (select count(*) from public.challenge_answers where challenge_id = cid) into n;
  if n = 0 then passed := passed + 1; else failures := failures || ' | outsider read the game'; end if;

  -- 3 C joins the started game (same user allowed)
  total := total + 1;
  r := public.join_challenge(ccode);
  if (r->>'id')::uuid = cid and r->>'already_joined' = 'false' then passed := passed + 1; else failures := failures || ' | late join: ' || r::text; end if;

  -- 4 joining again changes nothing
  total := total + 1;
  r := public.join_challenge(ccode);
  select count(*) into n from public.challenge_players where challenge_id = cid;
  if r->>'already_joined' = 'true' and n = 3 then passed := passed + 1; else failures := failures || ' | rejoin: ' || n; end if;

  -- 5 C now sees the game at the current question
  total := total + 1;
  select live_index into n from public.challenges where id = cid;
  if n = 1 then passed := passed + 1; else failures := failures || ' | late joiner sees question ' || coalesce(n, -1); end if;

  -- 6 C cannot answer the question it missed
  perform set_config('role', 'postgres', true);
  update public.challenges set live_phase_at = clock_timestamp() - interval '2 seconds' where id = cid;
  perform set_config('role', 'authenticated', true);
  total := total + 1;
  begin
    perform public.submit_challenge_answer(cid, 0, 'A', 1, true);
    failures := failures || ' | answered a missed question';
  exception when others then passed := passed + 1;
  end;

  -- 7 C cannot write an answer row directly (cross-user and write-once rules stay in the function)
  total := total + 1;
  begin
    insert into public.challenge_answers (challenge_id, user_id, question_index, choice, answer_ms, correct, points)
    values (cid, c, 0, 'A', 1, true, 1000);
    failures := failures || ' | direct answer insert';
  exception when others then passed := passed + 1;
  end;

  -- 8 C answers the current question, timed and scored by the server
  total := total + 1;
  r := public.submit_challenge_answer(cid, 1, 'A', 1, true);
  if (r->>'answer_ms')::integer >= 1900 and (r->>'points')::integer between 900 and 1000 then passed := passed + 1; else failures := failures || ' | late answer: ' || r::text; end if;

  -- 9 C has no answer for the missed question: it counts as unanswered, 0 points
  total := total + 1;
  select count(*) into n from public.challenge_answers where challenge_id = cid and user_id = c and question_index = 0;
  if n = 0 then passed := passed + 1; else failures := failures || ' | missed question has a row'; end if;

  -- 10 the late joiner counts toward "everyone answered": with B still to answer, B cannot close the question early
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform public.submit_challenge_answer(cid, 1, 'A', 1, true);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  total := total + 1;
  r := public.live_advance(cid, 1, 'question');
  if r->>'live_phase' = 'question' then passed := passed + 1; else failures := failures || ' | closed before everyone answered'; end if;

  -- 11 while question 2 is open, B cannot see C's answer to it (cross-user deny)
  total := total + 1;
  select count(*) into n from public.challenge_answers where challenge_id = cid and user_id = c;
  if n = 0 then passed := passed + 1; else failures := failures || ' | saw a late answer while open'; end if;

  -- 12 C sees the closed question 1 answers of the others, like every player
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  total := total + 1;
  select count(*) into n from public.challenge_answers where challenge_id = cid and question_index = 0;
  if n = 2 then passed := passed + 1; else failures := failures || ' | late joiner saw ' || n || ' closed answers'; end if;

  -- 13-14 a game that has ended refuses a new player, and so does one whose live phase is done
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  r := public.create_challenge('Ended check', ids, timers, array['test'], 3, 'live');
  eid := (r->>'id')::uuid; ecode := r->>'code';
  perform public.live_advance(eid, null, 'lobby');
  perform public.end_challenge(eid);
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  total := total + 1;
  begin
    perform public.join_challenge(ecode);
    failures := failures || ' | joined an ended game';
  exception when others then passed := passed + 1;
  end;
  perform set_config('role', 'postgres', true);
  update public.challenges set ended_at = null, live_phase = 'done' where id = eid;
  perform set_config('role', 'authenticated', true);
  total := total + 1;
  begin
    perform public.join_challenge(ecode);
    failures := failures || ' | joined a done game';
  exception when others then passed := passed + 1;
  end;

  -- 15-19 question counts: 200 for an anytime challenge, 100 for a live one, nothing beyond
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  total := total + 1;
  begin
    perform public.create_challenge('Too many', ids201, timers201, array['test'], 24);
    failures := failures || ' | 201 questions accepted';
  exception when others then passed := passed + 1;
  end;
  total := total + 1;
  begin
    perform public.create_challenge('Too long live', ids201[1:101], timers201[1:101], array['test'], 3, 'live');
    failures := failures || ' | 101-question live game accepted';
  exception when others then passed := passed + 1;
  end;
  total := total + 1;
  r := public.create_challenge('Hundred live', ids201[1:100], timers201[1:100], array['test'], 3, 'live');
  if r ? 'id' then passed := passed + 1; else failures := failures || ' | 100-question live game refused'; end if;
  total := total + 1;
  r := public.create_challenge('Two hundred', ids201[1:200], timers201[1:200], array['test'], 24);
  eid := (r->>'id')::uuid;
  if eid is not null then passed := passed + 1; else failures := failures || ' | 200 questions refused'; end if;
  -- 19 question 200 can be answered
  total := total + 1;
  r := public.submit_challenge_answer(eid, 199, 'A', 15000, true);
  if (r->>'points')::integer = 750 then passed := passed + 1; else failures := failures || ' | q200: ' || r::text; end if;

  -- 20 a game whose 3 hours ran out refuses a new player, even though nobody ended it
  r := public.create_challenge('Expired check', ids, timers, array['test'], 3, 'live');
  eid := (r->>'id')::uuid; ecode := r->>'code';
  perform public.live_advance(eid, null, 'lobby');
  perform set_config('role', 'postgres', true);
  update public.challenges set created_at = now() - interval '3 hours', deadline = now() - interval '1 second' where id = eid;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  total := total + 1;
  begin
    perform public.join_challenge(ecode);
    failures := failures || ' | joined an expired game';
  exception when others then passed := passed + 1;
  end;

  -- 21 a guest can join a started live game (B plays the guest here)
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  r := public.create_challenge('Guest check', ids, timers, array['test'], 3, 'live');
  eid := (r->>'id')::uuid; ecode := r->>'code';
  perform public.live_advance(eid, null, 'lobby');
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated', 'is_anonymous', true, 'user_metadata', json_build_object('nickname', 'Guest'))::text, true);
  total := total + 1;
  r := public.join_challenge(ecode);
  if r->>'already_joined' = 'false' then passed := passed + 1; else failures := failures || ' | guest late join: ' || r::text; end if;

  -- 22 answering and advancing: the count starts again at 0 for the next question
  perform set_config('role', 'postgres', true);
  update public.challenges set live_phase_at = clock_timestamp() - interval '2 seconds' where id = eid;
  perform set_config('role', 'authenticated', true);
  perform public.submit_challenge_answer(eid, 0, 'A', 1, true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform public.live_advance(eid, 0, 'question');
  r := public.live_advance(eid, 0, 'answer');
  total := total + 1;
  if (r->>'live_answered')::integer = 0 and (r->>'live_index')::integer = 1 then passed := passed + 1; else failures := failures || ' | next question starts at ' || r::text; end if;

  -- 23 two players finish an anytime challenge: the last one reveals the results
  r := public.create_challenge('Finish check', ids, timers, array['test'], 24);
  eid := (r->>'id')::uuid; ecode := r->>'code';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform public.join_challenge(ecode);
  r := public.finish_challenge(eid);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  total := total + 1;
  if r->>'revealed' = 'false' and public.finish_challenge(eid)->>'revealed' = 'true' then passed := passed + 1; else failures := failures || ' | finishing did not reveal'; end if;

  raise exception 'LATE JOIN CHECK: %/% passed%', passed, total, case when failures = '' then '' else '. Failures:' || failures end;
end;
$$;

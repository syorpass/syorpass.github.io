-- Check for supabase/finished_attempts_guard.sql. Run it in the Supabase SQL editor after that file; no passwords needed.
-- It borrows two existing accounts' internal ids and acts as each through the database role and JWT claims, exactly like
-- real API requests. It ALWAYS rolls back by raising its result. Expected output: an error that starts with
-- "FINISHED CHECK: 25/25 passed".

do $$
declare
  a uuid; b uuid; mine uuid := gen_random_uuid(); other uuid := gen_random_uuid();
  as_a text; as_b text; t timestamptz := date_trunc('milliseconds', now()); n integer;
  passed integer := 0; total integer := 0; failures text := '';
begin
  select id into a from auth.users order by created_at limit 1;
  select id into b from auth.users order by created_at offset 1 limit 1;
  if b is null then raise exception 'FINISHED CHECK: needs at least two accounts in the project.'; end if;
  as_a := json_build_object('sub', a, 'role', 'authenticated', 'is_anonymous', false)::text;
  as_b := json_build_object('sub', b, 'role', 'authenticated', 'is_anonymous', false)::text;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', as_b, true);
  insert into public.attempts (id, user_id, mode, title, exam_version_id, status, total_questions) values (other, b, 'practice', 'check', 'v01', 'in_progress', 2);
  perform set_config('request.jwt.claims', as_a, true);
  insert into public.attempts (id, user_id, mode, title, exam_version_id, status, total_questions) values (mine, a, 'practice', 'check', 'v01', 'in_progress', 2);
  insert into public.attempt_answers (attempt_id, user_id, question_id, position, display_number, section, subtopic, prompt, correct_choice)
  values (mine, a, 'q1', 0, 1, 's', 't', 'p', 'A'), (mine, a, 'q2', 1, 2, 's', 't', 'p', 'B');

  -- An attempt still in progress saves as before (1-4)
  total := total + 1; update public.attempt_answers set selected_choice = 'A', last_answered_at = t - interval '9 minutes', last_seen_at = t - interval '9 minutes', visit_count = 1 where attempt_id = mine and question_id = 'q1'; get diagnostics n = row_count; if n = 1 then passed := passed + 1; else failures := failures || ' | answer not saved'; end if;
  total := total + 1; update public.attempts set status = 'paused' where id = mine; get diagnostics n = row_count; if n = 1 then passed := passed + 1; else failures := failures || ' | pause refused'; end if;
  total := total + 1; insert into public.pause_events (attempt_id, user_id) values (mine, a); get diagnostics n = row_count; if n = 1 then passed := passed + 1; else failures := failures || ' | pause event refused'; end if;
  -- The submit lands before its last answers do.
  total := total + 1; update public.attempts set status = 'submitted', submitted_at = t, score = 2, percent = 100 where id = mine; get diagnostics n = row_count; if n = 1 then passed := passed + 1; else failures := failures || ' | submit refused'; end if;

  -- Late answers (5-8)
  total := total + 1; begin update public.attempt_answers set selected_choice = 'B', last_answered_at = t + interval '1 second', visit_count = 1 where attempt_id = mine and question_id = 'q2'; failures := failures || ' | answer newer than the submit accepted'; exception when sqlstate 'PT409' then passed := passed + 1; end;
  total := total + 1; begin update public.attempt_answers set selected_choice = 'C', last_answered_at = t - interval '1 minute', visit_count = 1 where attempt_id = mine and question_id = 'q2'; failures := failures || ' | answers that miss the score accepted'; exception when sqlstate 'PT409' then passed := passed + 1; end;
  total := total + 1;
  insert into public.attempt_answers (attempt_id, user_id, question_id, position, display_number, section, subtopic, prompt, correct_choice, selected_choice, last_answered_at, visit_count)
  values (mine, a, 'q1', 0, 1, 's', 't', 'p', 'A', 'A', t - interval '9 minutes', 1), (mine, a, 'q2', 1, 2, 's', 't', 'p', 'B', 'B', t - interval '1 minute', 1)
  on conflict (attempt_id, question_id) do update set selected_choice = excluded.selected_choice, last_answered_at = excluded.last_answered_at, visit_count = excluded.visit_count;
  select count(*) into n from public.attempt_answers where attempt_id = mine and selected_choice = correct_choice; if n = 2 then passed := passed + 1; else failures := failures || ' | late answers of the same submit lost'; end if;
  total := total + 1; update public.attempt_answers set updated_at = now() where attempt_id = mine; get diagnostics n = row_count; if n = 2 then passed := passed + 1; else failures := failures || ' | repeated answers refused'; end if;

  -- The same submit again (9)
  total := total + 1; update public.attempts set status = 'submitted', submitted_at = t, score = 2, percent = 100, options = '{"x":1}' where id = mine; get diagnostics n = row_count;
  if n = 1 and exists (select 1 from public.attempts where id = mine and options = '{}') then passed := passed + 1; else failures := failures || ' | repeated submit not a quiet no-op'; end if;

  -- What a stale or second tab cannot do (10-17)
  total := total + 1; begin update public.attempts set status = 'in_progress', submitted_at = null, score = null, percent = null where id = mine; failures := failures || ' | reopened'; exception when sqlstate 'PT409' then passed := passed + 1; end;
  total := total + 1; begin update public.attempts set status = 'paused' where id = mine; failures := failures || ' | paused after submit'; exception when sqlstate 'PT409' then passed := passed + 1; end;
  total := total + 1; begin update public.attempts set submitted_at = t + interval '1 minute' where id = mine; failures := failures || ' | submitted twice'; exception when sqlstate 'PT409' then passed := passed + 1; end;
  total := total + 1; begin update public.attempts set score = 1 where id = mine; failures := failures || ' | score changed'; exception when sqlstate 'PT409' then passed := passed + 1; end;
  total := total + 1; begin update public.attempt_answers set selected_choice = null where attempt_id = mine and question_id = 'q1'; failures := failures || ' | answer cleared'; exception when sqlstate 'PT409' then passed := passed + 1; end;
  total := total + 1; begin update public.attempt_answers set correct_choice = 'C', selected_choice = 'C' where attempt_id = mine and question_id = 'q1'; failures := failures || ' | answer key changed'; exception when sqlstate 'PT409' then passed := passed + 1; end;
  total := total + 1; begin insert into public.attempt_answers (attempt_id, user_id, question_id, position, display_number, section, subtopic, prompt, correct_choice) values (mine, a, 'q3', 2, 3, 's', 't', 'p', 'A'); failures := failures || ' | answer added'; exception when sqlstate 'PT409' then passed := passed + 1; end;
  total := total + 1; begin delete from public.attempt_answers where attempt_id = mine; failures := failures || ' | answers deleted alone'; exception when insufficient_privilege then passed := passed + 1; end;

  -- Rows point only at your own attempt (18-21)
  total := total + 1; begin insert into public.attempt_answers (attempt_id, user_id, question_id, position, display_number, section, subtopic, prompt, correct_choice) values (other, a, 'q1', 0, 1, 's', 't', 'p', 'A'); failures := failures || ' | answer on another person''s attempt'; exception when insufficient_privilege then passed := passed + 1; end;
  total := total + 1; begin insert into public.pause_events (attempt_id, user_id) values (other, a); failures := failures || ' | pause on another person''s attempt'; exception when insufficient_privilege then passed := passed + 1; end;
  total := total + 1; begin update public.pause_events set attempt_id = other where attempt_id = mine; failures := failures || ' | pause moved to another person''s attempt'; exception when insufficient_privilege then passed := passed + 1; end;
  total := total + 1; update public.attempts set title = 'x' where id = other; get diagnostics n = row_count; if n = 0 then passed := passed + 1; else failures := failures || ' | changed another person''s attempt'; end if;

  -- Signed out (22)
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  total := total + 1; begin update public.attempts set title = 'x' where id = mine; get diagnostics n = row_count; if n = 0 then passed := passed + 1; else failures := failures || ' | signed-out change'; end if; exception when insufficient_privilege then passed := passed + 1; end;

  -- An administrator correction in the SQL editor, a timed-out attempt, and the owner's own delete (23-25)
  perform set_config('role', 'postgres', true);
  total := total + 1; update public.attempts set status = 'timed_out', timed_out = true where id = mine; get diagnostics n = row_count; if n = 1 then passed := passed + 1; else failures := failures || ' | owner role blocked'; end if;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', as_a, true);
  total := total + 1; begin update public.attempts set status = 'in_progress' where id = mine; failures := failures || ' | timed-out attempt reopened'; exception when sqlstate 'PT409' then passed := passed + 1; end;
  total := total + 1; delete from public.attempts where id = mine; get diagnostics n = row_count;
  perform set_config('role', 'postgres', true);
  if n = 1 and not exists (select 1 from public.attempt_answers where attempt_id = mine) and not exists (select 1 from public.pause_events where attempt_id = mine) then passed := passed + 1; else failures := failures || ' | owner cannot delete'; end if;

  raise exception 'FINISHED CHECK: %/% passed%', passed, total, failures;
end $$;

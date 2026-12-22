-- Check for supabase/usage_limits.sql. Run it in the Supabase SQL editor after that file; no passwords needed.
-- It makes one throwaway account inside a transaction and ALWAYS rolls back by raising its result. Expected output: an
-- error that starts with "LIMITS CHECK: 12/12 passed".

do $$
declare
  a uuid := gen_random_uuid(); run uuid; n integer; passed integer := 0; total integer := 0; failures text := '';
begin
  insert into auth.users (id, email) values (a, 'check-limits@example.invalid');
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  total := total + 1; insert into public.attempts (user_id, mode, title, exam_version_id, status, total_questions) values (a, 'full', 'check', 'v01', 'in_progress', 170) returning id into run; if run is not null then passed := passed + 1; end if;
  total := total + 1; insert into public.attempt_answers (attempt_id, user_id, question_id, position, display_number, section, subtopic, prompt, correct_choice, answer_history)
    values (run, a, 'q1', 169, 170, 's', 't', 'p', 'A', (select jsonb_agg(json_build_object('action', 'select', 'choice', 'A', 'at', now())) from generate_series(1, 100)));
    get diagnostics n = row_count; if n = 1 then passed := passed + 1; else failures := failures || ' | normal answer refused'; end if;
  total := total + 1; begin insert into public.attempt_answers (attempt_id, user_id, question_id, position, display_number, section, subtopic, prompt, correct_choice) values (run, a, 'q2', 170, 171, 's', 't', 'p', 'A'); failures := failures || ' | extra answer'; exception when insufficient_privilege then passed := passed + 1; end;
  total := total + 1; begin insert into public.attempt_answers (attempt_id, user_id, question_id, position, display_number, section, subtopic, prompt, correct_choice) values (run, a, 'q2', 1, 2, 's', 't', repeat('x', 30000), 'A'); failures := failures || ' | huge answer'; exception when sqlstate 'PT413' then passed := passed + 1; end;
  total := total + 1; begin update public.attempts set options = jsonb_build_object('x', repeat('x', 140000)) where id = run; failures := failures || ' | huge attempt'; exception when sqlstate 'PT413' then passed := passed + 1; end;
  total := total + 1; begin update public.attempts set total_questions = 200 where id = run; failures := failures || ' | run made larger'; exception when insufficient_privilege then passed := passed + 1; end;
  total := total + 1; begin update public.attempts set created_at = now() - interval '2 days' where id = run; failures := failures || ' | run backdated'; exception when insufficient_privilege then passed := passed + 1; end;
  total := total + 1; begin insert into public.attempts (user_id, mode, title, exam_version_id, status, total_questions) values (a, 'full', 'x', 'v01', 'in_progress', 100000); failures := failures || ' | endless run'; exception when invalid_parameter_value then passed := passed + 1; end;
  total := total + 1; begin insert into public.profiles (user_id, name, email, notes) values (a, 'x', 'x', repeat('x', 20000)); failures := failures || ' | huge profile'; exception when sqlstate 'PT413' then passed := passed + 1; end;

  -- 28 more mocks fit (4,930 questions); the next does not, even with a made-up old date.
  for i in 1..28 loop insert into public.attempts (user_id, mode, title, exam_version_id, status, total_questions) values (a, 'full', 'check', 'v01', 'in_progress', 170); end loop;
  total := total + 1; begin insert into public.attempts (user_id, mode, title, exam_version_id, status, total_questions, created_at) values (a, 'full', 'x', 'v01', 'in_progress', 170, now() - interval '9 days'); failures := failures || ' | no daily limit'; exception when sqlstate 'PT429' then passed := passed + 1; end;

  for i in 1..30 loop perform public.create_challenge('check', array['v01-q001','v01-q002','v01-q003','v01-q004','v01-q005'], array[50,50,50,50,50], array['test'], 1); end loop;
  total := total + 1; passed := passed + 1;
  total := total + 1; begin perform public.create_challenge('check', array['v01-q001','v01-q002','v01-q003','v01-q004','v01-q005'], array[50,50,50,50,50], array['test'], 1); failures := failures || ' | no challenge limit'; exception when sqlstate 'PT429' then passed := passed + 1; end;

  perform set_config('role', 'postgres', true);
  raise exception 'LIMITS CHECK: %/% passed%', passed, total, failures;
end $$;

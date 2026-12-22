-- Check for supabase/account_delete.sql. Run it in the Supabase SQL editor after that file; no passwords needed.
-- It makes three throwaway accounts inside one transaction and deletes one of them. No real account is touched. It ALWAYS
-- rolls back by raising its result. Expected output: an error that starts with "ACCOUNT DELETE CHECK: 13/13 passed".

do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); boss uuid := gen_random_uuid();
  attempt uuid := gen_random_uuid(); keep uuid := gen_random_uuid(); shared uuid; alone uuid;
  as_a text; as_boss text; n integer; passed integer := 0; total integer := 0; failures text := '';
begin
  insert into auth.users (id, email) values (a, 'check-a@example.invalid'), (b, 'check-b@example.invalid'), (boss, 'check-boss@example.invalid');
  insert into public.app_admins (user_id) values (boss);
  insert into public.profiles (user_id, name, email) values (a, 'A', 'check-a@example.invalid'), (b, 'B', 'check-b@example.invalid');
  insert into public.setup_drafts (user_id) values (a);
  insert into public.attempts (id, user_id, mode, title, exam_version_id, status, total_questions, submitted_at) values
    (attempt, a, 'practice', 'check', 'v01', 'submitted', 1, now()), (keep, b, 'practice', 'check', 'v01', 'submitted', 1, now());
  insert into public.attempt_answers (attempt_id, user_id, question_id, position, display_number, section, subtopic, prompt, correct_choice) values (attempt, a, 'q1', 0, 1, 's', 't', 'p', 'A');
  insert into public.pause_events (attempt_id, user_id) values (attempt, a);
  insert into public.admin_attempt_deletions (original_attempt_id, attempt_user_id, admin_user_id, previous_status, reason, attempt_snapshot) values
    (gen_random_uuid(), a, boss, 'submitted', 'check check', '{}'), (gen_random_uuid(), b, boss, 'submitted', 'check check', '{}');
  insert into public.challenges (code, host_id, title, question_ids, question_timers, choice_seed, deadline) values
    ('ZZZZZ2', a, 'check', array['1','2','3','4','5'], array[9,9,9,9,9], 1, now() + interval '1 day') returning id into shared;
  insert into public.challenges (code, host_id, title, question_ids, question_timers, choice_seed, deadline) values
    ('ZZZZZ3', a, 'check', array['1','2','3','4','5'], array[9,9,9,9,9], 1, now() + interval '1 day') returning id into alone;
  insert into public.challenge_players (challenge_id, user_id, display_name) values (shared, a, 'A'), (shared, b, 'B'), (alone, a, 'A');
  insert into public.challenge_answers (challenge_id, user_id, question_index, choice, answer_ms, correct, points) values (shared, a, 0, 'A', 1, true, 1), (shared, b, 0, 'A', 1, true, 1);
  as_a := json_build_object('sub', a, 'role', 'authenticated')::text;
  as_boss := json_build_object('sub', boss, 'role', 'authenticated')::text;

  -- Who is refused (1-5)
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  total := total + 1; begin perform public.delete_my_account('DELETE'); failures := failures || ' | signed out allowed'; exception when insufficient_privilege then passed := passed + 1; end;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', as_boss, true);
  total := total + 1; begin perform public.delete_my_account('DELETE'); failures := failures || ' | administrator deleted'; exception when insufficient_privilege then passed := passed + 1; end;
  perform set_config('request.jwt.claims', as_a, true);
  total := total + 1; begin perform public.delete_my_account('delete'); failures := failures || ' | wrong confirmation allowed'; exception when invalid_parameter_value then passed := passed + 1; end;
  total := total + 1; begin perform public.delete_my_account(null); failures := failures || ' | empty confirmation allowed'; exception when invalid_parameter_value then passed := passed + 1; end;
  total := total + 1; begin delete from auth.users where id = a; failures := failures || ' | direct delete allowed'; exception when insufficient_privilege then passed := passed + 1; end;

  -- The delete (6-10)
  perform public.delete_my_account('DELETE');
  perform set_config('role', 'postgres', true);
  total := total + 1; if not exists (select 1 from auth.users where id = a) then passed := passed + 1; else failures := failures || ' | sign-in account left'; end if;
  total := total + 1; select (select count(*) from public.profiles where user_id = a) + (select count(*) from public.setup_drafts where user_id = a) + (select count(*) from public.attempts where user_id = a) into n; if n = 0 then passed := passed + 1; else failures := failures || ' | profile, draft or attempt left'; end if;
  total := total + 1; select (select count(*) from public.attempt_answers where user_id = a) + (select count(*) from public.pause_events where user_id = a) into n; if n = 0 then passed := passed + 1; else failures := failures || ' | answers or pauses left'; end if;
  total := total + 1; select count(*) into n from public.admin_attempt_deletions where attempt_user_id = a; if n = 0 then passed := passed + 1; else failures := failures || ' | deletion log left'; end if;
  total := total + 1; select (select count(*) from public.challenge_players where user_id = a) + (select count(*) from public.challenge_answers where user_id = a) + (select count(*) from public.challenges where id = alone or host_id = a) into n; if n = 0 then passed := passed + 1; else failures := failures || ' | challenge rows left'; end if;

  -- Everyone else is untouched (11-13)
  total := total + 1; if exists (select 1 from auth.users where id = b) and exists (select 1 from public.attempts where id = keep) and exists (select 1 from public.profiles where user_id = b) then passed := passed + 1; else failures := failures || ' | another person lost data'; end if;
  total := total + 1; select count(*) into n from public.admin_attempt_deletions where attempt_user_id = b; if n = 1 then passed := passed + 1; else failures := failures || ' | another person''s log lost'; end if;
  total := total + 1; if exists (select 1 from public.challenges where id = shared and host_id = b) and exists (select 1 from public.challenge_answers where challenge_id = shared and user_id = b) then passed := passed + 1; else failures := failures || ' | friend lost the shared challenge'; end if;

  raise exception 'ACCOUNT DELETE CHECK: %/% passed%', passed, total, failures;
end $$;

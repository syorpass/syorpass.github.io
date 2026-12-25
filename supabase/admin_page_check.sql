-- Check for supabase/admin_page.sql. Run it in the Supabase SQL editor after that file; no passwords needed.
-- It makes throwaway accounts inside one transaction, uses every admin button on them, and ALWAYS rolls back by raising
-- its result. No real account is touched. Expected output: an error that starts with "ADMIN PAGE CHECK: 47/47 passed".

do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); guest uuid := gen_random_uuid(); boss uuid := gen_random_uuid();
  crowd uuid[] := array(select gen_random_uuid() from generate_series(1, 5));
  mock uuid := gen_random_uuid(); playing uuid := gen_random_uuid(); shared uuid; run uuid; gone uuid; who uuid;
  as_a text; as_a_code text; as_guest text; as_boss text; as_boss_code text;
  calls text[]; call text; session text; label text; refused integer; n integer; ok boolean; before jsonb; after jsonb; data jsonb;
  results jsonb := '[]'::jsonb; passed integer; failures text;
  four jsonb := '[{"id":"A","text":"thrifty"},{"id":"B","text":"generous"},{"id":"C","text":"careless"},{"id":"D","text":"wealthy"}]';
  shuffled jsonb := '[{"id":"A","text":"wealthy"},{"id":"B","text":"careless"},{"id":"C","text":"thrifty"},{"id":"D","text":"generous"}]';
begin
  -- Two players, a guest, an administrator and five more people who answered the same question.
  insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, is_anonymous) values
    (a, 'check-a@example.invalid', '{"provider":"google"}', '{"nickname":"Ana","locker":{"avatar":"sly-fox"}}', false), (b, 'check-b@example.invalid', '{"provider":"email"}', '{}', false),
    (guest, null, '{}', '{"nickname":"Bisita"}', true), (boss, 'check-boss@example.invalid', '{"provider":"google"}', '{}', false);
  insert into public.app_admins (user_id) values (boss);
  insert into public.profiles (user_id, name, email) values (a, 'Ana Check', 'check-a@example.invalid'), (b, 'Ben Check', 'check-b@example.invalid');
  insert into public.attempts (id, user_id, mode, title, exam_version_id, status, total_questions, submitted_at, score, percent, options, question_order) values
    (mock, a, 'full', 'Mock', 'professional-v07', 'submitted', 3, now(), 1, 33.3333, '{"solo":null,"showTimer":true}', '["v07-q001","v07-q021","v07-q081"]');
  insert into public.attempts (id, user_id, mode, title, exam_version_id, status, total_questions, current_question_index) values (playing, b, 'full', 'Mock', 'professional-v02', 'in_progress', 170, 63);
  insert into public.attempt_answers (attempt_id, user_id, question_id, position, display_number, section, subtopic, prompt, choices, correct_choice, selected_choice, last_answered_at) values
    (mock, a, 'v07-q001', 0, 1, 'General Information', 't', 'p1', four, 'A', 'A', now()),
    (mock, a, 'v07-q021', 1, 2, 'Verbal Ability', 't', 'p2', four, 'A', 'B', now()),
    (mock, a, 'v07-q081', 2, 3, 'Numerical Ability', 't', 'p3', four, 'A', null, null);
  insert into public.pause_events (attempt_id, user_id) values (mock, a);
  -- Everyone picks "generous" while the key says "thrifty"; half of them saw the choices in another order.
  for i in 1..5 loop
    insert into auth.users (id, email) values (crowd[i], 'check-' || i || '@example.invalid');
    insert into public.attempts (user_id, mode, title, exam_version_id, status, total_questions, submitted_at, score, percent) values (crowd[i], 'practice', 'Quick Play', 'practice', 'submitted', 1, now(), 0, 0) returning id into run;
    insert into public.attempt_answers (attempt_id, user_id, question_id, position, display_number, section, subtopic, prompt, choices, correct_choice, selected_choice) values
      (run, crowd[i], 'v99-q001', 0, 1, 'Verbal Ability', 't', 'Closest to FRUGAL?', case when i <= 2 then shuffled else four end, case when i <= 2 then 'C' else 'A' end, case when i <= 2 then 'D' else 'B' end);
  end loop;
  insert into public.challenges (code, host_id, title, question_ids, question_timers, choice_seed, deadline, ended_at) values
    ('ZZZZZ4', a, 'Merienda', array['1','2','3','4','5'], array[9,9,9,9,9], 1, now() + interval '1 day', now()) returning id into shared;
  insert into public.challenge_players (challenge_id, user_id, display_name) values (shared, a, 'Ana'), (shared, b, 'Ben');
  insert into public.challenge_answers (challenge_id, user_id, question_index, choice, answer_ms, correct, points) values (shared, a, 0, 'A', 1, true, 900), (shared, b, 0, 'B', 1, false, 0);

  as_a := json_build_object('sub', a, 'role', 'authenticated', 'aal', 'aal1')::text;
  as_a_code := json_build_object('sub', a, 'role', 'authenticated', 'aal', 'aal2')::text;
  as_guest := json_build_object('sub', guest, 'role', 'authenticated', 'aal', 'aal1', 'is_anonymous', true)::text;
  as_boss := json_build_object('sub', boss, 'role', 'authenticated', 'aal', 'aal1')::text;
  as_boss_code := json_build_object('sub', boss, 'role', 'authenticated', 'aal', 'aal2')::text;

  -- Every admin function refuses everyone but the administrator with the phone code (1-5)
  calls := array['public.admin_people()', format('public.admin_person(%L)', a), 'public.admin_today()', 'public.admin_questions()', 'public.admin_safety()', 'public.admin_accounts()',
    format('public.admin_delete_attempt(%L, %L, %L)', mock, 'check check', 'DELETE ATTEMPT'), format('public.admin_restore_attempt(%L)', gen_random_uuid()), 'public.admin_mark_question(''v07-q001'', ''fine'')',
    'public.admin_message(''hello'')', format('public.admin_rename(%L, %L, %L)', a, 'X', 'X'), format('public.admin_delete_account(%L, %L)', b, 'DELETE ACCOUNT'), 'public.admin_log_backup(''{}'')'];
  for label, session in select * from (values ('signed out', '{"role":"anon"}'), ('a player', as_a), ('a player with a code', as_a_code), ('a guest', as_guest), ('the administrator without the code', as_boss)) x loop
    perform set_config('role', case when label = 'signed out' then 'anon' else 'authenticated' end, true);
    perform set_config('request.jwt.claims', session, true);
    refused := 0;
    foreach call in array calls loop
      begin execute 'select ' || call; exception when insufficient_privilege then refused := refused + 1; when others then null; end;
    end loop;
    results := results || jsonb_build_array(jsonb_build_array(label || ' is refused everywhere', refused = cardinality(calls)));
  end loop;

  -- The administrator's plain session reads nothing about others, only that it is the administrator (6-7)
  select (select count(*) from public.profiles) + (select count(*) from public.attempts) + (select count(*) from public.attempt_answers) + (select count(*) from public.challenges) + (select count(*) from public.admin_attempt_deletions) into n;
  results := results || jsonb_build_array(jsonb_build_array('without the code nothing is readable', n = 0));
  select count(*) into n from public.app_admins;
  results := results || jsonb_build_array(jsonb_build_array('the page can tell who the administrator is', n = 1));

  -- Players cannot reach the helpers, the list of people or the new tables directly (8-14)
  perform set_config('request.jwt.claims', as_a, true);
  foreach call in array array[format('select private.erase_account(%L)', b), 'select private.require_app_admin()', 'select count(*) from private.people',
    format('insert into public.question_reports (user_id, question_id, reason) values (%L, %L, %L)', a, 'v07-q001', 'typo'), 'insert into public.question_marks (question_id, mark) values (''v07-q001'', ''fine'')',
    'insert into public.admin_log (action) values (''backup'')', 'update public.app_updates set active = true'] loop
    begin execute call; ok := false; exception when insufficient_privilege then ok := true; end;
    results := results || jsonb_build_array(jsonb_build_array('a player cannot run: ' || left(call, 60), ok));
  end loop;

  -- Reporting a question (15-22)
  perform public.report_question('v07-q021', 'typo');
  perform public.report_question('v07-q021', 'two', '  B and C both fit  ');
  select count(*) into n from public.question_reports where user_id = a and reason = 'two' and note = 'B and C both fit';
  results := results || jsonb_build_array(jsonb_build_array('a second report replaces the first', n = 1 and (select count(*) from public.question_reports) = 1));
  begin perform public.report_question('v07-q021', 'rude'); ok := false; exception when check_violation then ok := true; end;
  results := results || jsonb_build_array(jsonb_build_array('an unknown reason is refused', ok));
  begin perform public.report_question('<b>', 'typo'); ok := false; exception when check_violation then ok := true; end;
  results := results || jsonb_build_array(jsonb_build_array('an unknown question is refused', ok));
  begin perform public.report_question('v07-q021', 'typo', repeat('x', 301)); ok := false; exception when check_violation then ok := true; end;
  results := results || jsonb_build_array(jsonb_build_array('a very long note is refused', ok));
  for i in 1..39 loop perform public.report_question('v08-q' || lpad(i::text, 3, '0'), 'typo'); end loop;
  begin perform public.report_question('v08-q100', 'typo'); ok := false; exception when sqlstate 'PT429' then ok := true; end;
  results := results || jsonb_build_array(jsonb_build_array('forty reports a day is the most', ok));
  perform set_config('request.jwt.claims', as_guest, true);
  begin perform public.report_question('v07-q021', 'typo'); ok := false; exception when insufficient_privilege then ok := true; end;
  results := results || jsonb_build_array(jsonb_build_array('a guest cannot report', ok));
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  select count(*) into n from public.question_reports;
  results := results || jsonb_build_array(jsonb_build_array('others cannot read a report', n = 0));
  perform set_config('role', 'anon', true);
  begin perform public.report_question('v07-q021', 'typo'); ok := false; exception when insufficient_privilege then ok := true; end;
  results := results || jsonb_build_array(jsonb_build_array('signed out cannot report', ok));

  -- What the administrator sees (23-32)
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', as_boss_code, true);
  data := public.admin_people();
  select count(*) into n from jsonb_array_elements(data) p where p ->> 'id' in (a::text, b::text);
  results := results || jsonb_build_array(jsonb_build_array('people lists both players', n = 2));
  select count(*) into n from jsonb_array_elements(data) p where p ->> 'id' in (guest::text, boss::text);
  results := results || jsonb_build_array(jsonb_build_array('people leaves out guests and the administrator', n = 0));
  select p into data from jsonb_array_elements(data) p where p ->> 'id' = a::text;
  results := results || jsonb_build_array(jsonb_build_array('people has the facts', data ->> 'name' = 'Ana Check' and data ->> 'nick' = 'Ana' and data ->> 'avatar' = 'sly-fox' and data ->> 'provider' = 'google'
    and data #>> '{mocks,0,version}' = 'professional-v07' and jsonb_array_length(data -> 'mocks') = 1 and data ->> 'last' is not null));
  data := public.admin_person(a);
  results := results || jsonb_build_array(jsonb_build_array('a run has its map', data #>> '{runs,0,map}' = '10-' and data #>> '{runs,0,secs}' = 'GVN' and data #> '{runs,0,question_order}' is null));
  results := results || jsonb_build_array(jsonb_build_array('a person has their games', data #>> '{games,0,title}' = 'Merienda' and jsonb_array_length(data #> '{games,0,players}') = 2 and (data #>> '{games,0,answers,0,points}') is not null));
  data := public.admin_today();
  results := results || jsonb_build_array(jsonb_build_array('this week adds up', jsonb_array_length(data -> 'days') = 14 and (data #>> '{days,13}')::integer >= 9 and (data ->> 'mocks')::integer >= 1 and (data ->> 'players')::integer >= 7));
  select count(*) into n from jsonb_array_elements(data -> 'playing') p where p ->> 'id' = playing::text and p ->> 'current_question_index' = '63';
  results := results || jsonb_build_array(jsonb_build_array('it shows who is playing', n = 1));
  select count(distinct f ->> 'type') into n from jsonb_array_elements(data -> 'feed') f where f ->> 'type' in ('done', 'start', 'join', 'report', 'game');
  results := results || jsonb_build_array(jsonb_build_array('the feed has every kind of news', n = 5));
  data := public.admin_questions();
  select count(*) into n from jsonb_array_elements(data -> 'reports') q where q ->> 'question_id' = 'v07-q021' and q #>> '{saw,selected_choice}' = 'B';
  results := results || jsonb_build_array(jsonb_build_array('a report comes with what they saw', n = 1));
  select count(*) into n from jsonb_array_elements(data -> 'stats') q where q ->> 'question_id' = 'v99-q001' and q ->> 'flag' = 'key' and q ->> 'people' = '5' and q #>> '{picks,generous}' = '5';
  results := results || jsonb_build_array(jsonb_build_array('a suspicious answer key is found, whatever the order', n = 1));

  -- A verdict settles a question until someone reports it again (33-35)
  perform public.admin_mark_question('v07-q021', 'fix');
  perform public.admin_mark_question('v99-q001', 'fine');
  data := public.admin_questions();
  select (select count(*) from jsonb_array_elements(data -> 'reports') q where q ->> 'question_id' = 'v07-q021' and (q ->> 'open')::boolean) + (select count(*) from jsonb_array_elements(data -> 'stats') q where q ->> 'question_id' = 'v99-q001') into n;
  results := results || jsonb_build_array(jsonb_build_array('a verdict clears it', n = 0 and exists (select 1 from jsonb_array_elements(data -> 'fixes') f where f ->> 'question_id' = 'v07-q021') and exists (select 1 from jsonb_array_elements(data -> 'reports') q where q ->> 'question_id' = 'v07-q021')));
  perform set_config('role', 'postgres', true);
  update public.question_marks set marked_at = now() - interval '1 hour' where question_id = 'v07-q021';
  perform set_config('role', 'authenticated', true);
  select count(*) into n from jsonb_array_elements(public.admin_questions() -> 'reports') q where q ->> 'question_id' = 'v07-q021' and (q ->> 'open')::boolean;
  results := results || jsonb_build_array(jsonb_build_array('a later report opens it again', n = 1));
  perform public.admin_mark_question('v99-q001', null);
  select count(*) into n from public.question_marks where question_id = 'v99-q001';
  results := results || jsonb_build_array(jsonb_build_array('a verdict can be taken back', n = 0));

  -- Deleting a run and putting it back, exactly as it was (36-38)
  select jsonb_build_array(to_jsonb(r), (select jsonb_agg(to_jsonb(x) order by x.position) from public.attempt_answers x where x.attempt_id = r.id), (select jsonb_agg(to_jsonb(x)) from public.pause_events x where x.attempt_id = r.id)) into before from public.attempts r where r.id = mock;
  gone := (public.admin_delete_attempt(mock, 'check check', 'DELETE ATTEMPT') ->> 'deletion_id')::uuid;
  select count(*) into n from jsonb_array_elements(public.admin_safety() -> 'deleted') d where d ->> 'id' = gone::text and d ->> 'answered' = '2' and d #>> '{run,exam_version_id}' = 'professional-v07';
  results := results || jsonb_build_array(jsonb_build_array('a deleted run waits in Safety', n = 1 and not exists (select 1 from public.attempts where id = mock)));
  perform public.admin_restore_attempt(gone);
  select jsonb_build_array(to_jsonb(r), (select jsonb_agg(to_jsonb(x) order by x.position) from public.attempt_answers x where x.attempt_id = r.id), (select jsonb_agg(to_jsonb(x)) from public.pause_events x where x.attempt_id = r.id)) into after from public.attempts r where r.id = mock;
  results := results || jsonb_build_array(jsonb_build_array('putting it back changes nothing in it', before = after and jsonb_array_length(after -> 1) = 3));
  begin perform public.admin_restore_attempt(gone); ok := false; exception when no_data_found then ok := true; end;
  results := results || jsonb_build_array(jsonb_build_array('it cannot be put back twice', ok));

  -- The message on players' Home (39-41)
  perform public.admin_message('  Bagong mock!  ');
  begin perform public.admin_message(repeat('x', 121)); ok := false; exception when invalid_parameter_value then ok := true; end;
  results := results || jsonb_build_array(jsonb_build_array('a very long message is refused', ok));
  perform set_config('request.jwt.claims', as_a, true);
  select count(*) into n from public.app_updates where body = 'Bagong mock!';
  results := results || jsonb_build_array(jsonb_build_array('players see the message, and only that one', n = 1 and (select count(*) from public.app_updates) = 1));
  perform set_config('request.jwt.claims', as_boss_code, true);
  perform public.admin_message(null, false);
  perform set_config('request.jwt.claims', as_a, true);
  select count(*) into n from public.app_updates;
  results := results || jsonb_build_array(jsonb_build_array('it can be switched off', n = 0));

  -- Account tools (42-47)
  perform set_config('request.jwt.claims', as_boss_code, true);
  perform public.admin_rename(a, ' Anya ', 'Anya Check');
  data := public.admin_person(a);
  results := results || jsonb_build_array(jsonb_build_array('a new name shows everywhere', exists (select 1 from jsonb_array_elements(public.admin_people()) p where p ->> 'id' = a::text and p ->> 'nick' = 'Anya' and p ->> 'name' = 'Anya Check')
    and exists (select 1 from jsonb_array_elements(data #> '{games,0,players}') p where p ->> 'name' = 'Anya')));
  begin perform public.admin_rename(a, repeat('x', 25), 'X'); ok := false; exception when invalid_parameter_value then ok := true; end;
  results := results || jsonb_build_array(jsonb_build_array('a very long name is refused', ok));
  begin perform public.admin_delete_account(a, 'delete'); ok := false; exception when invalid_parameter_value then ok := true; end;
  results := results || jsonb_build_array(jsonb_build_array('deleting needs its confirmation', ok));
  begin perform public.admin_delete_account(boss, 'DELETE ACCOUNT'); ok := false; exception when no_data_found or insufficient_privilege then ok := true; end;
  results := results || jsonb_build_array(jsonb_build_array('the administrator cannot be deleted', ok));
  perform public.admin_log_backup('{"people":2,"runs":3,"answers":4,"secret":"no"}');
  perform public.admin_delete_account(a, 'DELETE ACCOUNT');
  data := public.admin_safety();
  results := results || jsonb_build_array(jsonb_build_array('the log says what happened, without names', data #>> '{backups,0,counts,runs}' = '3' and data #> '{backups,0,counts,secret}' is null
    and exists (select 1 from jsonb_array_elements(data -> 'log') l where l ->> 'action' = 'delete_account' and l ->> 'user_id' is null)));
  perform set_config('role', 'postgres', true);
  select (select count(*) from auth.users where id = a) + (select count(*) from public.profiles where user_id = a) + (select count(*) from public.attempts where user_id = a) + (select count(*) from public.question_reports where user_id = a)
    + (select count(*) from public.challenge_players where user_id = a) + (select count(*) from public.admin_attempt_deletions where attempt_user_id = a) + (select count(*) from public.admin_log where user_id = a) into n;
  results := results || jsonb_build_array(jsonb_build_array('the account is gone and others keep theirs', n = 0 and exists (select 1 from public.challenges where id = shared and host_id = b) and exists (select 1 from public.attempts where id = playing)));

  select count(*) filter (where (x ->> 1)::boolean), coalesce(string_agg(' | ' || (x ->> 0), '') filter (where not coalesce((x ->> 1)::boolean, false)), '') into passed, failures from jsonb_array_elements(results) x;
  raise exception 'ADMIN PAGE CHECK: %/% passed%', passed, jsonb_array_length(results), failures;
end $$;

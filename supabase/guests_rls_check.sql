-- Security check for supabase/guests.sql. Run it in the Supabase SQL editor after guests.sql; no passwords needed.
-- It borrows two existing accounts' internal ids (a member A and a second person G), gives G a guest token, and acts as
-- each through the database role and JWT claims, exactly like real API requests. It ALWAYS rolls back by raising its
-- result. Expected output: an error that starts with "GUEST CHECK: 28/28 passed".

do $$
declare
  a uuid; g uuid;
  cid uuid; ccode text; r jsonb; n integer; token text;
  passed integer := 0; total integer := 0; failures text := '';
  as_member text; as_guest text;
  attempt uuid;
begin
  select id into a from auth.users order by created_at limit 1;
  select id into g from auth.users order by created_at offset 1 limit 1;
  if g is null then raise exception 'GUEST CHECK: needs at least two accounts in the project.'; end if;
  as_member := json_build_object('sub', a, 'role', 'authenticated', 'is_anonymous', false)::text;
  as_guest := json_build_object('sub', g, 'role', 'authenticated', 'is_anonymous', true, 'user_metadata', json_build_object('nickname', 'Guest Kid'))::text;

  -- Who may sign up (1-6)
  total := total + 1; if public.hook_validate_invite_code('{"user":{"is_anonymous":true,"app_metadata":{}}}') = '{}' then passed := passed + 1; else failures := failures || ' | guest refused'; end if;
  total := total + 1; if public.hook_validate_invite_code('{"user":{"is_anonymous":false,"app_metadata":{"provider":"google"}}}') = '{}' then passed := passed + 1; else failures := failures || ' | google refused'; end if;
  total := total + 1; if public.hook_validate_invite_code('{"user":{"is_anonymous":false,"app_metadata":{"provider":"email"},"user_metadata":{}}}') ? 'error' then passed := passed + 1; else failures := failures || ' | email without a code allowed'; end if;
  total := total + 1; if public.hook_validate_invite_code('{"user":{"app_metadata":{"provider":"email"},"user_metadata":{"invite_code":"wrong-code-xyz"}}}') ? 'error' then passed := passed + 1; else failures := failures || ' | email with a wrong code allowed'; end if;
  -- The browser cannot talk its way in through the fields it controls.
  total := total + 1; if public.hook_validate_invite_code('{"user":{"is_anonymous":false,"app_metadata":{"provider":"email"},"user_metadata":{"is_anonymous":true,"provider":"google"}}}') ? 'error' then passed := passed + 1; else failures := failures || ' | spoofed metadata allowed'; end if;
  total := total + 1; if public.hook_validate_invite_code('{"user":{}}') ? 'error' then passed := passed + 1; else failures := failures || ' | empty event allowed'; end if;

  -- A member makes a challenge and has data of their own.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', as_member, true);
  total := total + 1;
  r := public.create_challenge('Guest check', array['v01-q001','v01-q002','v01-q003','v01-q004','v01-q005'], array[50,50,50,50,50], array['test'], 1);
  cid := (r->>'id')::uuid; ccode := r->>'code';
  if cid is not null then passed := passed + 1; else failures := failures || ' | member cannot create'; end if;
  total := total + 1;
  insert into public.attempts (user_id, mode, title, exam_version_id, status, total_questions) values (a, 'practice', 'check', 'v01', 'in_progress', 10) returning id into attempt;
  if attempt is not null then passed := passed + 1; else failures := failures || ' | member cannot save an attempt'; end if;

  -- What a guest cannot do (9-19)
  perform set_config('request.jwt.claims', as_guest, true);
  total := total + 1; begin perform public.create_challenge('x', array['v01-q001','v01-q002','v01-q003','v01-q004','v01-q005'], array[50,50,50,50,50], array['t'], 1); failures := failures || ' | guest hosted'; exception when insufficient_privilege then passed := passed + 1; end;
  total := total + 1; begin insert into public.attempts (user_id, mode, title, exam_version_id, status, total_questions) values (g, 'full', 'x', 'v01', 'in_progress', 170); failures := failures || ' | guest saved an attempt'; exception when insufficient_privilege then passed := passed + 1; end;
  total := total + 1; begin insert into public.profiles (user_id, name, email) values (g, 'x', ''); failures := failures || ' | guest wrote a profile'; exception when insufficient_privilege then passed := passed + 1; end;
  total := total + 1; begin insert into public.setup_drafts (user_id) values (g); failures := failures || ' | guest wrote a draft'; exception when insufficient_privilege then passed := passed + 1; end;
  total := total + 1; begin insert into public.pause_events (attempt_id, user_id) values (attempt, g); failures := failures || ' | guest wrote a pause'; exception when insufficient_privilege then passed := passed + 1; end;
  total := total + 1; begin insert into public.attempt_answers (attempt_id, user_id, question_id, position, display_number, section, subtopic, prompt, correct_choice) values (attempt, g, 'x', 0, 1, 's', 't', 'p', 'A'); failures := failures || ' | guest wrote an attempt answer'; exception when insufficient_privilege then passed := passed + 1; end;
  total := total + 1; select count(*) into n from public.profiles; if n = 0 then passed := passed + 1; else failures := failures || ' | guest read profiles'; end if;
  total := total + 1; select count(*) into n from public.attempts; if n = 0 then passed := passed + 1; else failures := failures || ' | guest read attempts'; end if;
  total := total + 1; update public.profiles set notes = 'x' where user_id = g; get diagnostics n = row_count; if n = 0 then passed := passed + 1; else failures := failures || ' | guest changed a profile'; end if;
  total := total + 1; select count(*) into n from public.challenges where id = cid; if n = 0 then passed := passed + 1; else failures := failures || ' | guest saw a challenge before joining'; end if;
  total := total + 1; begin perform 1 from private.guest_claims; failures := failures || ' | guest read claim tokens'; exception when insufficient_privilege then passed := passed + 1; end;

  -- What a guest can do (20-22)
  total := total + 1; r := public.join_challenge(ccode); if (r->>'id')::uuid = cid then passed := passed + 1; else failures := failures || ' | guest cannot join'; end if;
  total := total + 1; r := public.submit_challenge_answer(cid, 0, 'A', 25000, true); if (r->>'points')::integer = 750 then passed := passed + 1; else failures := failures || ' | guest answer not scored'; end if;
  total := total + 1; select count(*) into n from public.challenge_players where challenge_id = cid and display_name = 'Guest Kid'; if n = 1 then passed := passed + 1; else failures := failures || ' | guest nickname missing'; end if;

  -- Saving a guest's progress (23-28)
  total := total + 1; begin perform public.claim_guest('x'); failures := failures || ' | a guest claimed'; exception when insufficient_privilege then passed := passed + 1; end;
  token := public.start_guest_claim();
  perform set_config('request.jwt.claims', as_member, true);
  total := total + 1; begin perform public.start_guest_claim(); failures := failures || ' | a member made a guest token'; exception when insufficient_privilege then passed := passed + 1; end;
  total := total + 1; begin perform public.claim_guest(token || '0'); failures := failures || ' | a wrong token worked'; exception when no_data_found then passed := passed + 1; end;
  -- A already plays this challenge, so the guest seat must be left alone.
  total := total + 1; r := public.claim_guest(token); if (r->>'moved')::integer = 0 then passed := passed + 1; else failures := failures || ' | overwrote the member''s own seat'; end if;
  total := total + 1; begin perform public.claim_guest(token); failures := failures || ' | the token worked twice'; exception when others then passed := passed + 1; end;

  -- A fresh challenge the member is not in: the seat and its answers move.
  perform set_config('role', 'postgres', true);
  delete from public.challenge_players where challenge_id = cid and user_id = a;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', as_guest, true);
  token := public.start_guest_claim();
  perform set_config('request.jwt.claims', as_member, true);
  r := public.claim_guest(token);
  perform set_config('role', 'postgres', true);
  total := total + 1;
  select count(*) into n from public.challenge_answers where challenge_id = cid and user_id = a and question_index = 0 and points = 750;
  if (r->>'moved')::integer = 1 and n = 1 and not exists (select 1 from public.challenge_players where challenge_id = cid and user_id = g) then passed := passed + 1; else failures := failures || ' | progress did not move'; end if;

  raise exception 'GUEST CHECK: %/% passed%', passed, total, failures;
end $$;

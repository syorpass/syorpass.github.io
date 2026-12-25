-- The rebuilt admin page (app/admin.html). Applied to the live project on 2026-12-26.
-- Run after every other file in supabase/. Safe to run twice. Check it afterwards with admin_page_check.sql.
-- Rollback is at the bottom.
--
-- What changes for what is already there:
-- * private.is_app_admin() now also needs a session that passed the 6-digit phone code (aal2). Every older admin rule
--   asks this function, so an administrator's password or Google account alone opens nothing any more.
-- * private.delete_my_account() keeps its rules; the deleting itself moved to private.erase_account(), which the
--   administrator's version uses too.
-- * app_updates: every row is switched off. No screen ever showed that table; players' Home page now will.
-- * No run, answer, account or game is changed or removed by running this file.
--
-- What is new:
-- * Administrators can read setup drafts, friends' games and app_updates, for backups and "download their data".
-- * question_reports: "Something's wrong?" from players. question_marks: the administrator's verdict on a question.
-- * admin_log: what the administrator did. It holds no names, so deleting an account leaves none behind.
-- * Functions the page calls. The browser cannot reach auth.users or write these tables, so each privileged function
--   lives in the private schema, checks the administrator first, and has a thin public wrapper.

-- ---- Who is the administrator ----
create or replace function private.is_app_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
     and exists (select 1 from public.app_admins where user_id = auth.uid());
$$;

create or replace function private.require_app_admin()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not private.is_app_admin() then
    raise exception 'Administrator access is required.' using errcode = '42501';
  end if;
end;
$$;

-- Everyone with an account: not guests, and not an administrator who never played.
create or replace view private.people as
select u.id, u.email, u.created_at, u.last_sign_in_at, u.raw_user_meta_data as meta, u.raw_app_meta_data ->> 'provider' as provider, p.name
  from auth.users u
  left join public.profiles p on p.user_id = u.id
 where not coalesce(u.is_anonymous, false)
   and (p.user_id is not null or not exists (select 1 from public.app_admins a where a.user_id = u.id));

-- ---- New tables. Everything is written through the functions below. ----
create table if not exists public.question_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id text not null check (question_id ~ '^[vg][0-9]{2}-q[0-9]{3}$'),
  reason text not null check (reason in ('typo', 'wrong', 'confusing', 'two')),
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  unique (user_id, question_id)
);

create table if not exists public.question_marks (
  question_id text primary key,
  mark text not null check (mark in ('fix', 'fine')),
  marked_at timestamptz not null default now()
);

create table if not exists public.admin_log (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid references auth.users(id) on delete set null,
  action text not null check (action in ('backup', 'rename', 'delete_account', 'message', 'message_on', 'message_off')),
  user_id uuid references auth.users(id) on delete set null,
  detail jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);

alter table public.admin_attempt_deletions add column if not exists restored_at timestamptz;

alter table public.question_reports enable row level security;
alter table public.question_marks enable row level security;
alter table public.admin_log enable row level security;
revoke all on public.question_reports, public.question_marks, public.admin_log, public.app_updates, private.people from public, anon, authenticated;
grant select on public.question_reports, public.question_marks, public.admin_log, public.app_updates to authenticated;

drop policy if exists "people can read their own reports" on public.question_reports;
create policy "people can read their own reports" on public.question_reports for select to authenticated using ((select auth.uid()) = user_id);

do $$
declare
  t text;
begin
  foreach t in array array['question_reports', 'question_marks', 'admin_log', 'setup_drafts', 'app_updates', 'challenges', 'challenge_players', 'challenge_answers'] loop
    execute format('drop policy if exists "administrators can read everything" on public.%I', t);
    execute format('create policy "administrators can read everything" on public.%I for select to authenticated using ((select private.is_app_admin()))', t);
  end loop;
end;
$$;

update public.app_updates set active = false where active and title <> 'Syorpass';

-- ---- For players: report a question. One report per person and question; a second one replaces the first. ----
create or replace function private.report_question(p_question_id text, p_reason text, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null or private.is_guest() then
    raise exception 'Sign in to an account first.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 3));
  if (select count(*) from public.question_reports r where r.user_id = me and r.question_id <> p_question_id and r.created_at > now() - interval '24 hours') >= 40 then
    raise exception 'That is a lot of reports for one day. Thank you! Try again tomorrow.' using errcode = 'PT429';
  end if;
  insert into public.question_reports (user_id, question_id, reason, note)
  values (me, p_question_id, p_reason, btrim(coalesce(p_note, '')))
  on conflict (user_id, question_id) do update set reason = excluded.reason, note = excluded.note, created_at = now();
end;
$$;

-- ---- What the page reads ----
-- One run without its question list. to_jsonb(row) and a deleted run's snapshot have the same shape.
create or replace function private.lean_run(p_run jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select (p_run - 'question_order' - 'options') || jsonb_build_object('solo', p_run #> '{options,solo}', 'paper', p_run #> '{options,paperMode}');
$$;

-- One friends' game with its players and points. The page adds up the scores, the same way the app does.
create or replace function private.game_facts(p_challenge uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', c.id, 'title', c.title, 'mode', c.mode, 'questions', cardinality(c.question_ids), 'created_at', c.created_at,
    'deadline', c.deadline, 'ended_at', c.ended_at, 'live_phase', c.live_phase, 'live_index', c.live_index,
    'players', (select coalesce(jsonb_agg(jsonb_build_object('user_id', p.user_id, 'name', p.display_name, 'finished_at', p.finished_at) order by p.joined_at), '[]'::jsonb)
                  from public.challenge_players p where p.challenge_id = c.id),
    'answers', (select coalesce(jsonb_agg(jsonb_build_object('user_id', a.user_id, 'question_index', a.question_index, 'correct', a.correct, 'points', a.points) order by a.question_index), '[]'::jsonb)
                  from public.challenge_answers a where a.challenge_id = c.id))
    from public.challenges c where c.id = p_challenge;
$$;

create or replace function private.people_for_admin()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_app_admin();
  return (
    select coalesce(jsonb_agg(to_jsonb(row) order by row.last desc nulls last, row.joined desc), '[]'::jsonb)
      from (
        select p.id, p.email, p.provider, p.created_at as joined,
               coalesce(nullif(btrim(p.name), ''), nullif(btrim(p.meta ->> 'nickname'), ''), 'No name yet') as name,
               nullif(btrim(p.meta ->> 'nickname'), '') as nick,
               p.meta #>> '{locker,avatar}' as avatar,
               greatest(r.last, g.last) as last,
               r.runs, r.mocks
          from private.people p
          cross join lateral (
            select max(a.updated_at) as last, count(*) as runs,
                   coalesce(jsonb_agg(jsonb_build_object('version', a.exam_version_id, 'percent', coalesce(a.percent, 100.0 * a.score / a.total_questions), 'at', a.submitted_at) order by a.submitted_at)
                     filter (where a.mode = 'full' and a.status in ('submitted', 'timed_out')), '[]'::jsonb) as mocks
              from public.attempts a where a.user_id = p.id
          ) r
          cross join lateral (select max(c.answered_at) as last from public.challenge_answers c where c.user_id = p.id) g
      ) row
  );
end;
$$;

-- One person: every run with a map of its answers in order (1 right, 0 wrong, - blank) and the first letter of each
-- question's section, and every friends' game.
create or replace function private.person_for_admin(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_app_admin();
  return jsonb_build_object(
    'runs', (
      select coalesce(jsonb_agg(private.lean_run(to_jsonb(r)) || jsonb_build_object('map', coalesce(m.map, ''), 'secs', coalesce(m.secs, '')) order by r.started_at desc), '[]'::jsonb)
        from public.attempts r
        cross join lateral (
          select string_agg(case when a.selected_choice is null then '-' when a.selected_choice = a.correct_choice then '1' else '0' end, '' order by a.position) as map,
                 string_agg(left(a.section, 1), '' order by a.position) as secs
            from public.attempt_answers a where a.attempt_id = r.id
        ) m
       where r.user_id = p_user_id
    ),
    'games', (select coalesce(jsonb_agg(private.game_facts(p.challenge_id) order by p.joined_at desc), '[]'::jsonb) from public.challenge_players p where p.user_id = p_user_id)
  );
end;
$$;

-- Days are Philippine days, whatever clock the administrator's phone has.
create or replace function private.today_for_admin()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Manila')::date;
begin
  perform private.require_app_admin();
  return (
    with answered as (
      select r.user_id, (coalesce(a.last_answered_at, r.submitted_at, r.updated_at) at time zone 'Asia/Manila')::date as day
        from public.attempts r join public.attempt_answers a on a.attempt_id = r.id
       where r.updated_at > now() - interval '15 days' and a.selected_choice is not null
      union all
      select c.user_id, (c.answered_at at time zone 'Asia/Manila')::date
        from public.challenge_answers c where c.answered_at > now() - interval '15 days'
    ), counted as (
      select a.user_id, a.day from answered a join private.people p on p.id = a.user_id where a.day > today - 14
    ), done as (
      select r.percent from public.attempts r join private.people p on p.id = r.user_id
       where r.mode = 'full' and r.status in ('submitted', 'timed_out') and (r.submitted_at at time zone 'Asia/Manila')::date > today - 7
    )
    select jsonb_build_object(
      'now', now(),
      'today', today,
      'days', (select jsonb_agg((select count(*) from counted where day = today - back) order by back desc) from generate_series(0, 13) back),
      'people', (select count(*) from private.people),
      'players', (select count(distinct user_id) from counted where day > today - 7),
      'mocks', (select count(*) from done),
      'passed', (select count(*) from done where percent >= 80),
      'playing', (
        select coalesce(jsonb_agg(private.lean_run(to_jsonb(r)) order by r.updated_at desc), '[]'::jsonb)
          from public.attempts r join private.people p on p.id = r.user_id
         where r.status = 'in_progress' and r.updated_at > now() - interval '5 minutes'
      ),
      'live', (
        select coalesce(jsonb_agg(private.game_facts(c.id) order by c.live_phase_at desc), '[]'::jsonb) from public.challenges c
         where c.mode = 'live' and c.ended_at is null and c.live_phase in ('lobby', 'question', 'answer')
           and coalesce(c.live_phase_at, c.created_at) > now() - interval '10 minutes'
      ),
      'feed', (
        select coalesce(jsonb_agg(e.item order by e.item ->> 'at' desc), '[]'::jsonb) from (
          (select jsonb_build_object('type', 'done', 'at', r.submitted_at, 'user_id', r.user_id, 'run', private.lean_run(to_jsonb(r))) as item
             from public.attempts r join private.people p on p.id = r.user_id
            where r.status in ('submitted', 'timed_out') order by r.submitted_at desc nulls last limit 8)
          union all
          (select jsonb_build_object('type', 'start', 'at', r.started_at, 'user_id', r.user_id, 'run', private.lean_run(to_jsonb(r)))
             from public.attempts r join private.people p on p.id = r.user_id
            where r.mode = 'full' and r.status in ('in_progress', 'paused') order by r.started_at desc limit 8)
          union all
          (select jsonb_build_object('type', 'join', 'at', p.created_at, 'user_id', p.id, 'provider', p.provider) from private.people p order by p.created_at desc limit 8)
          union all
          (select jsonb_build_object('type', 'report', 'at', q.created_at, 'user_id', q.user_id, 'question_id', q.question_id) from public.question_reports q order by q.created_at desc limit 8)
          union all
          (select jsonb_build_object('type', 'game', 'at', least(c.ended_at, c.deadline), 'game', private.game_facts(c.id))
             from public.challenges c where c.ended_at is not null or c.deadline <= now()
            order by least(c.ended_at, c.deadline) desc limit 5)
        ) e
      ),
      'backup', (select max(l.at) from public.admin_log l where l.action = 'backup'),
      'size', pg_database_size(current_database()),
      'message', (select jsonb_build_object('body', u.body, 'active', u.active, 'at', u.published_at) from public.app_updates u where u.title = 'Syorpass' order by u.published_at desc limit 1)
    )
  );
end;
$$;

-- Questions worth a look: reported ones, and ones many people missed. Each person counts once per question, with the
-- first answer they gave to that wording. Choices are counted by their text, because their order is shuffled per run.
-- The page compares the wording with the live question and drops counts for an older wording. Reports of a question on
-- the fix list still come along (open = false), so their notes can be copied with it.
-- shortcut: reads the latest 500 finished runs, raise it or keep running totals once the page opens slowly.
create or replace function private.questions_for_admin()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_app_admin();
  return (
    with firsts as (
      select distinct on (r.user_id, a.question_id, a.prompt, t.answer, t.choices) a.question_id, a.prompt, t.choices, t.answer, t.pick, r.submitted_at
        from (select x.id, x.user_id, x.submitted_at from public.attempts x where x.status in ('submitted', 'timed_out') order by x.submitted_at desc nulls last limit 500) r
        join public.attempt_answers a on a.attempt_id = r.id
        cross join lateral (
          select jsonb_agg(c ->> 'text' order by c ->> 'text') as choices,
                 max(c ->> 'text') filter (where c ->> 'id' = a.correct_choice) as answer,
                 max(c ->> 'text') filter (where c ->> 'id' = a.selected_choice) as pick
            from jsonb_array_elements(a.choices) c
        ) t
       where t.pick is not null
       order by r.user_id, a.question_id, a.prompt, t.answer, t.choices, r.submitted_at
    ), picks as (
      select question_id, prompt, choices, answer, pick, count(*) as n, min(submitted_at) as first_at from firsts group by 1, 2, 3, 4, 5
    ), asked as (
      select question_id, prompt, choices, answer, sum(n) as people, min(first_at) as first_at, jsonb_object_agg(pick, n) as picks,
             coalesce(sum(n) filter (where pick = answer), 0) as knew, coalesce(max(n) filter (where pick <> answer), 0) as rival
        from picks group by 1, 2, 3, 4
    ), judged as (
      select a.*, r.question_id is not null or coalesce(m.mark = 'fix', false) as asked_for,
             a.people >= 4 and (m.marked_at is null or m.marked_at < a.first_at) as fresh
        from asked a
        left join public.question_marks m on m.question_id = a.question_id
        left join (select distinct question_id from public.question_reports) r on r.question_id = a.question_id
    )
    select jsonb_build_object(
      'reports', (
        select coalesce(jsonb_agg(jsonb_build_object('question_id', q.question_id, 'user_id', q.user_id, 'reason', q.reason, 'note', q.note, 'at', q.created_at, 'saw', s.saw,
                 'open', m.marked_at is null or m.marked_at < q.created_at) order by q.created_at desc), '[]'::jsonb)
          from public.question_reports q
          left join public.question_marks m on m.question_id = q.question_id
          left join lateral (
            select jsonb_build_object('prompt', a.prompt, 'choices', a.choices, 'correct_choice', a.correct_choice, 'selected_choice', a.selected_choice) as saw
              from public.attempt_answers a where a.user_id = q.user_id and a.question_id = q.question_id order by a.updated_at desc limit 1
          ) s on true
         where m.marked_at is null or m.mark = 'fix' or m.marked_at < q.created_at
      ),
      'stats', (
        select coalesce(jsonb_agg(jsonb_build_object('question_id', j.question_id, 'prompt', j.prompt, 'choices', j.choices, 'answer', j.answer, 'people', j.people, 'picks', j.picks,
                 'flag', case when j.fresh and j.rival >= 0.75 * j.people then 'key' when j.fresh and j.knew <= 0.4 * j.people then 'missed' end)
                 order by j.knew / j.people, j.people desc, j.question_id), '[]'::jsonb)
          from (select * from judged where asked_for or (fresh and (rival >= 0.75 * people or knew <= 0.4 * people)) order by asked_for desc, knew / people, people desc limit 80) j
      ),
      'fixes', (select coalesce(jsonb_agg(jsonb_build_object('question_id', m.question_id, 'at', m.marked_at) order by m.marked_at), '[]'::jsonb) from public.question_marks m where m.mark = 'fix')
    )
  );
end;
$$;

create or replace function private.safety_for_admin()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_app_admin();
  return jsonb_build_object(
    'size', pg_database_size(current_database()),
    'saved', (select max(r.updated_at) from public.attempts r join private.people p on p.id = r.user_id),
    'signed_in', (select max(p.last_sign_in_at) from private.people p),
    'backups', (select coalesce(jsonb_agg(b.item), '[]'::jsonb) from (
      select jsonb_build_object('at', l.at, 'counts', l.detail) as item from public.admin_log l where l.action = 'backup' order by l.at desc limit 3) b),
    'deleted', (select coalesce(jsonb_agg(d.item), '[]'::jsonb) from (
      select jsonb_build_object('id', x.id, 'user_id', x.attempt_user_id, 'at', x.deleted_at, 'run', private.lean_run(x.attempt_snapshot),
               'answered', (select count(*) from jsonb_array_elements(x.answer_snapshots) a where a ->> 'selected_choice' is not null)) as item
        from public.admin_attempt_deletions x where x.restored_at is null order by x.deleted_at desc limit 20) d),
    'log', (select coalesce(jsonb_agg(l.item), '[]'::jsonb) from (
      select e.item from (
        select jsonb_build_object('action', l.action, 'user_id', l.user_id, 'at', l.at) as item, l.at from public.admin_log l
        union all
        select jsonb_build_object('action', 'delete', 'user_id', x.attempt_user_id, 'at', x.deleted_at, 'run', private.lean_run(x.attempt_snapshot)), x.deleted_at from public.admin_attempt_deletions x
        union all
        select jsonb_build_object('action', 'put_back', 'user_id', x.attempt_user_id, 'at', x.restored_at, 'run', private.lean_run(x.attempt_snapshot)), x.restored_at from public.admin_attempt_deletions x where x.restored_at is not null
      ) e order by e.at desc limit 8) l)
  );
end;
$$;

-- The accounts a backup needs beside the tables, guests included: friends' games point at them. No password or token.
create or replace function private.accounts_for_admin()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_app_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'email', u.email, 'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at,
            'is_anonymous', u.is_anonymous, 'raw_app_meta_data', u.raw_app_meta_data, 'raw_user_meta_data', u.raw_user_meta_data) order by u.created_at, u.id), '[]'::jsonb) from auth.users u);
end;
$$;

-- ---- What the page does ----
create or replace function private.restore_attempt_for_admin(p_deletion_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  kept public.admin_attempt_deletions%rowtype;
begin
  perform private.require_app_admin();
  select * into kept from public.admin_attempt_deletions where id = p_deletion_id and restored_at is null for update;
  if not found then
    raise exception 'That run was already put back, or its copy is gone.' using errcode = 'P0002';
  end if;
  insert into public.attempts select * from jsonb_populate_record(null::public.attempts, kept.attempt_snapshot);
  insert into public.attempt_answers select * from jsonb_populate_recordset(null::public.attempt_answers, kept.answer_snapshots);
  insert into public.pause_events select * from jsonb_populate_recordset(null::public.pause_events, kept.pause_snapshots);
  update public.admin_attempt_deletions set restored_at = now() where id = kept.id;
end;
$$;

create or replace function private.mark_question_for_admin(p_question_id text, p_mark text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_app_admin();
  if p_mark is null then
    delete from public.question_marks where question_id = p_question_id;
  else
    insert into public.question_marks (question_id, mark) values (p_question_id, p_mark)
    on conflict (question_id) do update set mark = excluded.mark, marked_at = now();
  end if;
end;
$$;

-- With text: a new message that replaces the last one. Without: switch the last one on or off.
create or replace function private.message_for_admin(p_body text, p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_app_admin();
  if p_body is null then
    update public.app_updates set active = p_on
     where id = (select u.id from public.app_updates u where u.title = 'Syorpass' order by u.published_at desc limit 1);
  else
    if char_length(btrim(p_body)) not between 1 and 120 then
      raise exception 'A message has 1 to 120 letters.' using errcode = '22023';
    end if;
    update public.app_updates set active = false where active;
    insert into public.app_updates (title, body) values ('Syorpass', btrim(p_body));
  end if;
  insert into public.admin_log (admin_user_id, action)
  values (auth.uid(), case when p_body is not null then 'message' when p_on then 'message_on' else 'message_off' end);
end;
$$;

-- Everywhere the name shows: the profile, the account (friends' games read the nickname from it) and games already played.
create or replace function private.rename_for_admin(p_user_id uuid, p_nickname text, p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  nick text := btrim(coalesce(p_nickname, ''));
  full_name text := btrim(coalesce(p_name, ''));
begin
  perform private.require_app_admin();
  if char_length(nick) not between 1 and 24 or char_length(full_name) not between 1 and 80 then
    raise exception 'A nickname has 1 to 24 letters and a full name 1 to 80.' using errcode = '22023';
  end if;
  update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('nickname', nick, 'display_name', full_name)
   where id = p_user_id and not coalesce(is_anonymous, false);
  if not found then
    raise exception 'That account no longer exists.' using errcode = 'P0002';
  end if;
  update public.profiles set name = full_name where user_id = p_user_id;
  update public.challenge_players set display_name = nick where user_id = p_user_id;
  insert into public.admin_log (admin_user_id, action, user_id) values (auth.uid(), 'rename', p_user_id);
end;
$$;

-- What deleting an account means, in one place (rules and reasons: account_delete.sql). Only the two functions below call it.
create or replace function private.erase_account(p_user_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.app_admins where user_id = p_user_id) then
    raise exception 'An administrator account cannot be deleted from the app.' using errcode = '42501';
  end if;

  update public.challenges c
     set host_id = (
       select p.user_id from public.challenge_players p
        where p.challenge_id = c.id and p.user_id <> p_user_id
        order by p.joined_at, p.user_id limit 1
     )
   where c.host_id = p_user_id
     and exists (select 1 from public.challenge_players p where p.challenge_id = c.id and p.user_id <> p_user_id);

  delete from public.admin_attempt_deletions where attempt_user_id = p_user_id;
  delete from auth.users where id = p_user_id;
end;
$$;

create or replace function private.delete_my_account(p_confirmation text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  if btrim(coalesce(p_confirmation, '')) <> 'DELETE' then
    raise exception 'Type DELETE to confirm.' using errcode = '22023';
  end if;
  perform private.erase_account(auth.uid());
end;
$$;

create or replace function private.delete_account_for_admin(p_user_id uuid, p_confirmation text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_app_admin();
  if btrim(coalesce(p_confirmation, '')) <> 'DELETE ACCOUNT' then
    raise exception 'Confirmation text did not match.' using errcode = '22023';
  end if;
  if not exists (select 1 from private.people where id = p_user_id) then
    raise exception 'That account no longer exists.' using errcode = 'P0002';
  end if;
  perform private.erase_account(p_user_id);
  insert into public.admin_log (admin_user_id, action) values (auth.uid(), 'delete_account');
end;
$$;

create or replace function private.log_backup_for_admin(p_counts jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_app_admin();
  insert into public.admin_log (admin_user_id, action, detail)
  values (auth.uid(), 'backup', jsonb_build_object('people', (p_counts ->> 'people')::integer, 'runs', (p_counts ->> 'runs')::integer, 'answers', (p_counts ->> 'answers')::integer));
end;
$$;

-- ---- What the browser may call. The wrappers run as the caller and only forward. ----
create or replace function public.report_question(p_question_id text, p_reason text, p_note text default '') returns void language sql security invoker set search_path = '' as $$ select private.report_question(p_question_id, p_reason, p_note); $$;
create or replace function public.admin_people() returns jsonb language sql security invoker set search_path = '' as $$ select private.people_for_admin(); $$;
create or replace function public.admin_person(p_user_id uuid) returns jsonb language sql security invoker set search_path = '' as $$ select private.person_for_admin(p_user_id); $$;
create or replace function public.admin_today() returns jsonb language sql security invoker set search_path = '' as $$ select private.today_for_admin(); $$;
create or replace function public.admin_questions() returns jsonb language sql security invoker set search_path = '' as $$ select private.questions_for_admin(); $$;
create or replace function public.admin_safety() returns jsonb language sql security invoker set search_path = '' as $$ select private.safety_for_admin(); $$;
create or replace function public.admin_accounts() returns jsonb language sql security invoker set search_path = '' as $$ select private.accounts_for_admin(); $$;
create or replace function public.admin_restore_attempt(p_deletion_id uuid) returns void language sql security invoker set search_path = '' as $$ select private.restore_attempt_for_admin(p_deletion_id); $$;
create or replace function public.admin_mark_question(p_question_id text, p_mark text) returns void language sql security invoker set search_path = '' as $$ select private.mark_question_for_admin(p_question_id, p_mark); $$;
create or replace function public.admin_message(p_body text default null, p_on boolean default true) returns void language sql security invoker set search_path = '' as $$ select private.message_for_admin(p_body, p_on); $$;
create or replace function public.admin_rename(p_user_id uuid, p_nickname text, p_name text) returns void language sql security invoker set search_path = '' as $$ select private.rename_for_admin(p_user_id, p_nickname, p_name); $$;
create or replace function public.admin_delete_account(p_user_id uuid, p_confirmation text) returns void language sql security invoker set search_path = '' as $$ select private.delete_account_for_admin(p_user_id, p_confirmation); $$;
create or replace function public.admin_log_backup(p_counts jsonb) returns void language sql security invoker set search_path = '' as $$ select private.log_backup_for_admin(p_counts); $$;

-- Nobody signed out may call any of these, and the helpers are for the functions above only.
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as name,
           p.proname not in ('require_app_admin', 'lean_run', 'game_facts', 'erase_account') as callable
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where (n.nspname = 'private' and (p.proname like '%\_for\_admin' or p.proname in ('is_app_admin', 'require_app_admin', 'lean_run', 'game_facts', 'erase_account', 'report_question', 'delete_my_account')))
        or (n.nspname = 'public' and (p.proname like 'admin\_%' or p.proname = 'report_question'))
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.name);
    if f.callable then execute format('grant execute on function %s to authenticated', f.name); end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- Rollback. Deleted accounts do not come back; restore those from a backup. Run admin_console.sql (without its
-- bootstrap lines) and account_delete.sql again to bring back the older is_app_admin() and delete_my_account(), then:
--
-- drop function if exists public.report_question(text, text, text), public.admin_people(), public.admin_person(uuid), public.admin_today(), public.admin_questions(), public.admin_safety(), public.admin_accounts(), public.admin_restore_attempt(uuid), public.admin_mark_question(text, text), public.admin_message(text, boolean), public.admin_rename(uuid, text, text), public.admin_delete_account(uuid, text), public.admin_log_backup(jsonb);
-- drop function if exists private.report_question(text, text, text), private.people_for_admin(), private.person_for_admin(uuid), private.today_for_admin(), private.questions_for_admin(), private.safety_for_admin(), private.accounts_for_admin(), private.restore_attempt_for_admin(uuid), private.mark_question_for_admin(text, text), private.message_for_admin(text, boolean), private.rename_for_admin(uuid, text, text), private.delete_account_for_admin(uuid, text), private.log_backup_for_admin(jsonb), private.erase_account(uuid), private.game_facts(uuid), private.lean_run(jsonb), private.require_app_admin();
-- drop view if exists private.people;
-- drop policy if exists "administrators can read everything" on public.setup_drafts;
-- drop policy if exists "administrators can read everything" on public.app_updates;
-- drop policy if exists "administrators can read everything" on public.challenges;
-- drop policy if exists "administrators can read everything" on public.challenge_players;
-- drop policy if exists "administrators can read everything" on public.challenge_answers;
-- alter table public.admin_attempt_deletions drop column if exists restored_at;
-- drop table if exists public.question_reports, public.question_marks, public.admin_log;

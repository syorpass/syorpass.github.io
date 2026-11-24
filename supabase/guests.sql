-- Guests and Google sign-in. Applied to the live project on 2026-11-24 after the owner's approval.
-- Run after schema.sql, admin_console.sql and challenges.sql. No existing row, table or policy is changed or removed;
-- one function (the invite-code hook) is replaced. Rollback is at the bottom.
--
-- Rules enforced here, not in the browser:
-- * New email accounts still need an invite code. Google accounts and guests do not.
-- * A guest (Supabase anonymous user) may only join and play challenges. Guests cannot host a challenge and cannot
--   read or write profiles, drafts, attempts, answers or pauses, so they never appear in the admin console.
-- * A guest can move their challenges into a real account once, with a one-hour single-use token that only their own
--   session can create and only a real account can use.
--
-- Dashboard settings this relies on (the order matters, see docs/Supabase_Online_Setup.md):
-- * Confirm email: ON.  With it off, anyone could attach an address they don't own to an account and wait for its
--   owner to sign in with Google, because Supabase links accounts that share an email.
-- * Manual linking: OFF (leave the default). Guests move over with the functions below instead.

create or replace function public.hook_validate_invite_code(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  submitted_code text;
  submitted_hash text;
  invite public.invite_codes%rowtype;
begin
  -- is_anonymous and app_metadata are written by the auth server. Only user_metadata comes from the browser.
  if coalesce((event->'user'->>'is_anonymous')::boolean, false)
     or event->'user'->'app_metadata'->>'provider' = 'google' then
    return '{}'::jsonb;
  end if;

  submitted_code := coalesce(
    event->'user'->'raw_user_meta_data'->>'invite_code',
    event->'user'->'user_metadata'->>'invite_code',
    event->'user'->'user_metadata'->>'inviteCode'
  );

  if submitted_code is null or length(trim(submitted_code)) = 0 then
    return jsonb_build_object(
      'error',
      jsonb_build_object('http_code', 400, 'message', 'Invite code is required.')
    );
  end if;

  submitted_hash := encode(digest(trim(submitted_code), 'sha256'), 'hex');

  select *
    into invite
    from public.invite_codes
   where code_hash = submitted_hash
     and active = true
     and (expires_at is null or expires_at > now())
     and (max_uses is null or used_count < max_uses)
   limit 1;

  if invite.id is null then
    return jsonb_build_object(
      'error',
      jsonb_build_object('http_code', 403, 'message', 'Invite code is invalid or expired.')
    );
  end if;

  update public.invite_codes
     set used_count = used_count + 1
   where id = invite.id;

  return '{}'::jsonb;
end;
$$;

-- Who is a guest: a claim the auth server signs into the session token.
create or replace function private.is_guest()
returns boolean
language sql
stable
set search_path = ''
as $$ select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false); $$;

revoke all on function private.is_guest() from public, anon;
grant execute on function private.is_guest() to authenticated;

-- Restrictive policies are added on top of the existing ones: both must allow a row.
drop policy if exists "guests keep no profile" on public.profiles;
create policy "guests keep no profile" on public.profiles as restrictive for all to authenticated
using (not (select private.is_guest())) with check (not (select private.is_guest()));

drop policy if exists "guests keep no setup drafts" on public.setup_drafts;
create policy "guests keep no setup drafts" on public.setup_drafts as restrictive for all to authenticated
using (not (select private.is_guest())) with check (not (select private.is_guest()));

drop policy if exists "guests keep no attempts" on public.attempts;
create policy "guests keep no attempts" on public.attempts as restrictive for all to authenticated
using (not (select private.is_guest())) with check (not (select private.is_guest()));

drop policy if exists "guests keep no attempt answers" on public.attempt_answers;
create policy "guests keep no attempt answers" on public.attempt_answers as restrictive for all to authenticated
using (not (select private.is_guest())) with check (not (select private.is_guest()));

drop policy if exists "guests keep no pause events" on public.pause_events;
create policy "guests keep no pause events" on public.pause_events as restrictive for all to authenticated
using (not (select private.is_guest())) with check (not (select private.is_guest()));

-- create_challenge() is untouched; this stops a guest at the only table it has to write.
create or replace function private.refuse_guest_host()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_guest() then
    raise exception 'Save your progress first. Guests can join challenges but not start one.' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.refuse_guest_host() from public, anon, authenticated;
drop trigger if exists challenges_refuse_guest_host on public.challenges;
create trigger challenges_refuse_guest_host before insert on public.challenges
for each row execute function private.refuse_guest_host();

-- "Save my progress": the guest session makes a token, the person signs in, the new session uses the token once.
create table if not exists private.guest_claims (
  guest_id uuid primary key references auth.users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null
);
alter table private.guest_claims enable row level security;
revoke all on private.guest_claims from public, anon, authenticated;

create or replace function private.start_guest_claim()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null or not private.is_guest() then
    raise exception 'Only a guest can do this.' using errcode = '42501';
  end if;
  insert into private.guest_claims (guest_id, token_hash, expires_at)
  values (auth.uid(), encode(sha256(token::bytea), 'hex'), now() + interval '1 hour')
  on conflict (guest_id) do update set token_hash = excluded.token_hash, expires_at = excluded.expires_at;
  return token;
end;
$$;

create or replace function private.claim_guest(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  guest uuid;
  moved integer := 0;
  seat record;
begin
  if auth.uid() is null or private.is_guest() then
    raise exception 'Sign in to an account first.' using errcode = '42501';
  end if;

  -- Deleting the row first makes the token single-use even if two requests race.
  delete from private.guest_claims
   where token_hash = encode(sha256(coalesce(p_token, '')::bytea), 'hex') and expires_at > now()
  returning guest_id into guest;
  if guest is null then
    raise exception 'That link has expired. Your guest challenges were not moved.' using errcode = 'P0002';
  end if;

  -- A challenge this account already plays keeps its own answers; the guest's copy is left as it is.
  for seat in
    select * from public.challenge_players p
     where p.user_id = guest
       and not exists (select 1 from public.challenge_players o where o.challenge_id = p.challenge_id and o.user_id = auth.uid())
     for update
  loop
    insert into public.challenge_players (challenge_id, user_id, display_name, badge, joined_at, finished_at)
    values (seat.challenge_id, auth.uid(), seat.display_name, seat.badge, seat.joined_at, seat.finished_at);
    update public.challenge_answers set user_id = auth.uid() where challenge_id = seat.challenge_id and user_id = guest;
    delete from public.challenge_players where challenge_id = seat.challenge_id and user_id = guest;
    moved := moved + 1;
  end loop;

  return jsonb_build_object('moved', moved);
end;
$$;

revoke all on function private.start_guest_claim() from public, anon;
revoke all on function private.claim_guest(text) from public, anon;
grant execute on function private.start_guest_claim() to authenticated;
grant execute on function private.claim_guest(text) to authenticated;

-- Public wrappers run as the caller and only forward.
create or replace function public.start_guest_claim()
returns text language sql security invoker set search_path = public
as $$ select private.start_guest_claim(); $$;

create or replace function public.claim_guest(p_token text)
returns jsonb language sql security invoker set search_path = public
as $$ select private.claim_guest($1); $$;

revoke all on function public.start_guest_claim() from public, anon;
revoke all on function public.claim_guest(text) from public, anon;
grant execute on function public.start_guest_claim() to authenticated;
grant execute on function public.claim_guest(text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Rollback. First turn anonymous sign-ins OFF in the dashboard, or existing guests regain the member policies.
-- Then run hook_validate_invite_code() from schema.sql again, and:
--
-- drop function if exists public.claim_guest(text);
-- drop function if exists public.start_guest_claim();
-- drop function if exists private.claim_guest(text);
-- drop function if exists private.start_guest_claim();
-- drop table if exists private.guest_claims;
-- drop trigger if exists challenges_refuse_guest_host on public.challenges;
-- drop function if exists private.refuse_guest_host();
-- drop policy if exists "guests keep no profile" on public.profiles;
-- drop policy if exists "guests keep no setup drafts" on public.setup_drafts;
-- drop policy if exists "guests keep no attempts" on public.attempts;
-- drop policy if exists "guests keep no attempt answers" on public.attempt_answers;
-- drop policy if exists "guests keep no pause events" on public.pause_events;
-- drop function if exists private.is_guest();

-- "Delete my account". Applied to the live project on 2026-12-22.
-- Run after schema.sql, admin_console.sql, admin_attempt_delete.sql, challenges.sql and guests.sql. Additive: it only adds
-- two functions; nothing is deleted until a signed-in person types DELETE. Rollback is at the bottom.
-- Check it afterwards with account_delete_check.sql.
--
-- Purpose of the privileged function: the browser cannot reach auth.users or the admin deletion log. It only ever acts on
-- auth.uid(), takes no user id, and lives in the private schema.
-- What goes: the sign-in account, and through its foreign keys the profile, setup draft, attempts, answers, pauses, reset
-- log rows, challenge seats and challenge answers; plus this person's rows in the admin deletion log.
-- What stays: a challenge they hosted that other people joined. It passes to the player who joined first, because
-- deleting it would also delete the other players' answers and results.

create or replace function private.delete_my_account(p_confirmation text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  if btrim(coalesce(p_confirmation, '')) <> 'DELETE' then
    raise exception 'Type DELETE to confirm.' using errcode = '22023';
  end if;
  if exists (select 1 from public.app_admins where user_id = me) then
    raise exception 'An administrator account cannot be deleted from the app.' using errcode = '42501';
  end if;

  update public.challenges c
     set host_id = (
       select p.user_id from public.challenge_players p
        where p.challenge_id = c.id and p.user_id <> me
        order by p.joined_at, p.user_id limit 1
     )
   where c.host_id = me
     and exists (select 1 from public.challenge_players p where p.challenge_id = c.id and p.user_id <> me);

  delete from public.admin_attempt_deletions where attempt_user_id = me;
  delete from auth.users where id = me;
end;
$$;

revoke all on function private.delete_my_account(text) from public, anon;
grant execute on function private.delete_my_account(text) to authenticated;

create or replace function public.delete_my_account(p_confirmation text)
returns void
language sql
security invoker
set search_path = ''
as $$ select private.delete_my_account(p_confirmation); $$;

revoke all on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;

-- Rollback (deleted accounts do not come back; restore those from a backup)
-- drop function if exists public.delete_my_account(text);
-- drop function if exists private.delete_my_account(text);

-- Undo for supabase/challenges_late_join_and_counts.sql. Paste the whole file into the Supabase SQL editor and run it.
-- Deletes nothing. Afterwards nobody can join a live game that has started, and new challenges have 5 to 30 questions,
-- as before. Longer challenges and late joiners that already exist keep working: the wider table checks stay, because
-- narrowing them would mean deleting those games. The two timing fixes stay too; they are safe with the old rules.
-- Both functions below are copied unchanged from supabase/live_challenges.sql.

create or replace function private.create_challenge(
  p_title text,
  p_question_ids text[],
  p_question_timers integer[],
  p_question_types text[],
  p_hours integer,
  p_mode text default 'async'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
  new_code text;
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  tries integer := 0;
  who record;
  chosen_mode text := coalesce(p_mode, 'async');
begin
  if auth.uid() is null then
    raise exception 'Sign in to create a challenge.' using errcode = '42501';
  end if;
  if chosen_mode not in ('async', 'live') then
    raise exception 'A challenge is either async or live.' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_question_ids), 0) not between 5 and 30 then
    raise exception 'A challenge has 5 to 30 questions.' using errcode = '22023';
  end if;
  if cardinality(p_question_timers) <> cardinality(p_question_ids)
     or exists (select 1 from unnest(p_question_timers) t where t < 10 or t > 180) then
    raise exception 'Each question needs a timer between 10 and 180 seconds.' using errcode = '22023';
  end if;
  if (select count(distinct q) from unnest(p_question_ids) q) <> cardinality(p_question_ids) then
    raise exception 'Questions in a challenge must be different.' using errcode = '22023';
  end if;
  if p_hours is null or p_hours < 1 or p_hours > 72 then
    raise exception 'The deadline must be 1 to 72 hours away.' using errcode = '22023';
  end if;

  loop
    new_code := '';
    for i in 1..6 loop
      new_code := new_code || substr(alphabet, 1 + floor(random() * length(alphabet))::integer, 1);
    end loop;
    exit when not exists (select 1 from public.challenges where code = new_code);
    tries := tries + 1;
    if tries > 20 then
      raise exception 'Could not make a challenge code. Try again.' using errcode = '55000';
    end if;
  end loop;

  insert into public.challenges (code, host_id, title, question_ids, question_timers, question_types, choice_seed, deadline, mode, live_phase)
  values (new_code, auth.uid(), left(btrim(coalesce(nullif(p_title, ''), 'Speed round')), 60), p_question_ids, p_question_timers,
          coalesce(p_question_types, '{}'), floor(random() * 2147483647)::integer, now() + make_interval(hours => p_hours),
          chosen_mode, case when chosen_mode = 'live' then 'lobby' end)
  returning id into new_id;

  select * into who from private.challenge_identity();
  insert into public.challenge_players (challenge_id, user_id, display_name, badge)
  values (new_id, auth.uid(), who.display_name, who.badge);

  return jsonb_build_object('id', new_id, 'code', new_code);
end;
$$;

create or replace function private.join_challenge(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.challenges%rowtype;
  who record;
begin
  if auth.uid() is null then
    raise exception 'Sign in to join a challenge.' using errcode = '42501';
  end if;

  select * into target from public.challenges
  where code = upper(btrim(coalesce(p_code, '')))
  for update;

  if not found or target.ended_at is not null or target.deadline <= now() then
    raise exception 'That code is wrong or the challenge has ended.' using errcode = 'P0002';
  end if;

  if exists (select 1 from public.challenge_players where challenge_id = target.id and user_id = auth.uid()) then
    return jsonb_build_object('id', target.id, 'already_joined', true);
  end if;

  if target.mode = 'live' and target.live_phase <> 'lobby' then
    raise exception 'This live game has already started.' using errcode = '55000';
  end if;

  if (select count(*) from public.challenge_players where challenge_id = target.id) >= 20 then
    raise exception 'This challenge is full (20 players).' using errcode = '55000';
  end if;

  select * into who from private.challenge_identity();
  insert into public.challenge_players (challenge_id, user_id, display_name, badge)
  values (target.id, auth.uid(), who.display_name, who.badge);

  return jsonb_build_object('id', target.id, 'already_joined', false);
end;
$$;

revoke all on function private.create_challenge(text, text[], integer[], text[], integer, text) from public, anon;
revoke all on function private.join_challenge(text) from public, anon;
grant execute on function private.create_challenge(text, text[], integer[], text[], integer, text) to authenticated;
grant execute on function private.join_challenge(text) to authenticated;

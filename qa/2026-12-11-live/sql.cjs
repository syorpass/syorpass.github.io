// Runs supabase/challenges.sql, live_challenges.sql and challenges_late_join_and_counts.sql in PGlite (Postgres in WebAssembly) with a small stand-in for
// Supabase's auth schema and roles, then both RLS checks. Proves the SQL parses and the rules hold before the owner
// runs anything on the live project.   node qa/2026-12-11-live/sql.cjs
const path = require("path"), fs = require("fs");
const { PGlite } = require(path.join(process.env.LOCALAPPDATA, "csc-reviewer/qa-deps/node_modules/@electric-sql/pglite"));
const SQL = (name) => fs.readFileSync(path.join(__dirname, "../../supabase", name), "utf8");

const STUB = `
create role anon nologin; create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now());
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
grant usage on schema auth to anon, authenticated; grant execute on all functions in schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
create table public.profiles (user_id uuid primary key references auth.users(id), name text, avatar_preset integer);
create publication supabase_realtime;
insert into auth.users (created_at) values (now() - interval '3 days'), (now() - interval '2 days'), (now() - interval '1 day');
`;

(async () => {
  const db = new PGlite();
  let failed = 0;
  const run = async (label, sql, expect) => {
    try {
      await db.exec(sql);
      if (expect) { failed += 1; console.log("FAIL", label, "ran without raising its result"); } else console.log("ok  ", label);
    } catch (error) {
      const ok = expect && expect.test(error.message);
      if (!ok) failed += 1;
      console.log(ok ? "ok  " : "FAIL", label, "-", error.message.split("\n")[0]);
    }
  };
  await run("stand-in auth", STUB);
  await run("challenges.sql", SQL("challenges.sql"));
  await run("live_challenges.sql", SQL("live_challenges.sql"));
  await run("live_challenges.sql again (safe to rerun)", SQL("live_challenges.sql"));
  await run("challenges_late_join_and_counts.sql", SQL("challenges_late_join_and_counts.sql"));
  await run("challenges_late_join_and_counts.sql again (safe to rerun)", SQL("challenges_late_join_and_counts.sql"));
  const published = await db.query("select tablename from pg_publication_tables where pubname = 'supabase_realtime' order by 1");
  const tables = published.rows.map((row) => row.tablename).join(",");
  if (tables !== "challenge_players,challenges") failed += 1;
  console.log(tables === "challenge_players,challenges" ? "ok  " : "FAIL", "realtime publishes", tables);
  await run("challenges_rls_check.sql", SQL("challenges_rls_check.sql"), /RLS CHECK: (\d+)\/\1 passed$/);
  await run("live_challenges_rls_check.sql", SQL("live_challenges_rls_check.sql"), /LIVE CHECK: (\d+)\/\1 passed$/);
  await run("challenges_late_join_and_counts_check.sql", SQL("challenges_late_join_and_counts_check.sql"), /LATE JOIN CHECK: (\d+)\/\1 passed$/);

  // The 20-player cap with a started game, and the undo file, which needs no deleted games. Real rows this time.
  await run("cap: 20 of 22 players get into a started game", `
insert into auth.users (created_at) select now() from generate_series(1, 20);
do $$
declare users uuid[] := array(select id from auth.users); r jsonb; inside integer := 0; refused integer := 0;
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', users[1])::text, true);
  r := public.create_challenge('Cap', array(select 'q' || g from generate_series(1, 100) g), array(select 30 from generate_series(1, 100)), array['t'], 3, 'live');
  perform public.live_advance((r->>'id')::uuid, null, 'lobby');
  for i in 2..22 loop
    perform set_config('request.jwt.claims', json_build_object('sub', users[i])::text, true);
    begin perform public.join_challenge(r->>'code'); inside := inside + 1; exception when others then if sqlerrm like '%full%' then refused := refused + 1; end if; end;
  end loop;
  if inside <> 19 or refused <> 2 then raise exception 'inside % refused %', inside, refused; end if;
end $$;`);
  await run("undo file", SQL("challenges_late_join_and_counts_undo.sql"));
  await run("after the undo: the 100-question game still plays, late joins and 31 questions are refused", `
do $$
declare g public.challenges%rowtype; stranger uuid; r jsonb;
begin
  select * into g from public.challenges limit 1;
  select id into stranger from auth.users where id not in (select user_id from public.challenge_players) limit 1;
  delete from public.challenge_players where ctid in (select ctid from public.challenge_players where user_id <> g.host_id limit 1);
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', g.host_id)::text, true);
  r := public.live_advance(g.id, 0, 'question');
  if r->>'live_phase' <> 'answer' then raise exception 'long game stuck: %', r; end if;
  begin
    perform public.create_challenge('Long', array(select 'q' || n from generate_series(1, 31) n), array(select 30 from generate_series(1, 31)), array['t'], 24);
    raise exception 'made 31';
  exception when others then if sqlerrm not like '%5 to 30%' then raise; end if; end;
  perform set_config('request.jwt.claims', json_build_object('sub', stranger)::text, true);
  begin
    perform public.join_challenge(g.code);
    raise exception 'joined late';
  exception when others then if sqlerrm not like '%already started%' then raise; end if; end;
end $$;
reset role; delete from public.challenges;`);
  const left = await db.query("select (select count(*) from public.challenges) + (select count(*) from public.challenge_answers) as n");
  if (Number(left.rows[0].n)) failed += 1;
  console.log(Number(left.rows[0].n) ? "FAIL" : "ok  ", "checks rolled back, rows left:", left.rows[0].n);
  console.log(failed ? `failed ${failed}` : "all passed");
  process.exit(failed ? 1 : 0);
})();

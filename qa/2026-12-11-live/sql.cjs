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
  const left = await db.query("select (select count(*) from public.challenges) + (select count(*) from public.challenge_answers) as n");
  if (Number(left.rows[0].n)) failed += 1;
  console.log(Number(left.rows[0].n) ? "FAIL" : "ok  ", "checks rolled back, rows left:", left.rows[0].n);
  console.log(failed ? `failed ${failed}` : "all passed");
  process.exit(failed ? 1 : 0);
})();

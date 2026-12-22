// Two people acting at the same moment, on a real Postgres (PGlite has one connection, so sql.cjs cannot show this).
// Starts a throwaway container from the local postgres:16-alpine image and removes it afterwards. Needs Docker.
//   node qa/2026-12-11-live/race.cjs         the current rules
//   node qa/2026-12-11-live/race.cjs old     without challenges_late_join_and_counts.sql: shows the two gaps it closes
const path = require("path"), fs = require("fs"), cp = require("child_process");
const SQL = (name) => fs.readFileSync(path.join(__dirname, "../../supabase", name), "utf8");
const old = process.argv[2] === "old", box = `syorpass-race-${process.pid}`;
const docker = (...args) => cp.execFileSync("docker", args, { encoding: "utf8" });
const psql = (sql) => new Promise((done, stop) => {
  const run = cp.spawn("docker", ["exec", "-i", box, "psql", "-U", "postgres", "-qAt", "-v", "ON_ERROR_STOP=1"]);
  let out = "", err = "";
  run.stdout.on("data", (d) => (out += d)); run.stderr.on("data", (d) => (err += d));
  run.on("close", (code) => (code ? stop(new Error(err)) : done(out.trim())));
  run.stdin.end(sql);
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const id = (n) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const as = (n, sql) => psql(`set role authenticated; select set_config('request.jwt.claims', '{"sub":"${id(n)}"}', false) \\g /dev/null\n${sql}`);
const make = async (mode) => JSON.parse(await as(1, `select public.create_challenge('Race', array['a','b','c','d','e'], array[30,30,30,30,30], array['t'], 3, '${mode}');`));
let failed = 0;
const check = (name, ok, detail) => { if (!ok) failed += 1; console.log(ok ? "ok  " : "FAIL", name, ok ? "" : detail); };

(async () => {
  docker("run", "-d", "--rm", "--pull=never", "--network=none", "--name", box, "-e", "POSTGRES_HOST_AUTH_METHOD=trust", "postgres:16-alpine");
  try {
    for (let i = 0; ; i += 1) { try { await psql("select 1"); await wait(1500); await psql("select 1"); break; } catch (error) { if (i > 40) throw error; await wait(500); } }
    await psql(`create role anon nologin; create role authenticated nologin; create schema auth;
      create table auth.users (id uuid primary key, created_at timestamptz default now());
      create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
      create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
      grant usage on schema auth, public to anon, authenticated;
      create table public.profiles (user_id uuid primary key, name text, avatar_preset integer);
      insert into auth.users (id) select ('00000000-0000-4000-8000-0000000000' || lpad(g::text, 2, '0'))::uuid from generate_series(1, 25) g;`);
    for (const file of ["challenges.sql", "live_challenges.sql", ...(old ? [] : ["challenges_late_join_and_counts.sql"])]) await psql(SQL(file));

    // One seat left, five people at once.
    const full = await make("live");
    for (let n = 2; n <= 19; n += 1) await as(n, `select public.join_challenge('${full.code}');`);
    const tries = await Promise.allSettled([20, 21, 22, 23, 24].map((n) => as(n, `select public.join_challenge('${full.code}');`)));
    const inside = await psql(`select count(*) from public.challenge_players where challenge_id = '${full.id}'`);
    check("five people race for the last seat: one gets in", inside === "20" && tries.filter((t) => t.status === "fulfilled").length === 1, inside);
    // The same person tapping JOIN twice.
    const twice = await make("live");
    const taps = await Promise.allSettled([1, 2, 3].map(() => as(2, `select public.join_challenge('${twice.code}');`)));
    check("a triple tap on JOIN joins once, without an error", taps.every((t) => t.status === "fulfilled") && await psql(`select count(*) from public.challenge_players where challenge_id = '${twice.id}'`) === "2", JSON.stringify(taps));

    // An answer is being saved (slowed to 1 s) while the host closes the question and opens the next.
    await as(1, `select public.live_advance('${twice.id}', null, 'lobby');`);
    await psql(`update public.challenges set live_phase_at = clock_timestamp() - interval '2 seconds' where id = '${twice.id}';
      create function public.slow() returns trigger language plpgsql as $$ begin perform pg_sleep(1); return new; end $$;
      create trigger slow before insert on public.challenge_answers for each row execute function public.slow();`);
    const answer = as(2, `select public.submit_challenge_answer('${twice.id}', 0, 'A', 1, true);`);
    await wait(500);
    await as(1, `select public.live_advance('${twice.id}', 0, 'question'); select public.live_advance('${twice.id}', 0, 'answer');`);
    await answer;
    const next = await psql(`select live_index || ' ' || live_answered from public.challenges where id = '${twice.id}'`);
    check("a last-moment answer is not counted toward the next question", next === "1 0", `question index and answered: ${next}`);

    // The last two players of an anytime challenge finish together.
    const pair = await make("async");
    await as(2, `select public.join_challenge('${pair.code}');`);
    await Promise.all([1, 2].map((n) => as(n, `begin; select public.finish_challenge('${pair.id}'); select pg_sleep(1); commit;`)));
    check("two players finishing together reveal the results", await psql(`select ended_at is not null from public.challenges where id = '${pair.id}'`) === "t", "still hidden");
  } finally { docker("rm", "-f", box); }
  console.log(failed ? `failed ${failed}` : "all passed");
  process.exit(failed ? 1 : 0);
})().catch((error) => { console.error("STOPPED", error.message); process.exit(1); });

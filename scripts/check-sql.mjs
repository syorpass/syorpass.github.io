// Applies every file in supabase/ to a throwaway local Postgres and runs the rolled-back checks. Needs Docker running.
//   npm run check:sql
// It makes one container with its data in memory and removes it at the end. It never contacts Supabase.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const NAME = `syorpass-sql-${process.pid}`;
const IMAGE = process.env.CSC_PG_IMAGE || "postgres:16-alpine";
const docker = (args, input) => spawnSync("docker", args, { input, encoding: "utf8", timeout: 30000 });
const sql = (text) => {
  const run = docker(["exec", "-i", NAME, "psql", "-q", "-h", "127.0.0.1", "-U", "postgres", "-v", "ON_ERROR_STOP=1"], text);
  return { ok: run.status === 0, text: `${run.stdout}${run.stderr}` };
};
const file = (name) => readFileSync(`supabase/${name}.sql`, "utf8");
const apply = (name, text = file(name)) => {
  const result = sql(text);
  if (!result.ok) throw new Error(`${name}: ${result.text.split("\n").filter((line) => !line.includes("NOTICE")).join("\n")}`);
};

const MIGRATIONS = ["schema", "admin_console", "admin_attempt_reset", "admin_attempt_delete", "challenges", "guests", "live_challenges", "challenges_late_join_and_counts", "finished_attempts_guard", "account_delete", "usage_limits", "admin_page"];
const CHECKS = ["challenges_rls_check", "guests_rls_check", "live_challenges_rls_check", "challenges_late_join_and_counts_check", "finished_attempts_guard_check", "account_delete_check", "usage_limits_check", "admin_page_check"];

let failed = false;
try {
  const started = docker(["run", "-d", "--rm", "--name", NAME, "--memory", "512m", "--tmpfs", "/var/lib/postgresql/data", "-e", "POSTGRES_PASSWORD=local-test", IMAGE]);
  if (started.status !== 0) throw new Error(`Docker could not start ${IMAGE}: ${started.stderr || started.error}`);
  for (let tries = 0; !sql("select 1").ok; tries += 1) {
    if (tries > 40) throw new Error("The test database did not start.");
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  apply("stub", readFileSync("scripts/data/supabase-stub.sql", "utf8"));
  MIGRATIONS.forEach((name) => apply(name));
  // Running a new file twice must be safe.
  ["finished_attempts_guard", "account_delete", "usage_limits", "admin_page"].forEach((name) => apply(name));
  for (const name of CHECKS) {
    const line = sql(file(name)).text.split("\n").find((text) => text.includes("ERROR")) || "no result";
    const score = line.match(/(\d+)\/(\d+) passed(.*)/);
    const ok = Boolean(score && score[1] === score[2] && !score[3].trim());
    failed ||= !ok;
    console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${line.replace(/^.*ERROR:\s*/, "")}`);
  }
} catch (error) {
  failed = true;
  console.error(error.message);
} finally {
  docker(["rm", "-f", NAME]);
}
process.exit(failed ? 1 : 0);

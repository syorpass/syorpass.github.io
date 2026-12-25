// npm test: every check that needs only Node (no browser, Docker or credentials), side by side. Runs before each deploy.
import { exec } from "node:child_process";

const CHECKS = ["check", "validate:data", "check:admin", "check:challenges", "check:pick", "check:xp", "check:locker", "check:race", "check:run", "check:outbox", "check:resume"];
await Promise.all(CHECKS.map((name) => new Promise((resolve) => {
  exec(`npm run -s ${name}`, { maxBuffer: 1e8, timeout: 120000 }, (error, stdout, stderr) => {
    console.log(`${error ? "FAIL" : "ok  "} ${name}`);
    if (error) { process.exitCode = 1; console.log(stdout + stderr); }
    resolve();
  });
})));

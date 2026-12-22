// A second function with the same name in one scope silently replaces the first (this blanked every line-chart
// question from 2026-12-11 to 2026-12-22). node --check does not catch it, so this does.
import { readdirSync, readFileSync } from "node:fs";

let failed = false;
for (const file of readdirSync("app").filter((name) => name.endsWith(".js"))) {
  const seen = new Map();
  readFileSync(`app/${file}`, "utf8").split(/\r?\n/).forEach((line, index) => {
    // Top-level scope of these files is column 0, or column 2 inside the app closure.
    const match = line.match(/^(?: {2})?(?:async )?function (\w+)\s*\(/);
    if (!match) return;
    if (seen.has(match[1])) { failed = true; console.error(`${file}:${index + 1} redeclares ${match[1]} (first at line ${seen.get(match[1])})`); }
    else seen.set(match[1], index + 1);
  });
}
if (failed) process.exit(1);
console.log("functions: no duplicate names");

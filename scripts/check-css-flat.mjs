// Fails if any app stylesheet uses native CSS nesting: Safari before iOS 17.2 drops or misreads nested rules,
// which left the whole redesign unstyled on iOS 16 phones (2026-12-03). Write every rule with its full selector.
import { readFileSync, readdirSync } from "node:fs";

const dir = new URL("../app/", import.meta.url);
let bad = 0;
for (const name of readdirSync(dir).filter((file) => file.endsWith(".css"))) {
  const css = readFileSync(new URL(name, dir), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/"[^"]*"|'[^']*'/g, '""');
  const stack = [];
  let prelude = "";
  let line = 1;
  for (const ch of css) {
    if (ch === "\n") line += 1;
    if (ch === "{") {
      const head = prelude.trim();
      // A style rule may only sit at the top level or inside a grouping at-rule (@media, @supports, ...).
      if (!head.startsWith("@") && stack.includes("rule")) { console.error(`${name}:${line}: nested rule "${head.slice(0, 60)}"`); bad += 1; }
      stack.push(head.startsWith("@") ? "at" : "rule");
      prelude = "";
    } else if (ch === "}") { stack.pop(); prelude = ""; }
    else if (ch === ";") prelude = "";
    else prelude += ch;
  }
}
if (bad) { console.error(`${bad} nested CSS rules; flatten them so older iPhones can read the stylesheet.`); process.exit(1); }
console.log("css: no nested rules");

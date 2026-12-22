// Opens one question for every distinct stimulus (passage, table, chart, figure) and one without, and checks that each
// draws with 4 choices and no page error. Local only (needs Microsoft Edge): npm run qa:render
const fs = require("fs"), path = require("path"), vm = require("vm");
const start = require("./qa-edge.cjs");

const bank = path.join(__dirname, "../app/question-bank");
const w = { CSC_EXAM_VERSIONS: [] }; w.window = w; vm.createContext(w);
for (const file of ["manifest.js", ...fs.readdirSync(bank).filter((name) => /^version-\d+\.js$/.test(name))]) vm.runInContext(fs.readFileSync(path.join(bank, file), "utf8"), w);
const seen = new Map();
for (const question of w.CSC_EXAM_VERSIONS.flatMap((version) => version.questions)) {
  const key = JSON.stringify(question.stimulus || null);
  if (!seen.has(key)) seen.set(key, question.id);
}
const VERSIONS = w.CSC_EXAM_VERSIONS.map((_, index) => String(index + 1).padStart(2, "0"));
const ids = [...seen.values()];

(async () => {
  const { browser, base, stop } = await start();
  const queue = [...ids], bad = [];
  await Promise.all(Array.from({ length: 6 }, async () => {
    const page = await (await browser.newContext({ reducedMotion: "reduce" })).newPage(); // own window: background tabs are throttled
    let errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => message.type() === "error" && !/Failed to load|net::|runtime\.lastError/.test(message.text()) && errors.push(message.text()));
    // Blocked inside the browser: pictures, the sign-in library (fixtures never sign in) and every bank file except the one
    // that holds the question. Parsing all 23 on every page made this take minutes.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Network.enable");
    let version = "";
    for (let id = queue.shift(); id; id = queue.shift()) {
      errors = [];
      if (id.slice(1, 3) !== version) {
        version = id.slice(1, 3);
        await cdp.send("Network.setBlockedURLs", { urls: ["*jsdelivr.net*", "*cloudflare.com*", "*.webp*", "*.png*", "*.woff2*", ...VERSIONS.filter((name) => name !== version).map((name) => `*version-${name}.js*`)] });
      }
      try {
        await page.goto(`${base}?fixture=exam&question=${id}`, { waitUntil: "domcontentloaded" });
        await page.locator(".gx-choice, [data-crash]").first().waitFor({ timeout: 10000 });
        const choices = await page.locator(".gx-choice[data-choice]").count();
        if (choices !== 4) errors.push(`${choices} choices`);
      } catch (error) { errors.push(error.message.split("\n")[0]); }
      if (!errors.length) continue;
      bad.push(id);
      console.log("FAIL", id, errors.join("; ").slice(0, 200));
    }
  }));
  console.log(`render: ${ids.length - bad.length} of ${ids.length} distinct stimuli drew correctly`);
  await stop(bad.length ? 1 : 0);
})().catch((error) => { console.error(error); process.exit(1); });

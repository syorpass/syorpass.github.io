// Home hub and solo play (redesign step 2) in headless Microsoft Edge, through the real save path against a fake Supabase.
//   node qa/2026-11-30-hub/check.cjs        screenshots: qa/2026-11-30-hub/shots (not committed)
const path = require("path"), fs = require("fs"), http = require("http"), os = require("os"), cp = require("child_process");
const { chromium } = require(path.join(process.env.LOCALAPPDATA, "csc-reviewer/qa-deps/node_modules/playwright"));
const APP = path.join(__dirname, "../../app");
const SHOTS = path.join(__dirname, "shots");
fs.mkdirSync(SHOTS, { recursive: true });
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png" };
const server = http.createServer((req, res) => {
  const file = path.join(APP, decodeURIComponent(req.url.split("?")[0]));
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
  res.end(fs.readFileSync(file));
}).listen(0);
const BASE = `http://127.0.0.1:${server.address().port}/index.html`;

// Every check is declared up front; a missing or unexpected name fails the run.
const EXPECTED = [
  "hub d: fits without scrolling", "hub d: nothing sideways or clipped", "hub d: four modes and Quick Play", "hub d: level from history",
  "quick: countdown then question 1", "quick: clock and points shown", "quick: answer saved to the database", "quick: reload resumes at question 3",
  "quick: finish saves a submitted attempt", "end: score, XP and level shown", "end: answers list reachable by wheel", "end: explanation opens",
  "end: XP gain matches the rule", "hub: XP went up by the gain", "setup: fits without scrolling", "study: no clock, no points",
  "study: explanation after each answer", "offline finish: says not saved, keeps trying", "offline finish: saved after retry",
  "hub m: tab bar at the bottom", "hub m: nothing sideways", "no page errors"
];
const results = new Map();
const check = (name, ok, detail = "") => { if (results.has(name)) throw new Error(`duplicate check ${name}`); results.set(name, Boolean(ok)); if (!ok) console.log("FAIL", name, detail); };

// ---- Fake Supabase: one signed-in member, attempts and answers kept in Node.
const ME = "bbbbbbbb-0000-4000-8000-000000000001";
const db = { attempts: [], answers: [], down: false, log: [] };
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const user = { id: ME, aud: "authenticated", email: "chi@example.test", is_anonymous: false, app_metadata: { provider: "email", providers: ["email"] }, user_metadata: { nickname: "Chi" } };
const session = () => ({ access_token: `${b64({ alg: "HS256" })}.${b64({ sub: ME, role: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 })}.${b64("x")}`, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r", user });
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
const eq = (url, key) => (url.searchParams.get(key) || "").replace(/^eq\./, "");
async function supabase(route) {
  const request = route.request(), url = new URL(request.url()), p = url.pathname, method = request.method();
  const reply = (status, body) => route.fulfill({ status, headers: { ...CORS, "content-type": "application/json" }, body: JSON.stringify(body) });
  if (method === "OPTIONS") return route.fulfill({ status: 200, headers: CORS });
  const body = (() => { try { return JSON.parse(request.postData() || "null"); } catch { return null; } })();
  const table = p.split("/").pop(), one = /vnd\.pgrst\.object/.test(request.headers().accept || "");
  db.log.push([method, table]);
  if (p.startsWith("/auth/v1/token")) return reply(200, session());
  if (p.startsWith("/auth/v1/user")) return reply(200, user);
  if (p.startsWith("/auth/")) return reply(200, {});
  if (db.down && method !== "GET") return route.abort();
  if (table === "attempts") {
    if (method === "POST") { const row = [body].flat()[0]; db.attempts.push({ ...row }); return reply(201, one ? row : [row]); }
    if (method === "PATCH") { const row = db.attempts.find((a) => a.id === eq(url, "id")); Object.assign(row, body); return reply(200, one ? row : [row]); }
    if (method === "DELETE") { db.attempts = db.attempts.filter((a) => a.id !== eq(url, "id")); return reply(204, null); }
    const rows = db.attempts.map((a) => ({ ...a, attempt_answers: db.answers.filter((x) => x.attempt_id === a.id) }));
    return reply(200, rows);
  }
  if (table === "attempt_answers") {
    for (const row of [body].flat()) {
      const at = db.answers.findIndex((x) => x.attempt_id === row.attempt_id && x.question_id === row.question_id);
      if (at >= 0) db.answers[at] = { ...db.answers[at], ...row }; else db.answers.push({ ...row });
    }
    return reply(201, [body].flat());
  }
  if (table === "profiles") return one ? reply(200, { user_id: ME, name: "Chi Santos", nickname: "Chi", email: "chi@example.test", avatar_preset: 2 }) : reply(200, [{ user_id: ME, name: "Chi Santos", nickname: "Chi", email: "chi@example.test", avatar_preset: 2 }]);
  if (one) return reply(406, { code: "PGRST116", message: "no rows" });
  return reply(200, []);
}

function fits() {
  const R = (e) => e.getBoundingClientRect(), gx = document.querySelector(".chx"), bad = [];
  if (gx.scrollWidth > gx.clientWidth + 1) bad.push("sideways");
  gx.querySelectorAll(".chx-btn,.chx-mode,.chx-tab,.chx-pill,.chx-hubtag,.chx-chip,.chx-kind,h1,h2").forEach((e) => {
    const r = R(e);
    if (r.width && (r.left < -1 || r.right > innerWidth + 1 || e.scrollWidth > e.clientWidth + 2)) bad.push(`clipped ${e.className} ${e.textContent.trim().slice(0, 24)}`);
  });
  gx.querySelectorAll("button").forEach((e) => { const r = R(e); if (r.width && r.height < 44 && !e.closest(".chx-tabs")) bad.push(`small ${e.textContent.trim().slice(0, 20)} ${Math.round(r.height)}`); });
  return bad;
}

(async () => {
  const port = 9800 + Math.floor(Math.random() * 90);
  const edge = cp.spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "csc-hub-"))}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
  process.on("exit", () => edge.kill());
  let browser;
  for (let i = 0; i < 60 && !browser; i += 1) { try { browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); } catch { await new Promise((r) => setTimeout(r, 250)); } }
  const page = browser.contexts()[0].pages()[0], errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/status of|ERR_FAILED|Failed to load|favicon|net::/.test(m.text()) && errors.push(m.text()));
  await page.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.CSC_SUPABASE_CONFIG={url:"https://fake.supabase.co",publishableKey:"fake"};' }));
  await page.route("https://fake.supabase.co/**", supabase);
  await page.route("https://challenges.cloudflare.com/**", (r) => r.abort());
  await page.addInitScript((s) => localStorage.setItem("sb-fake-auth-token", JSON.stringify(s)), session());
  const button = (name) => page.getByRole("button", { name, exact: true });
  const shot = (name) => page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
  const open = async () => { await page.goto(BASE); await page.locator(".chx-hub").waitFor({ timeout: 20000 }); await page.waitForTimeout(300); };
  const fitsNow = async () => { const c = page.locator(".chx"); return c.evaluate((e) => e.scrollHeight <= e.clientHeight + 1); };
  const level = () => page.locator(".chx-levelcard").innerText();
  const answerTile = async (n) => { await page.locator("[data-ch-choice]:not([disabled])").nth(n).click(); await page.locator(".chx-verdict").waitFor(); };

  try {
    await page.setViewportSize({ width: 1536, height: 736 });
    await open();
    await shot("hub-d");
    check("hub d: fits without scrolling", await fitsNow());
    const bad = await page.evaluate(fits);
    check("hub d: nothing sideways or clipped", !bad.length, bad.join("; "));
    check("hub d: four modes and Quick Play", (await page.locator(".chx-mode").count()) === 4 && (await button("PLAY").isVisible()));
    check("hub d: level from history", /Level 1\b/.test(await level()) && /0 \/ 150/.test(await level()), await level());

    // Quick Play, through the real save path.
    await button("PLAY").click();
    const counted = await page.locator(".chx-count").waitFor({ timeout: 4000 }).then(() => true, () => false);
    await page.locator("[data-ch-choice]").first().waitFor({ timeout: 8000 });
    check("quick: countdown then question 1", counted && /1 of 10/.test(await page.locator(".chx-chip-top").first().innerText()));
    check("quick: clock and points shown", (await page.locator("[data-chx-seconds]").count()) === 1 && (await page.locator("[data-chx-score]").count()) === 1);
    await shot("quick-question");
    await answerTile(0);
    await shot("quick-verdict");
    await button("NEXT").click();
    await answerTile(1);
    await page.waitForTimeout(2600);
    const attempt = db.attempts[0];
    check("quick: answer saved to the database", attempt && attempt.options?.solo?.kind === "quick" && db.answers.filter((x) => x.attempt_id === attempt.id && (x.selected_choice || x.skipped)).length === 2);
    await open();
    await button("CONTINUE").click();
    await page.locator("[data-ch-choice]").first().waitFor({ timeout: 8000 });
    check("quick: reload resumes at question 3", /3 of 10/.test(await page.locator(".chx-chip-top").first().innerText()), JSON.stringify(db.log.filter((r) => r[0] !== "GET")) + " answers " + db.answers.filter((x) => x.selected_choice).length + " " + (await page.locator(".chx-chip-top").first().innerText()));
    for (let i = 2; i < 10; i += 1) {
      if (i > 2) await page.locator("[data-ch-choice]").first().waitFor();
      await answerTile(i % 4);
      await button(i === 9 ? "FINISH" : "NEXT").click();
    }
    await page.locator(".chx-endsheet").waitFor();
    await page.waitForTimeout(800);
    check("quick: finish saves a submitted attempt", db.attempts[0].status === "submitted" && db.answers.filter((x) => x.attempt_id === attempt.id && (x.selected_choice || x.skipped)).length === 10);
    const endText = await page.locator(".chx-endsheet").innerText();
    check("end: score, XP and level shown", / of 10/.test(endText) && /XP/.test(endText) && /Level/.test(endText), endText);
    await shot("end-d");
    // Reachability: wheel the page until the last answer is in view, then open it.
    const last = page.locator(".chx-qa summary").last();
    await page.mouse.move(700, 400);
    for (let i = 0; i < 12; i += 1) { await page.mouse.wheel(0, 240); await page.waitForTimeout(80); }
    const box = await last.boundingBox();
    check("end: answers list reachable by wheel", box && box.y + box.height <= 736 && box.y >= 0, JSON.stringify(box));
    await last.click();
    check("end: explanation opens", await page.locator(".chx-qa[open] > div").last().isVisible());
    await shot("end-d-lower");
    const right = db.answers.filter((x) => x.attempt_id === attempt.id).sort((a, b) => a.position - b.position).map((x) => x.selected_choice === x.correct_choice);
    let expected = 50, streak = 0;
    for (const ok of right) { streak = ok ? streak + 1 : 0; if (ok) expected += 10 + (streak >= 5 ? 5 : 0); }
    const gain = Number((await page.locator(".chx-stat b.is-good").innerText()).replace(/\D/g, ""));
    check("end: XP gain matches the rule", gain === expected, `${gain} vs ${expected}`);
    await button("HOME").click();
    await page.locator(".chx-hub").waitFor();
    const lv = window_level(expected);
    check("hub: XP went up by the gain", (await level()).includes(`${lv.into} / ${lv.need}`), await level());

    // Practice a topic: Study, 5 questions.
    await page.getByRole("button", { name: /Practice a topic/ }).click();
    await page.locator(".chx-kind").first().waitFor();
    check("setup: fits without scrolling", await fitsNow(), await page.locator(".chx").evaluate((e) => `${e.scrollHeight} > ${e.clientHeight}`));
    await shot("setup-d");
    await page.locator('[data-so-kind="study"]').click();
    await page.locator('[data-so-count="5"]').click();
    await button("START").click();
    await page.locator("[data-ch-choice]").first().waitFor({ timeout: 8000 });
    check("study: no clock, no points", (await page.locator("[data-chx-seconds]").count()) === 0 && (await page.locator("[data-chx-score]").count()) === 0);
    await answerTile(2);
    check("study: explanation after each answer", (await page.locator(".chx-note").innerText()).length > 10 && (await page.locator(".chx-gains").count()) === 0);
    await shot("study-verdict");
    for (let i = 1; i < 5; i += 1) { await button("NEXT").click(); await answerTile(i % 4); }
    // The connection drops before the finish.
    db.down = true;
    await button("FINISH").click();
    await page.locator(".chx-saveline").waitFor({ timeout: 5000 });
    check("offline finish: says not saved, keeps trying", /Not saved online yet/.test(await page.locator(".chx-saveline").innerText()));
    await shot("end-offline");
    db.down = false;
    await button("Try saving again").click();
    const saved = await page.locator(".chx-saveline").waitFor({ state: "detached", timeout: 6000 }).then(() => true, () => false);
    check("offline finish: saved after retry", saved && db.attempts.find((a) => a.options?.solo?.kind === "study")?.status === "submitted");

    // Phone.
    await page.setViewportSize({ width: 390, height: 844 });
    await button("HOME").click();
    await page.locator(".chx-hub").waitFor();
    await page.waitForTimeout(300);
    const bar = await page.locator(".chx-tabs").boundingBox();
    check("hub m: tab bar at the bottom", bar && Math.abs(bar.y + bar.height - 844) <= 1, JSON.stringify(bar));
    const badM = await page.evaluate(fits);
    check("hub m: nothing sideways", !badM.length, badM.join("; "));
    await shot("hub-m");
  } catch (error) {
    console.log("ERROR", error.message);
    await shot("error").catch(() => {});
  }
  check("no page errors", !errors.length, errors.join(" | "));
  const ran = [...results.keys()];
  const missingChecks = EXPECTED.filter((name) => !results.has(name));
  const unexpected = ran.filter((name) => !EXPECTED.includes(name));
  const failedChecks = ran.filter((name) => !results.get(name));
  console.log(`expected ${EXPECTED.length}, executed ${ran.length}, passed ${ran.length - failedChecks.length}, failed ${failedChecks.length}, not run ${missingChecks.length}${unexpected.length ? `, unexpected ${unexpected.join(", ")}` : ""}`);
  if (missingChecks.length) console.log("NOT RUN", missingChecks.join(" | "));
  await browser.close().catch(() => {});
  server.close();
  process.exit(failedChecks.length || missingChecks.length || unexpected.length ? 1 : 0);
})();

// Level math from app/progression.js for the expected hub numbers.
function window_level(xp) {
  let level = 1, floor = 0;
  while (xp >= floor + 100 + 50 * level) { floor += 100 + 50 * level; level += 1; }
  return { into: xp - floor, need: 100 + 50 * level };
}

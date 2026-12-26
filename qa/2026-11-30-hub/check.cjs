// Home hub and solo play (redesign step 2) in headless Microsoft Edge, through the real save path against a fake Supabase.
//   node qa/2026-11-30-hub/check.cjs        screenshots: qa/2026-11-30-hub/shots (not committed)
const path = require("path"), fs = require("fs"), http = require("http"), cp = require("child_process");
const { chromium } = require(path.join(process.env.LOCALAPPDATA, "csc-reviewer/qa-deps/node_modules/playwright"));
const select = require("../../scripts/pgrst-select.cjs");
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
  "paragraph order: the answer screen has the sentences in the right order",
  "hub d: fits without scrolling", "hub d: nothing sideways or clipped", "hub d: Today strip clear of cards, no characters in the corners", "hub d: four modes and Quick Play", "hub d: only the Quick Play icon loops", "hub d: reduced motion keeps them still", "hub d: level from history",
  "fix: home card counts the pile", "fix: wrong and flagged counted once each", "fix: oldest first with where it was missed", "fix: passage beside the question",
  "fix: passage and answers fit without scrolling", "fix: end screen shows the pile shrinking", "fix: XP is 15 per fix", "fix: the missed one stays in the pile",
  "quick: countdown then question 1", "quick: clock and points shown", "quick: only short questions on short clocks", "quick: answer saved to the database", "quick: reload resumes at question 3",
  "quick: finish saves a submitted attempt", "end: score, XP and level shown", "end: answers list reachable by wheel", "end: explanation opens",
  "end: XP gain matches the rule", "hub: XP went up by the gain", "setup: fits without scrolling", "study: no clock, no points",
  "study: explanation after each answer", "offline finish: says not saved, keeps trying", "offline finish: saved after retry",
  "progress: level and XP by source", "setup: passages and charts offered, old Practice link gone", "passages: a set comes whole and shows beside the question", "setup: word problems and assumptions offered", "paragraph order: sentences readable", "me: locker opens from the top bar", "me: avatars animate, top bar still", "me: back arrow to the page it came from", "me: borders preview without your avatar", "me: every border on screen moves", "me: wear saves to the account", "me: top bar wears it after a reload", "hub m: tab bar at the bottom", "hub m: nothing sideways", "fix m: passage scrolls in its own panel", "fix m: answers reachable by wheel", "charts m: chart and table show whole", "phone: every page fits sideways", "old practice links and buttons lead to the hub", "no page errors"
];
const results = new Map();
const check = (name, ok, detail = "") => { if (results.has(name)) throw new Error(`duplicate check ${name}`); results.set(name, Boolean(ok)); if (!ok) console.log("FAIL", name, detail); };

// ---- Fake Supabase: one signed-in member, attempts and answers kept in Node.
const ME = "bbbbbbbb-0000-4000-8000-000000000001";
const db = { attempts: [], answers: [], down: false, log: [] };

// A finished mock from an earlier day: the four reading items wrong, one right but flagged, one right.
{
  const vm = require("vm");
  const bank = path.join(APP, "question-bank");
  const w = { CSC_EXAM_VERSIONS: [] }; w.window = w; vm.createContext(w);
  for (const file of ["manifest.js", "version-17.js"]) vm.runInContext(fs.readFileSync(path.join(bank, file), "utf8"), w);
  const byId = new Map(w.CSC_EXAM_VERSIONS.flatMap((version) => version.questions).map((question) => [question.id, question]));
  const id = "aaaaaaaa-1111-4111-8111-000000000017", at = "2026-11-01T09:00:00.000Z";
  const plan = [["v17-q077", false, false], ["v17-q078", false, false], ["v17-q079", false, false], ["v17-q080", false, false], ["v17-q001", true, true], ["v17-q002", true, false]];
  db.attempts.push({ id, user_id: ME, mode: "full", title: "Mock 17", exam_version_id: w.CSC_EXAM_VERSIONS[0].id, status: "submitted", started_at: at, submitted_at: at, updated_at: at, elapsed_seconds: 600, current_question_index: 5, total_questions: plan.length, total_time_seconds: 11400, score: 2, percent: 33, options: {}, question_order: plan.map((row) => row[0]) });
  plan.forEach(([qid, right, flagged], position) => {
    const q = byId.get(qid);
    const wrong = q.choices.find((choice) => choice.id !== q.correctChoice).id;
    db.answers.push({ attempt_id: id, user_id: ME, question_id: qid, position, display_number: position + 1, section: q.section, subtopic: q.subtopic, csc_skill: q.cscSkill, prompt: q.prompt, choices: q.choices, correct_choice: q.correctChoice, explanation: q.explanation, stimulus: q.stimulus || null, selected_choice: right ? q.correctChoice : wrong, skipped: false, flagged, time_spent_seconds: 40, answer_history: [] });
  });
}
const BASE_XP = 2 * 6 + 300 + 50;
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
  if (p.startsWith("/auth/v1/user")) {
    if (method === "PUT" && body?.data) user.user_metadata = { ...user.user_metadata, ...body.data };
    return reply(200, user);
  }
  if (p.startsWith("/auth/")) return reply(200, {});
  if (db.down && method !== "GET") return route.abort();
  if (table === "attempts") {
    if (method === "POST") { const row = [body].flat()[0]; db.attempts.push({ ...row }); return reply(201, one ? row : [row]); }
    if (method === "PATCH") { const row = db.attempts.find((a) => a.id === eq(url, "id")); Object.assign(row, body); return reply(200, one ? row : [row]); }
    if (method === "DELETE") { db.attempts = db.attempts.filter((a) => a.id !== eq(url, "id")); return reply(204, null); }
    const rows = db.attempts.map((a) => ({ ...a, attempt_answers: db.answers.filter((x) => x.attempt_id === a.id) })).filter((a) => !url.searchParams.has("id") || url.searchParams.get("id").includes(a.id));
    return reply(200, select(rows, url.searchParams.get("select")));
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
  const edge = cp.spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--mute-audio", `--remote-debugging-port=${port}`, `--user-data-dir=${require("../../scripts/qa-profile.cjs")()}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
  process.on("exit", () => edge.kill());
  let browser;
  for (let i = 0; i < 60 && !browser; i += 1) { try { browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); } catch { await new Promise((r) => setTimeout(r, 250)); } }
  const page = browser.contexts()[0].pages()[0], errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/status of|ERR_FAILED|Failed to load|favicon|net::/.test(m.text()) && errors.push(m.text()));
  await page.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.CSC_SUPABASE_CONFIG={url:"https://fake.supabase.co",publishableKey:"fake"};' }));
  await page.route("https://fake.supabase.co/**", supabase);
  await page.route("https://challenges.cloudflare.com/**", (r) => r.abort());
  // Signed in once; later loads keep what supabase-js saved (an updated user, for example).
  await page.addInitScript((s) => localStorage.getItem("sb-fake-auth-token") || localStorage.setItem("sb-fake-auth-token", JSON.stringify(s)), session());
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
    const clash = await page.evaluate(() => {
      const box = (e) => e.getBoundingClientRect();
      const today = box(document.querySelector(".chx-today"));
      const hit = (r) => r.left < today.right && r.right > today.left && r.top < today.bottom && r.bottom > today.top;
      const others = [...document.querySelectorAll(".chx-mode")].map(box).filter((r) => r.width);
      return { pets: document.querySelectorAll(".chx-hub ~ .chx-crowd").length, hits: others.filter(hit).length, text: document.querySelector(".chx-today").innerText.replace(/\s+/g, " ") };
    });
    check("hub d: Today strip clear of cards, no characters in the corners", clash.pets === 0 && !clash.hits && /This week/i.test(clash.text) && /Last Real Exam/i.test(clash.text), JSON.stringify(clash));
    check("hub d: four modes and Quick Play", (await page.locator(".chx-mode").count()) === 4 && (await button("PLAY").isVisible()));
    const loops = () => page.evaluate(() => [".chx-mode img", ".chx-quickart", ".chx-top .lk-in img"].map((q) => [...document.querySelectorAll(q)].filter((e) => e.getAnimations().some((x) => x.effect.getTiming().iterations === Infinity)).length));
    const moving = await loops();
    check("hub d: only the Quick Play icon loops", moving[0] === 0 && moving[1] === 1 && moving[2] === 0, moving.join(",")); // top-bar avatar is the still; the big ones animate in the image itself
    await page.emulateMedia({ reducedMotion: "reduce" });
    const still = await loops();
    await page.emulateMedia({ reducedMotion: null });
    check("hub d: reduced motion keeps them still", still.every((n) => n === 0), still.join(","));
    const base = window_level(BASE_XP);
    check("hub d: level from history", (await level()).includes(`${base.into} / ${base.need}`), await level());

    // Fix my mistakes: the seeded mock left 4 wrong and 1 flagged.
    check("fix: home card counts the pile", /5 to fix/.test(await page.getByRole("button", { name: /Fix my mistakes/ }).innerText()));
    await page.getByRole("button", { name: /Fix my mistakes/ }).click();
    await page.locator(".chx-fixsheet").waitFor();
    const fixText = await page.locator(".chx-fixsheet").innerText();
    check("fix: wrong and flagged counted once each", /5 to fix/.test(fixText) && /4 you got wrong, 1 you flagged/.test(fixText), fixText);
    check("fix: oldest first with where it was missed", /Mock 17/.test(await page.locator(".chx-fixnext li").first().innerText()));
    await shot("fix-d");
    await button("FIX 5").click();
    await page.locator("[data-ch-choice]").first().waitFor({ timeout: 8000 });
    const fixRun = db.attempts.find((a) => a.options?.solo?.kind === "fix");
    const correctAt = (i) => "ABCD".indexOf(db.answers.find((x) => x.attempt_id === fixRun.id && x.position === i).correct_choice);
    const stim = await page.locator(".chx-stimbox").boundingBox();
    check("fix: passage beside the question", stim && /The Last Trip/.test(await page.locator(".chx-stimbox").innerText()) && stim.x + stim.width < (await page.locator(".chx-card").boundingBox()).x, JSON.stringify(stim));
    const lastTile = await page.locator(".chx-tile").last().boundingBox();
    check("fix: passage and answers fit without scrolling", (await fitsNow()) && lastTile.y + lastTile.height <= 736, JSON.stringify(lastTile));
    await shot("fix-play-d");
    for (let i = 0; i < 5; i += 1) {
      if (i) await page.locator("[data-ch-choice]:not([disabled])").first().waitFor();
      await answerTile(i === 3 ? (correctAt(i) + 1) % 4 : correctAt(i));
      if (i === 0) { await page.waitForTimeout(1500); await shot("fix-verdict-d"); }
      await button(i === 4 ? "FINISH" : "NEXT").click();
    }
    await page.locator(".chx-endsheet").waitFor();
    await page.waitForTimeout(600);
    const fixEnd = await page.locator(".chx-endsheet").innerText();
    check("fix: end screen shows the pile shrinking", /4 fixed!/.test(fixEnd) && /from 5 to 1/.test(fixEnd), fixEnd);
    const fixGain = Number((await page.locator(".chx-stat b.is-good").innerText()).replace(/\D/g, ""));
    check("fix: XP is 15 per fix", fixGain === 4 * 15 + 50, String(fixGain));
    await shot("fix-end-d");
    await button("HOME").click();
    await page.locator(".chx-hub").waitFor();
    check("fix: the missed one stays in the pile", /1 to fix/.test(await page.getByRole("button", { name: /Fix my mistakes/ }).innerText()));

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
    const attempt = db.attempts.find((a) => a.options?.solo?.kind === "quick");
    const quickSet = db.answers.filter((x) => x.attempt_id === attempt?.id), size = (x) => x.prompt.length + x.choices.reduce((sum, choice) => sum + choice.text.length, 0);
    check("quick: only short questions on short clocks", quickSet.length === 10 && quickSet.every((x) => size(x) <= 240) && attempt.options.solo.timers.every((secs) => secs >= 20 && secs <= 45), `${quickSet.map(size)} | ${attempt?.options.solo.timers}`);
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
    check("quick: finish saves a submitted attempt", attempt.status === "submitted" && db.answers.filter((x) => x.attempt_id === attempt.id && (x.selected_choice || x.skipped)).length === 10);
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
    let expected = 0, streak = 0;
    for (const ok of right) { streak = ok ? streak + 1 : 0; if (ok) expected += 10 + (streak >= 5 ? 5 : 0); }
    const gain = Number((await page.locator(".chx-stat b.is-good").innerText()).replace(/\D/g, ""));
    check("end: XP gain matches the rule", gain === expected, `${gain} vs ${expected}`);
    await button("HOME").click();
    await page.locator(".chx-hub").waitFor();
    const lv = window_level(BASE_XP + fixGain + expected);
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

    // Reading passages in Practice a topic (2026-12-17): a passage comes with its questions and shows beside them.
    await button("HOME").click();
    await page.getByRole("button", { name: /Practice a topic/ }).click();
    await page.locator('[data-so-skill="Reading comprehension"]').waitFor();
    check("setup: passages and charts offered, old Practice link gone", (await page.locator('[data-so-skill="Data interpretation"]').count()) === 1 && (await page.getByText("Reading passages, charts and full-section sets").count()) === 0);
    while (await page.locator('[data-so-skill][aria-pressed="true"]').count()) await page.locator('[data-so-skill][aria-pressed="true"]').first().click();
    await page.locator('[data-so-skill="Reading comprehension"]').click();
    await page.locator('[data-so-kind="study"]').click();
    await page.locator('[data-so-count="10"]').click();
    await button("START").click();
    await page.locator(".chx-stimbox").waitFor({ timeout: 8000 });
    const passageRun = db.attempts.filter((x) => x.options?.solo?.kind === "study").at(-1);
    const passageIds = db.answers.filter((x) => x.attempt_id === passageRun?.id).sort((x, y) => x.position - y.position).map((x) => x.question_id);
    check("passages: a set comes whole and shows beside the question", passageIds.length === 10 && (await page.locator(".chx-stimbox").innerText()).trim().length > 80, `${passageIds.length}`);
    await shot("passage-d");
    for (let i = 0; i < 10; i += 1) { if (i) await button("NEXT").click(); await answerTile(i % 4); }
    await button("FINISH").click();
    await page.locator(".chx-saveline").waitFor({ state: "detached", timeout: 6000 }).catch(() => {});

    // The longer types (2026-12-24). Paragraph order: the sentences must be readable on the paper card (they were dark on dark).
    await button("HOME").click();
    await page.getByRole("button", { name: /Practice a topic/ }).click();
    await page.locator('[data-so-skill="Paragraph organization"]').waitFor();
    check("setup: word problems and assumptions offered", (await page.locator('[data-so-skill="Word problems"], [data-so-skill="Identifying assumptions and drawing conclusions"]').count()) === 2);
    while (await page.locator('[data-so-skill][aria-pressed="true"]').count()) await page.locator('[data-so-skill][aria-pressed="true"]').first().click();
    await page.locator('[data-so-skill="Paragraph organization"]').click();
    await page.locator('[data-so-kind="study"]').click();
    await page.locator('[data-so-count="5"]').click();
    await button("START").click();
    await page.locator(".chx-card .gx-order li").first().waitFor({ timeout: 8000 });
    const order = await page.evaluate(() => {
      const lum = (c) => c.match(/[\d.]+/g).slice(0, 3).map((v) => v / 255).map((v) => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
      const row = document.querySelector(".gx-order li"), a = lum(getComputedStyle(row).backgroundColor), b = lum(getComputedStyle(row.querySelector("span")).color);
      return { contrast: (Math.max(a, b) + .05) / (Math.min(a, b) + .05), rows: document.querySelectorAll(".gx-order li").length };
    });
    check("paragraph order: sentences readable", order.contrast >= 4.5 && order.rows >= 4, JSON.stringify(order));
    await shot("order-d");
    let inOrder = 0;
    for (let i = 0; i < 5; i += 1) {
      if (i) await button("NEXT").click();
      await answerTile(i % 4);
      // The labels beside the sentences read the same as the right answer's tile, and the explanation is there too.
      inOrder += await page.evaluate(() => {
        const labels = [...document.querySelectorAll(".chx-order-head + .gx-order li b")].map((b) => b.textContent).join(), tile = document.querySelector(".chx-tile.is-right > span").textContent.match(/[A-Z0-9]+/g).join();
        return labels === tile && document.querySelector(".chx-note").textContent.length > 20;
      });
    }
    await shot("order-answer-d");
    check("paragraph order: the answer screen has the sentences in the right order", inOrder === 5, `${inOrder} of 5`);
    await button("FINISH").click();
    await page.locator(".chx-saveline").waitFor({ state: "detached", timeout: 6000 }).catch(() => {});

    // Progress in the night shell, then the locker.
    await open();
    await page.locator(".chx-hub").waitFor();
    await page.getByRole("button", { name: "Progress" }).first().click();
    await page.locator(".gx-xpparts").waitFor();
    check("progress: level and XP by source", /Level \d+/.test(await page.locator(".gx-levelrow").innerText()) && (await page.locator(".gx-xpparts > div").count()) === 5);
    await page.waitForTimeout(1800);
    await shot("progress-d");
    const progressH = await page.locator(".chx").evaluate((e) => e.scrollHeight);
    await page.setViewportSize({ width: 1536, height: Math.min(progressH, 5000) });
    await page.waitForTimeout(300);
    await shot("progress-d-full");
    await page.setViewportSize({ width: 1536, height: 736 });
    await page.getByRole("button", { name: /^Me: your locker/ }).click();
    await page.locator(".lk-locker").waitFor();
    check("me: locker opens from the top bar", (await page.locator(".lk-item").count()) === 12 && /Hatchling/.test(await page.locator(".lk-item.is-on").innerText()));
    await shot("me-d");
    const avSrc = await page.evaluate(() => ({ list: [...document.querySelectorAll(".lk-item .lk-in img")].filter((i) => /-a\.webp/.test(i.src)).length, top: document.querySelector(".chx-top .lk-in img").src }));
    check("me: avatars animate, top bar still", avSrc.list === 12 && !/-a\.webp/.test(avSrc.top), JSON.stringify(avSrc));
    check("me: back arrow to the page it came from", (await page.locator('.chx-backrow [data-action="recent-page"]').count()) === 1);
    await page.locator('[data-lk-tab="border"]').click();
    await page.locator(".lk-av.is-plate").first().waitFor();
    check("me: borders preview without your avatar", (await page.locator(".lk-av.is-plate img:not(.lk-frame)").count()) === 0 && (await page.locator(".lk-av.is-plate").count()) === 9 && (await page.locator(".lk-av.is-plate .lk-frame").count()) === 9);
    const seen = () => page.evaluate(() => [...document.querySelectorAll("canvas.lk-frame")].filter((c) => c.getBoundingClientRect().top < innerHeight - 40).map((c) => c.toDataURL()));
    await page.waitForFunction(() => [...document.querySelectorAll("canvas.lk-frame")].filter((c) => c.getBoundingClientRect().top < innerHeight - 40).every((c) => c.style.backgroundImage === "none"), null, { timeout: 8000 }).catch(() => {});
    const before = await seen(); await page.waitForTimeout(500); const later = await seen();
    check("me: every border on screen moves", before.length >= 5 && before.every((picture, index) => picture !== later[index]), `${before.filter((picture, index) => picture === later[index]).length} still of ${before.length}`);
    await shot("me-borders-d");
    await page.locator('[data-lk-tab="avatar"]').click();
    const wear = page.locator("[data-lk-wear]").first();
    const wearId = await wear.getAttribute("data-lk-wear");
    await wear.click();
    await page.waitForTimeout(800);
    check("me: wear saves to the account", user.user_metadata.locker?.avatar === wearId, JSON.stringify(user.user_metadata));
    await open();
    const topSrc = await page.locator(".chx-top .chx-me .lk-in img").getAttribute("src");
    check("me: top bar wears it after a reload", topSrc && !/chick/.test(topSrc), topSrc);

    // Phone.
    await page.setViewportSize({ width: 390, height: 844 });
    await open();
    await page.locator(".chx-hub").waitFor();
    await page.waitForTimeout(300);
    const bar = await page.locator(".chx-tabs").boundingBox();
    check("hub m: tab bar at the bottom", bar && Math.abs(bar.y + bar.height - 844) <= 1, JSON.stringify(bar));
    const badM = await page.evaluate(fits);
    check("hub m: nothing sideways", !badM.length, badM.join("; "));
    await shot("hub-m");
    await page.getByRole("button", { name: /Fix my mistakes/ }).click();
    await page.getByRole("button", { name: /^FIX \d+$/ }).click();
    await page.locator(".chx-stimbox").waitFor({ timeout: 8000 });
    await page.waitForTimeout(800);
    await shot("fix-play-m");
    check("fix m: passage scrolls in its own panel", await page.locator(".chx-stimbox").evaluate((e) => e.scrollHeight > e.clientHeight && getComputedStyle(e).overflowY === "auto" && e.getBoundingClientRect().height >= 180));
    await page.mouse.move(195, 700);
    for (let i = 0; i < 8; i += 1) { await page.mouse.wheel(0, 240); await page.waitForTimeout(80); }
    const tileM = await page.locator(".chx-tile").last().boundingBox();
    check("fix m: answers reachable by wheel", tileM && tileM.y + tileM.height <= 844 && tileM.x >= 0 && tileM.x + tileM.width <= 390, JSON.stringify(tileM));
    await shot("fix-play-m-lower");

    // Phone tour: full-height shots of every reworked page, nothing sideways or clipped.
    const phoneBad = [];
    const phonePage = async (name) => {
      await page.waitForTimeout(500);
      phoneBad.push(...(await page.evaluate(fits)).filter((b) => !b.startsWith("small")).map((b) => `${name}: ${b}`));
      const small = (await page.evaluate(fits)).filter((b) => b.startsWith("small"));
      if (small.length) console.log(`  ${name} small targets: ${small.join(", ")}`);
      const h = await page.locator(".chx").evaluate((e) => e.scrollHeight);
      await page.setViewportSize({ width: 390, height: Math.max(844, Math.min(h, 5000)) });
      await page.waitForTimeout(300);
      await shot(`${name}-m`);
      await page.setViewportSize({ width: 390, height: 844 });
    };
    await answerTile(0);
    await phonePage("fix-verdict");
    while (!(await button("FINISH").isVisible())) { await button("NEXT").click(); await answerTile(0); }
    await button("FINISH").click();
    await page.locator(".chx-endsheet").waitFor();
    await phonePage("fix-end");
    await button("HOME").click();
    await page.locator(".chx-hub").waitFor();
    await page.getByRole("button", { name: /Fix my mistakes/ }).click();
    await page.locator(".chx-fixsheet").waitFor();
    await phonePage("fix");
    await open();
    await phonePage("hub");
    await page.getByRole("button", { name: /Practice a topic/ }).click();
    await page.locator(".chx-kind").first().waitFor();
    await phonePage("setup");
    // Charts and tables in Practice a topic on a phone (2026-12-24): each one shows whole, and Table swaps the chart out.
    while (await page.locator('[data-so-skill][aria-pressed="true"]').count()) await page.locator('[data-so-skill][aria-pressed="true"]').first().click();
    await page.locator('[data-so-skill="Data interpretation"]').click();
    await page.locator('[data-so-kind="study"]').click();
    await page.locator('[data-so-count="10"]').click();
    await button("START").click();
    await page.locator(".chx-stimbox").waitFor({ timeout: 8000 });
    const chartBad = [];
    const whole = async (name) => chartBad.push(...await page.locator(".chx-stimbox").evaluate((box, label) => {
      const table = box.querySelector(".gx-tablewrap"), bad = [];
      if (box.scrollHeight > box.clientHeight + 2 || box.scrollWidth > box.clientWidth + 1) bad.push(`${label}: panel hides ${box.scrollHeight - box.clientHeight}px`);
      if (table.getClientRects().length && table.scrollWidth > table.clientWidth + 1) bad.push(`${label}: table sideways`);
      return bad;
    }, name));
    for (let i = 0; i < 10; i += 1) {
      if (i) { await button("NEXT").click(); await page.locator("[data-ch-choice]:not([disabled])").first().waitFor(); }
      await whole(`q${i + 1}`);
      const swap = page.locator('.chx-stimbox [data-series="table"]');
      if (await swap.count()) { await swap.click(); await whole(`q${i + 1} table`); if (!(await page.locator(".chx-stimbox .gx-tablewrap").isVisible())) chartBad.push(`q${i + 1}: no table`); }
      if (!i) await shot("chart-m");
      await answerTile(i % 4);
      if (!i) await shot("chart-verdict-m");
    }
    await button("FINISH").click();
    await page.locator(".chx-endsheet").waitFor();
    await page.waitForTimeout(800); // let the finish save before the reload below
    check("charts m: chart and table show whole", !chartBad.length, chartBad.join("; "));
    await open();
    await button("PLAY").click();
    await page.locator("[data-ch-choice]").first().waitFor({ timeout: 8000 });
    await phonePage("quick");
    for (let i = 0; i < 10; i += 1) {
      if (i) await page.locator("[data-ch-choice]").first().waitFor();
      await answerTile(i % 4);
      if (!i) await phonePage("quick-verdict");
      await button(i === 9 ? "FINISH" : "NEXT").click();
    }
    await page.locator(".chx-endsheet").waitFor();
    await phonePage("end");
    await open();
    await page.getByRole("button", { name: /^Me: your locker/ }).click();
    await page.locator(".lk-locker").waitFor();
    await phonePage("me");
    await page.getByRole("button", { name: "Progress" }).first().click();
    await page.locator(".gx-xpparts").waitFor();
    await phonePage("progress");
    check("phone: every page fits sideways", !phoneBad.length, phoneBad.join("; "));

    // The old Practice page is gone (2026-12-24): its links and buttons open the matching hub page.
    const lost = [];
    const lands = async (label, url, action, target) => {
      await page.goto(`${BASE}?${url}`);
      if (action) await page.locator(`[data-action="${action}"]`).first().click();
      if (!(await page.locator(target).first().waitFor({ timeout: 10000 }).then(() => true, () => false))) lost.push(label);
    };
    await lands("old link", "view=practice&category=Numerical%20Ability", "", ".chx-setup");
    const picked = await page.locator('[data-so-skill][aria-pressed="true"]').allInnerTexts();
    if (picked.join() !== "Number sequences,Basic operations,Word problems") lost.push(`old link picks ${picked}`);
    await lands("Results: Practice", "fixture=results", "practice-weakest", ".chx-setup");
    await lands("Old set: Change practice", "fixture=results-practice", "change-practice", ".chx-setup");
    await lands("Old set: Repeat this set", "fixture=results-practice", "so-again", "[data-ch-choice]");
    if (await page.locator("[data-chx-seconds]").count()) lost.push("repeated set has a clock");
    await lands("Empty Progress: Practice", "fixture=progress-empty", "so-setup", ".chx-setup");
    await lands("Mistakes", "fixture=mistakes", "", ".chx-fixsheet");
    await lands("Fix: by run", "fixture=mistakes", "recent-page", ".pg-runs");
    check("old practice links and buttons lead to the hub", !lost.length, lost.join("; "));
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

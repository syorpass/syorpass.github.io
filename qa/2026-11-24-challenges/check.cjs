// Friends' challenge checks in Microsoft Edge. Screens use the app's own fixtures; the save tests run the real code path
// against a fake Supabase that enforces the same rules as supabase/challenges.sql.
//   node qa/2026-11-24-challenges/check.cjs [d|t|m|saves|room|fit|draw] [d|t|m: one size, for fit]      screenshots: qa/2026-11-24-challenges/shots (not committed)
const path = require("path"), fs = require("fs"), http = require("http"), os = require("os"), cp = require("child_process");
const { chromium } = require(path.join(process.env.LOCALAPPDATA, "csc-reviewer/qa-deps/node_modules/playwright"));
const APP = path.join(__dirname, "../../app");
const SHOTS = path.join(__dirname, "shots");
fs.mkdirSync(SHOTS, { recursive: true });
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".ttf": "font/ttf" };
const missing = new Set(), passed = [], failed = [];
const check = (name, ok, detail = "") => { (ok ? passed : failed).push(name); if (!ok) console.log("FAIL", name, detail); };
const server = http.createServer((req, res) => {
  const file = path.join(APP, decodeURIComponent(req.url.split("?")[0]));
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { if (!/favicon|\.map$/.test(req.url)) missing.add(req.url); res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
  // The page pins the real library by hash; these suites swap in a fake one.
  res.end(file.endsWith(".html") ? fs.readFileSync(file, "utf8").replace(/ integrity="[^"]+" crossorigin="anonymous"/, "") : fs.readFileSync(file));
}).listen(0);
const BASE = `http://127.0.0.1:${server.address().port}/index.html`;
const only = process.argv[2];
const AUDIT = process.env.AUDIT === "1"; // PC audit: 1536x736 and 1920x1080 only, screenshot every question
const SIZES = AUDIT ? [["d", 1536, 736], ["w", 1920, 1080]] : [["d", 1536, 736], ["t", 748, 838], ["m", 390, 844]];

// ---- Fake Supabase: the rules of supabase/challenges.sql, kept in Node so they survive a page reload.
const db = { challenges: [], challenge_players: [], challenge_answers: [], down: false, calls: [] };
const ME = "11111111-1111-4111-8111-111111111111", MARA = "22222222-2222-4222-8222-222222222222";
const refuse = (code, message) => ({ data: null, error: { code, message } });
function rpc(name, a) {
  db.calls.push([name, a.p_question_index ?? null]);
  // Harsher than a full outage: answers fail while finishing would work, which is what lost the last answer.
  if (db.down && name !== "finish_challenge") return refuse("", "TypeError: Failed to fetch");
  const c = db.challenges.find((row) => row.id === a.p_challenge), player = db.challenge_players.find((row) => row.challenge_id === a.p_challenge && row.user_id === ME);
  if (name === "submit_challenge_answer") {
    if (!player) return refuse("42501", "You are not in this challenge.");
    if (player.finished_at) return refuse("55000", "You already finished this challenge.");
    if (c.ended_at) return refuse("55000", "This challenge has ended.");
    const timer = c.question_timers[a.p_question_index] * 1000;
    const points = a.p_correct && a.p_choice && a.p_answer_ms <= timer ? Math.max(500, Math.min(1000, Math.round(1000 * (1 - a.p_answer_ms / timer / 2)))) : 0;
    if (!db.challenge_answers.some((row) => row.user_id === ME && row.question_index === a.p_question_index)) db.challenge_answers.push({ challenge_id: c.id, user_id: ME, question_index: a.p_question_index, choice: a.p_choice, answer_ms: a.p_answer_ms, correct: points > 0, points });
    return { data: { question_index: a.p_question_index, points }, error: null };
  }
  if (name === "create_challenge") { db.created = a; return { data: { id: "c-new", code: "ABCDEF" }, error: null }; }
  if (name === "finish_challenge") {
    player.finished_at = new Date().toISOString();
    if (db.challenge_players.every((row) => row.finished_at)) c.ended_at = new Date().toISOString();
    return { data: {}, error: null };
  }
  return refuse("42883", "unknown function");
}
function select(table) {
  if (db.down) return refuse("", "TypeError: Failed to fetch");
  if (table === "challenge_answers") return { data: db.challenge_answers.filter((row) => row.user_id === ME || db.challenges.find((c) => c.id === row.challenge_id)?.ended_at), error: null };
  return { data: db[table] || [], error: null };
}
function seed() {
  db.down = false;
  db.calls = [];
  db.challenges = [{ id: "c-1", code: "K7QX2M", host_id: ME, title: "Save test", question_ids: ["v01-q001", "v01-q002", "v01-q003", "v01-q004", "v01-q005"], question_timers: [60, 60, 60, 60, 60], question_types: [], choice_seed: 7, created_at: new Date().toISOString(), deadline: new Date(Date.now() + 864e5).toISOString(), ended_at: null }];
  db.challenge_players = [[ME, "Chi"], [MARA, "Mara"]].map(([user_id, display_name]) => ({ challenge_id: "c-1", user_id, display_name, badge: 1, joined_at: user_id, finished_at: null }));
  db.challenge_answers = [];
}
const FAKE = `window.supabase = { createClient() {
  const user = { id: "${ME}", email: "chi@example.test", user_metadata: { nickname: "Chi", full_name: "Chi" } };
  const session = { user, access_token: "x" };
  const table = (name) => {
    const q = {};
    for (const m of ["select", "eq", "is", "order", "limit", "range", "in", "insert", "update", "upsert", "delete"]) q[m] = () => q;
    q.single = q.maybeSingle = async () => ({ data: name === "profiles" ? { user_id: user.id, name: "Chi", email: user.email, avatar_preset: 1 } : null, error: null });
    q.then = (a, b) => window.__select(name).then(a, b);
    return q;
  };
  return { from: table, rpc: (n, a) => window.__rpc(n, a), auth: { getSession: async () => ({ data: { session }, error: null }), onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; }, signOut: async () => ({ error: null }) } };
} };`;

function measure() {
  const R = (e) => e.getBoundingClientRect(), gx = document.querySelector(".chx"), bad = [];
  document.querySelectorAll(".chx-tile").forEach((t) => { const s = t.querySelector(":scope > span"); if (R(s).height > R(t).height - 6 || R(s).right > R(t).right + 1 || s.scrollWidth > s.clientWidth + 1) bad.push("tile " + s.textContent.slice(0, 40)); });
  document.querySelectorAll(".chx-btn,.chx-code,.chx-title,.chx-chip-top").forEach((e) => { const r = R(e); if (r.width && (r.left < -1 || r.right > innerWidth + 1)) bad.push("off " + e.className + " " + e.textContent.trim().slice(0, 30)); });
  const card = document.querySelector(".chx-card");
  if (card && card.scrollHeight > card.clientHeight + 1) bad.push(`card +${card.scrollHeight - card.clientHeight}`);
  // What you type must be readable: the painted text color (text-fill, not color) against the field.
  const lum = (c) => { const v = c.match(/[\d.]+/g).slice(0, 3).map((x) => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return v[0] * .2126 + v[1] * .7152 + v[2] * .0722; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
  document.querySelectorAll(".chx input:not([type=checkbox])").forEach((e) => { const c = getComputedStyle(e), h = getComputedStyle(e, "::placeholder"); for (const [what, color] of [["typed", c.webkitTextFillColor], ["placeholder", h.webkitTextFillColor], ["caret", c.caretColor]]) if (ratio(color, c.backgroundColor) < 4.5) bad.push(`${what} text unreadable in ${e.id || e.name || e.placeholder}: ${color}`); });
  document.querySelectorAll(".chx .gx-figure").forEach((e) => { const [r, g, b] = getComputedStyle(e).color.match(/\d+/g).map(Number); if (r + g + b > 300) bad.push("figure drawn in a light colour"); });
  document.querySelectorAll(".rc-places li:not(.is-out),.rc-card,.rc-card > *,.rc-call,.rc-end h1,.rc-win,.rc-win b,.rc-pts,.rc-foot .chx-btn,.rc-ready > *").forEach((e) => { const r = R(e); if (r.width && r.height && (r.left < -1 || r.right > innerWidth + 1 || (r.top < -1 && !gx.scrollTop))) bad.push("race off screen: " + e.className + " " + e.textContent.trim().slice(0, 30)); });
  const end = document.querySelector('.rc[data-on="end"]');
  if (end) { const h = R(end.querySelector(".rc-end h1")), top = Math.min(...[...end.querySelectorAll(".rc-win img")].map((e) => R(e).top)); if (top < h.top) bad.push(`podium runs into the heading ${top} < ${h.top}`); if (R(end.querySelector(".rc-foot")).bottom > R(end).bottom + 1) bad.push("podium buttons cut off"); }
  const row = document.querySelector(".chx-card .gx-analogy");
  if (row && innerWidth > 900 && row.scrollWidth > row.clientWidth + 1) bad.push("analogy overflows");
  if (row && innerWidth > 900) { const tops = [...row.children].map((e) => Math.round(R(e).top + R(e).height / 2)); if (Math.max(...tops) - Math.min(...tops) > 12) bad.push("analogy wraps"); }
  if (gx && gx.scrollWidth > gx.clientWidth + 1) bad.push("sideways");
  if (gx?.matches(".is-play,.is-race:not(.is-podium)") && innerWidth > 720 && gx.scrollHeight > gx.clientHeight + 1) bad.push(`tall +${gx.scrollHeight - gx.clientHeight}`);
  const sample = gx?.querySelector("h1,h2,.chx-tile,.chx-title");
  if (sample && !/Fredoka/.test(getComputedStyle(sample).fontFamily)) bad.push("font " + getComputedStyle(sample).fontFamily);
  return bad;
}

(async () => {
  const port = 9700 + Math.floor(Math.random() * 200);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "csc-ch-"));
  cp.spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--mute-audio", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "--autoplay-policy=document-user-activation-required", "about:blank"], { stdio: "ignore" });
  // The spawned msedge.exe hands off to another process, so kill() leaves the browser running; stop it by profile folder.
  process.on("exit", () => { try { cp.execFileSync("powershell", ["-NoProfile", "-Command", `Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like '*${path.basename(profile)}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`], { stdio: "ignore" }); } catch { /* already gone */ } });
  let browser;
  for (let i = 0; i < 60 && !browser; i += 1) { try { browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); } catch { await new Promise((r) => setTimeout(r, 250)); } }
  const page = browser.contexts()[0].pages()[0], errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/404|ERR_FAILED|Failed to load/.test(m.text()) && errors.push(m.text()));
  await page.route("**/supabase-js@2*/**", (r) => r.fulfill({ contentType: "text/javascript", body: FAKE }));
  await page.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.CSC_SUPABASE_CONFIG={url:"https://fake.supabase.co",publishableKey:"fake"};' }));
  await page.exposeFunction("__rpc", async (n, a) => rpc(n, a));
  await page.exposeFunction("__select", async (t) => select(t));
  // Tap into the audio graph so silence is a failure, not an assumption.
  await page.addInitScript(() => {
    const C = window.AudioContext;
    window.__peak = () => 0;
    window.AudioContext = class extends C {
      constructor() {
        super();
        const an = this.createAnalyser(), make = this.createGain.bind(this), d = new Float32Array(2048);
        an.fftSize = 2048;
        window.__peak = () => { an.getFloatTimeDomainData(d); return Math.max(...d.map(Math.abs)); };
        let first = true;
        this.createGain = () => { const g = make(); if (first) { first = false; g.connect(an); } return g; };
      }
    };
  });
  // Keep a handle on the running race: its to(seconds) runs the clock on, so nothing here waits for 40 seconds of racing.
  await page.addInitScript(() => { let real; Object.defineProperty(window, "CSC_RACE", { get: () => real, set: (v) => { real = { ...v, start: (host, game) => { window.__game = game; return window.__race = v.start(host, game); } }; } }); });
  const run = (seconds) => page.evaluate((s) => window.__race.to(s), seconds);
  const watch = async () => { await button("WATCH THE RACE").click(); await page.locator('.rc[data-on="race"]').waitFor({ timeout: 12000 }); };
  const peak = async (ms = 700) => { let v = 0; for (let t = 0; t < ms; t += 50) { v = Math.max(v, await page.evaluate(() => window.__peak())); await page.waitForTimeout(50); } return v; };
  const button = (name) => page.getByRole("button", { name, exact: true });
  const shot = async (name, wait = 600) => {
    await page.waitForTimeout(wait);
    await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
    const bad = await page.evaluate(measure);
    check(name, !bad.length, bad.join(" | "));
  };
  const fixture = (state) => page.goto(`${BASE}?fixture=${state}`);

  for (const [tag, w, h] of SIZES) {
    if (only && only !== tag) continue;
    await page.setViewportSize({ width: w, height: h });
    await fixture("challenges");
    await page.locator(".chx-item").first().waitFor();
    await shot(`${tag}-friends`);
    await page.locator('[data-action="ch-new"]').click();
    await shot(`${tag}-new`);
    await page.getByLabel(/^Custom, 5 to/).fill("5");
    await button("CREATE CHALLENGE").click();
    await page.locator(".chx-code").waitFor();
    await shot(`${tag}-ready`);
    check(`${tag} create form is gone`, (await button("CREATE CHALLENGE").count()) === 0);
    await button("PLAY NOW").click();
    await button("START").waitFor();
    await shot(`${tag}-start`);
    await button("START").click();
    await page.locator(".chx-count").waitFor();
    await page.locator(".chx-tile").first().waitFor({ timeout: 6000 });
    check(`${tag} music plays`, (await peak()) > 0.01);
    await button("Turn sound off").click();
    await page.waitForTimeout(350);
    check(`${tag} mute is silent`, (await peak(300)) < 0.005);
    await button("Turn sound on").click();
    for (let q = 0; q < 5; q += 1) {
      await page.locator(".chx-tile:not(:disabled)").first().waitFor();
      if (q < 2) await shot(`${tag}-q${q + 1}`);
      // The fill the app sets each tick; the drawn width is a CSS transition that headless Edge can pause.
      const pen = () => page.locator(".chx-pen").evaluate((e) => Number(getComputedStyle(e).getPropertyValue("--left")));
      const a = await pen();
      await page.waitForTimeout(600);
      const b = await pen();
      const info = await page.evaluate(() => ({ left: getComputedStyle(document.querySelector(".chx-pen")).getPropertyValue("--left"), secs: document.querySelector("[data-chx-seconds]")?.textContent, keys: Object.keys(localStorage).filter((k) => k.startsWith("csc-ch-start")).length }));
      check(`${tag} pencil shrinks ${q + 1}`, b < a, `${a.toFixed(4)} -> ${b.toFixed(4)} ${JSON.stringify(info)}`);
      if (q === 1) await page.keyboard.press("b");
      else {
        const ms = await page.locator(".chx-tile").nth(q % 4).evaluate((e) => new Promise((done) => { const t = performance.now(); new MutationObserver((_, o) => { if (document.querySelector(".chx-tile.is-right")) { o.disconnect(); done(performance.now() - t); } }).observe(document.body, { subtree: true, childList: true, attributes: true }); e.click(); }));
        check(`${tag} tap shows ${q + 1}`, ms < 60, `${Math.round(ms)} ms`);
      }
      await page.locator(".chx-verdict").waitFor();
      if (q < 3) await shot(`${tag}-a${q + 1}`, 900);
      if (q === 2) await page.keyboard.press("Enter");
      else await page.locator('[data-action="ch-next"]').click();
    }
    await button("WATCH THE RACE").waitFor();
    check(`${tag} solo finish reveals`, true);
    await fixture("challenge-waiting");
    await page.locator(".chx-room").waitFor();
    await shot(`${tag}-waiting`);
    await fixture("challenge-join");
    await page.locator("#chx-code").waitFor();
    await shot(`${tag}-join`);
    await fixture("challenge-replay");
    await shot(`${tag}-results`);
    await watch();
    check(`${tag} race music`, (await peak()) > 0.01);
    await run(5);
    await button("Pause").click();
    const bar = () => page.locator(".rc-bar i").evaluate((e) => e.style.transform);
    const held = await bar();
    await page.waitForTimeout(700);
    check(`${tag} pause holds`, held === (await bar()));
    await button("Play").click();
    await page.waitForTimeout(700);
    check(`${tag} play goes on`, held !== (await bar()));
    await shot(`${tag}-race`, 100);
    for (let i = 0; i < 40 && !(await page.locator(".rc-talk.is-in").count()); i += 1) await run(1);
    await shot(`${tag}-moment`, 500);
    await button("Skip to the podium").click();
    await page.locator(".rc-win.is-first").waitFor({ timeout: 6000 });
    await shot(`${tag}-podium`, 3000);
    check(`${tag} three on the podium`, (await page.locator(".rc-win").count()) === 3);
    await page.locator(".rc-more .chx-qa").first().locator("summary").click();
    await shot(`${tag}-questions`, 200);
    check(`${tag} every question is listed with every pick`, (await page.locator(".rc-more .chx-qa").count()) === 10 && (await page.locator(".rc-more .chx-qa").first().locator("li").count()) === 4);
    await page.locator(".rc-foot .chx-btn", { hasText: "REPLAY" }).click();
    await page.locator('.rc[data-on="race"]').waitFor();
    check(`${tag} replay starts over`, (await page.locator(".rc-step").innerText()) === "On your marks");
    await button("Back to challenges").click();
    await page.locator(".chx-item").first().waitFor();
    await page.waitForTimeout(300);
    check(`${tag} leaving stops the music`, (await peak(300)) < 0.005);
  }

  if (!only || only === "saves") {
    await page.setViewportSize({ width: 1536, height: 736 });
    const enter = async () => { await page.goto(`${BASE}?view=join`); await page.locator("#chx-code").waitFor({ timeout: 15000 }); await button("Back to challenges").click(); await page.locator(".chx-item").waitFor(); };
    const fresh = async () => { seed(); await page.evaluate(() => { try { localStorage.clear(); } catch { /* first page is blank */ } }); await enter(); };
    const next = () => page.locator('[data-action="ch-next"]').click();
    const tile = () => page.locator(".chx-tile:not(:disabled)").first();
    const answer = async (n) => { for (let i = 0; i < n; i += 1) { await tile().click(); await page.locator('[data-action="ch-next"]').waitFor(); if (i < n - 1) await next(); } };
    const play = async () => { await button("PLAY").click(); await page.locator('[data-action="ch-start"]').click(); await tile().waitFor({ timeout: 8000 }); };
    const saved = () => db.challenge_answers.filter((row) => row.user_id === ME).map((row) => row.question_index).join();
    const finished = () => Boolean(db.challenge_players[0].finished_at);
    const dropOnLast = async () => { await fresh(); await play(); await answer(4); await next(); await tile().waitFor(); await page.waitForTimeout(200); db.down = true; await answer(1); };

    await page.goto(`${BASE}?fixture=challenges`);
    await fresh(); await play(); await answer(5); await next();
    await page.getByText("Your score").waitFor();
    check("normal run saves 5 and finishes", saved() === "0,1,2,3,4" && finished(), saved());

    // The bug: the connection drops on the last answer.
    await dropOnLast();
    await page.locator("[data-chx-save]:not([hidden])").waitFor();
    check("unsaved chip shows", true);
    await next();
    await page.getByRole("heading", { name: "Not saved yet" }).waitFor();
    await shot("d-unsaved");
    check("not finished while unsaved", !finished() && !db.calls.some((call) => call[0] === "finish_challenge"));
    db.down = false;
    await button("TRY AGAIN").click();
    await page.getByText("Your score").waitFor({ timeout: 9000 });
    check("the last answer is kept after a retry", saved() === "0,1,2,3,4" && finished(), saved());

    // The connection comes back while the player just waits on that screen.
    await dropOnLast(); await next();
    await page.getByRole("heading", { name: "Not saved yet" }).waitFor();
    db.down = false;
    await page.getByText("Your score").waitFor({ timeout: 25000 });
    check("it finishes by itself once saved", saved() === "0,1,2,3,4" && finished(), saved());

    // The page is closed before the connection returns.
    await dropOnLast();
    await page.waitForTimeout(300);
    check("4 saved, 1 waiting", saved() === "0,1,2,3", saved());
    db.down = false;
    await enter(); await page.waitForTimeout(500);
    check("saved after a refresh", saved() === "0,1,2,3,4", saved());
    await button("PLAY").click();
    await page.getByText("Your score").waitFor({ timeout: 9000 });
    check("and the question is not asked again", db.challenge_answers.length === 5 && finished());

    // Retries by itself, with nobody tapping anything.
    await fresh(); await play(); db.down = true; await answer(1); await page.waitForTimeout(400); db.down = false; await page.waitForTimeout(2200);
    check("retries by itself", saved() === "0", saved());

    // Ended while offline: said out loud, not retried forever, nothing invented.
    await fresh(); await play(); db.down = true; await answer(1);
    db.challenges[0].ended_at = new Date().toISOString(); db.down = false;
    await page.getByText(/wasn't counted/).waitFor({ timeout: 6000 });
    check("a refused answer is reported", db.challenge_answers.length === 0);
    const calls = db.calls.filter((call) => call[0] === "submit_challenge_answer").length;
    await page.waitForTimeout(2500);
    check("and not retried", db.calls.filter((call) => call[0] === "submit_challenge_answer").length === calls);

    // Leaving mid-question keeps the clock running; a frantic tapper answers once.
    await fresh(); await play(); await page.waitForTimeout(1300);
    await button("Leave the challenge for now").click();
    await button("PLAY").click();
    await page.locator('[data-action="ch-start"]').click();
    await page.locator("[data-chx-seconds]").waitFor({ timeout: 8000 });
    check("leaving does not reset the clock", Number(await page.locator("[data-chx-seconds]").innerText()) <= 58);
    await tile().evaluate((e) => { e.click(); e.click(); e.click(); });
    await page.waitForTimeout(400);
    check("a triple tap counts once", db.challenge_answers.length === 1 && db.calls.filter((call) => call[0] === "submit_challenge_answer").length === 1);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await fixture("challenge-replay");
    await watch();
    await page.waitForTimeout(600);
    const still = () => page.evaluate(() => document.querySelector(".rc canvas").toDataURL("image/webp", .3));
    const first = await still();
    await page.waitForTimeout(900);
    check("reduced motion: nothing animates", (await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length)) === 0 && first === (await still()));
    check("reduced motion: a big moment is shown as a still", (await page.locator(".rc-talk.is-in").count()) === 1);
    await button("Skip to the podium").click();
    await page.locator(".rc-win.is-first").waitFor({ timeout: 6000 });
    const podium = await still();
    await page.waitForTimeout(700);
    check("reduced motion: the podium stands still", podium === (await still()));
    await page.emulateMedia({ reducedMotion: null });

    // Unusual games: alone, a tie, nobody scoring, and a player who answered nothing.
    const results = async (name, players, plan) => {
      seed();
      db.challenge_players = db.challenge_players.slice(0, players);
      db.challenge_players.forEach((p, n) => plan[n].forEach((points, q) => points !== null && db.challenge_answers.push({ challenge_id: "c-1", user_id: p.user_id, question_index: q, choice: "A", answer_ms: 4000, correct: points > 0, points })));
      db.challenges[0].ended_at = new Date().toISOString();
      await page.goto(`${BASE}?fixture=challenges`);
      await page.evaluate(() => localStorage.clear());
      await page.goto(`${BASE}?view=join`);
      await button("Back to challenges").click();
      await button("WATCH").click();
      await watch();
      for (let i = 0; i < 60 && (await page.locator('.rc[data-on="race"]').count()); i += 1) await run(1);
      await page.locator(".rc-win.is-first").waitFor({ timeout: 6000 });
      await shot(`case-${name}`, 3000);
      return page.locator(".rc-end h1").innerText();
    };
    check("alone: You made it!", (await results("alone", 1, [[900, 0, 800, 700, 900]])) === "You made it!");
    check("a tie says so", (await results("tie", 2, [[900, 0, 800, 700, 900], [900, 0, 800, 700, 900]])) === "It's a tie!");
    check("nobody scored says so", (await results("zero", 2, [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]])) === "Nobody scored!");
    await page.route("**/assets/race/*-run.webp", (r) => r.abort());
    await fixture("challenge-replay");
    await button("WATCH THE RACE").click();
    await page.locator(".rc-win.is-first").waitFor({ timeout: 10000 });
    check("no pictures: the results still open at the podium", (await page.locator(".rc-end h1").innerText()) === "You win!");
    await page.unroute("**/assets/race/*-run.webp");
    check("a player with no answers still races", (await results("absent", 2, [[0, 800, 0, 700, 900], [null, null, null, null, null]])) === "You win!");
  }
  // A full room: 20 players, long names, one who never finished.
  if (!only || only === "room") for (const [tag, w, h] of AUDIT ? SIZES : [["d", 1536, 736], ["m", 390, 844]]) {
    await page.emulateMedia({ reducedMotion: null });
    await page.setViewportSize({ width: w, height: h });
    seed();
    for (let i = 2; i < 20; i += 1) db.challenge_players.push({ challenge_id: "c-1", user_id: `p${i}`, display_name: i === 5 ? "Maximiliana Bartolome" : `Player ${i}`, badge: 1, joined_at: `3${String(i).padStart(2, "0")}`, finished_at: new Date().toISOString() });
    db.challenge_players.forEach((p, n) => [0, 1, 2, 3, 4].forEach((q) => { if (n === 7 && q > 2) return; const good = (n * 7 + q * 5) % 4 !== 0, ms = 2000 + ((n * 31 + q * 17) % 40) * 1000; db.challenge_answers.push({ challenge_id: "c-1", user_id: p.user_id, question_index: q, choice: "A", answer_ms: ms, correct: good, points: good ? Math.max(500, Math.round(1000 * (1 - ms / 120000))) : 0 }); }));
    db.challenge_players.forEach((p, n) => { p.finished_at = n === 7 ? null : new Date().toISOString(); });
    db.challenges[0].ended_at = new Date().toISOString();
    await page.goto(`${BASE}?fixture=challenges`);
    await page.evaluate(() => localStorage.clear());
    await page.goto(`${BASE}?view=join`);
    await page.locator("#chx-code").waitFor({ timeout: 15000 });
    await button("Back to challenges").click();
    await shot(`${tag}-room-list`);
    await button("WATCH").click();
    await watch();
    await run(9);
    await shot(`${tag}-room-race`, 700);
    check(`${tag} the race always shows you, with your real place`, await page.evaluate(() => { const me = document.querySelector(".rc-places .is-me"), on = document.querySelectorAll(".rc-places li:not(.is-out)").length; return !me.classList.contains("is-out") && Number(me.querySelector("b").textContent) > 0 && on === (innerWidth > 640 ? 6 : 5); }));
    await button("Skip to the podium").click();
    await page.locator(".rc-win.is-first").waitFor({ timeout: 6000 });
    await shot(`${tag}-room-podium`, 3000);
    check(`${tag} 17 others listed, one unfinished`, (await page.locator(".chx-rest span").count()) === 17 && (await page.locator(".rc").getByText(/didn't finish/).count()) + (await page.locator(".chx-rest").getByText(/didn't finish/).count()) >= 1);
  }

  // The longest questions, choices and explanations of every type, plus figure items.
  if (!only || only === "fit") {
    await page.goto(`${BASE}?fixture=challenges`);
    const all = await page.evaluate(() => { const out = []; const walk = (o) => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === "object") { if (o.cscSkill && o.prompt) out.push(o); else Object.values(o).forEach(walk); } }; walk(window.CSC_EXAM_VERSIONS); walk(window.CSC_GAME_QUESTIONS); return out; });
    const skills = ["Word meaning", "Sentence completion", "Error recognition", "Sentence structure", "Word analogy", "Symbolic logic / abstract reasoning", "Number sequence", "Basic operations", "Philippine Constitution", "RA 6713 / Code of Conduct", "Environment management and protection", "Peace and human rights"];
    const ids = new Set(), top = (list, size, n = 1) => list.slice().sort((x, y) => size(y) - size(x)).slice(0, n).forEach((q) => ids.add(q.id));
    const choices = (q) => Math.max(...q.choices.map((c) => String(c.text).length));
    for (const skill of skills) {
      const list = all.filter((q) => q.cscSkill === skill && (!q.stimulus || q.stimulus.kind === "figures"));
      top(list, (q) => q.prompt.length); top(list, choices); top(list, (q) => q.prompt.length + choices(q)); top(list, (q) => String(q.explanation || "").length);
      top(list.filter((q) => q.stimulus?.kind === "figures"), (q) => q.stimulus.cells?.length || 0, 2); top(list.filter((q) => /Row 1:|\[/.test(q.prompt)), (q) => q.prompt.length);
      const game = list.filter((q) => q.game); top(game, (q) => q.prompt.length + choices(q)); top(game, choices); top(game, (q) => String(q.explanation).length);
    }
    console.log(`fit sweep: ${ids.size} questions`);
    for (const [tag, w, h] of SIZES.filter(([size]) => !process.argv[3] || size === process.argv[3])) {
      await page.setViewportSize({ width: w, height: h });
      seed(); db.challenges[0].question_ids = [...ids]; db.challenges[0].question_timers = [...ids].map(() => 180);
      await page.goto(`${BASE}?fixture=challenges`); await page.evaluate(() => localStorage.clear());
      await page.goto(`${BASE}?view=join`); await page.locator("#chx-code").waitFor({ timeout: 15000 }); await button("Back to challenges").click(); await button("PLAY").click(); await button("START").click();
      const list = [...ids];
      for (let i = 0; i < list.length; i += 1) {
        const tile = page.locator(".chx-tile:not(:disabled)").first();
        await tile.waitFor({ timeout: 8000 }); await page.waitForTimeout(640);
        let bad = await page.evaluate(measure); check(`${tag} fit ${list[i]}`, !bad.length, bad.join(" | ")); if (bad.length || AUDIT) await page.screenshot({ path: path.join(SHOTS, `fit-${tag}-${list[i]}.png`) });
        await tile.click(); await page.locator(".chx-verdict").waitFor(); await page.waitForTimeout(560);
        bad = await page.evaluate(measure); check(`${tag} fit answer ${list[i]}`, !bad.length, bad.join(" | ")); if (bad.length || AUDIT) await page.screenshot({ path: path.join(SHOTS, `fit-${tag}-${list[i]}-a.png`) });
        if (i < list.length - 1) await page.locator('[data-action="ch-next"]').click();
      }
    }
  }
  if (!only || only === "draw") {
    // A new challenge skips every question the host was dealt in earlier challenges, and still fills up once all are seen.
    const vm = require("vm"), ctx = { window: {} }, bankDir = path.join(APP, "question-bank");
    vm.createContext(ctx);
    for (const f of ["manifest.js", ...fs.readdirSync(bankDir).filter((f) => /^version-\d+\.js$/.test(f)).sort()]) vm.runInContext(fs.readFileSync(path.join(bankDir, f), "utf8"), ctx);
    const eligible = ctx.window.CSC_EXAM_VERSIONS.flatMap((v) => v.questions).filter((q) => ["Word meaning", "Word analogy", "Number sequence"].includes(q.cscSkill) && (!q.stimulus || q.stimulus.kind === "figures") && q.choices.length >= 4).map((q) => q.id);
    const create = async (seenIds) => {
      seed(); db.created = null; db.challenges[0].question_ids = seenIds;
      await page.goto(`${BASE}?view=join`); await page.locator("#chx-code").waitFor({ timeout: 15000 }); await button("Back to challenges").click(); await page.locator(".chx-item").waitFor();
      await page.locator('[data-action="ch-new"]').first().click(); await button("CREATE CHALLENGE").click();
      for (let i = 0; i < 40 && !db.created; i += 1) await page.waitForTimeout(100);
      return db.created?.p_question_ids || [];
    };
    await page.setViewportSize({ width: 1536, height: 736 });
    const kept = eligible.slice(-10), drawn = await create(eligible.slice(0, -10));
    check("draw skips questions from earlier challenges", drawn.length === 10 && drawn.every((id) => kept.includes(id)), drawn.join());
    const again = await create(eligible);
    check("draw still fills when every question was seen", again.length === 10 && new Set(again).size === 10, again.join());
  }
  check("no page errors", !errors.length, [...new Set(errors)].slice(0, 4).join(" | "));
  check("no missing files", !missing.size, [...missing].join(" "));
  console.log(`passed ${passed.length}, failed ${failed.length}`);
  process.exit(failed.length ? 1 : 0);
})().catch((error) => { console.error("STOPPED", error.message.slice(0, 700)); console.log(`passed ${passed.length}, failed ${failed.length}`); process.exit(1); });

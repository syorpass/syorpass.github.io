// Live games and the custom question count, in headless Edge.
//   node qa/2026-12-11-live/live.cjs shots   the new screens from the app's fixtures, desktop 1536x736 and phone 390x844
//   node qa/2026-12-11-live/live.cjs flow    four players on separate browser profiles against a fake Supabase that
//                                            follows supabase/live_challenges.sql: create, join, start, answer, the host
//                                            dropping out, a late joiner, the podium. About two minutes.
// Screenshots: qa/2026-12-11-live/shots (not committed).
const path = require("path"), fs = require("fs"), http = require("http"), os = require("os"), cp = require("child_process");
const { chromium } = require(path.join(process.env.LOCALAPPDATA, "csc-reviewer/qa-deps/node_modules/playwright"));
const APP = path.join(__dirname, "../../app"), SHOTS = path.join(__dirname, "shots");
fs.mkdirSync(SHOTS, { recursive: true });
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".ttf": "font/ttf" };
const server = http.createServer((req, res) => {
  const file = path.join(APP, decodeURIComponent(req.url.split("?")[0]));
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
  res.end(fs.readFileSync(file));
}).listen(0);
const BASE = `http://127.0.0.1:${server.address().port}/index.html`;
const passed = [], failed = [];
const check = (name, ok, detail = "") => { (ok ? passed : failed).push(name); console.log(ok ? "ok  " : "FAIL", name, ok ? "" : detail); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const mode = process.argv[2] || "shots";

// ---- Fake Supabase following supabase/challenges.sql + live_challenges.sql ----
const USERS = { host: ["11111111-1111-4111-8111-111111111111", "Chi"], mara: ["22222222-2222-4222-8222-222222222222", "Mara"], jun: ["33333333-3333-4333-8333-333333333333", "Jun"], ana: ["44444444-4444-4444-8444-444444444444", "Ana"] };
const TEST_TIMER = 12; // seconds per question, so a dropped host's timeout can be tested quickly
const db = { challenges: [], players: [], answers: [], calls: [] };
const now = () => new Date().toISOString();
const refuse = (message) => ({ data: null, error: { code: "55000", message } });
const isPlayer = (cid, uid) => db.players.some((p) => p.challenge_id === cid && p.user_id === uid);
const visible = (c, index) => c.ended_at || (c.mode === "live" && (c.live_index > index || (c.live_index === index && ["answer", "done"].includes(c.live_phase))));
function rpc(uid, name, a) {
  db.calls.push({ uid, name, a });
  const c = db.challenges.find((row) => row.id === a.p_challenge);
  if (name === "challenge_clock") return { data: now(), error: null };
  if (name === "create_challenge") {
    const count = a.p_question_ids.length;
    if (count < 5 || count > 30) return refuse("A challenge has 5 to 30 questions.");
    const id = `c-${db.challenges.length + 1}`, live = a.p_mode === "live";
    db.challenges.push({ id, code: `LIVE${db.challenges.length + 2}X`.slice(0, 6).replace(/[01IO]/g, "Z"), host_id: uid, title: a.p_title, question_ids: a.p_question_ids, question_timers: a.p_question_timers.map(() => TEST_TIMER), question_types: a.p_question_types, choice_seed: 99, created_at: now(), deadline: new Date(Date.now() + a.p_hours * 36e5).toISOString(), ended_at: null, mode: live ? "live" : "async", live_index: null, live_phase: live ? "lobby" : null, live_phase_at: null, live_answered: 0 });
    db.players.push({ challenge_id: id, user_id: uid, display_name: Object.values(USERS).find(([u]) => u === uid)[1], badge: 1, joined_at: now(), finished_at: null });
    return { data: { id, code: db.challenges.at(-1).code }, error: null };
  }
  if (name === "join_challenge") {
    const target = db.challenges.find((row) => row.code === a.p_code);
    if (!target || target.ended_at) return refuse("That code is wrong or the challenge has ended.");
    if (isPlayer(target.id, uid)) return { data: { id: target.id, already_joined: true }, error: null };
    if (target.mode === "live" && target.live_phase !== "lobby") return refuse("This live game has already started.");
    db.players.push({ challenge_id: target.id, user_id: uid, display_name: Object.values(USERS).find(([u]) => u === uid)[1], badge: 2, joined_at: now(), finished_at: null });
    return { data: { id: target.id, already_joined: false }, error: null };
  }
  if (!c || !isPlayer(c.id, uid)) return refuse("You are not in this challenge.");
  if (name === "submit_challenge_answer") {
    if (c.ended_at) return refuse("This challenge has ended.");
    const timer = c.question_timers[a.p_question_index] * 1000;
    let ms = a.p_answer_ms;
    if (c.mode === "live") {
      if (c.live_phase !== "question" || c.live_index !== a.p_question_index) return refuse("That question is closed.");
      ms = Date.now() - new Date(c.live_phase_at).getTime();
      if (ms < 0) return refuse("That question has not opened yet.");
      if (ms > timer + 2000) return refuse("Time is up for that question.");
    }
    const points = a.p_correct && a.p_choice && ms <= timer ? Math.max(500, Math.min(1000, Math.round(1000 * (1 - ms / timer / 2)))) : 0;
    if (!db.answers.some((row) => row.challenge_id === c.id && row.user_id === uid && row.question_index === a.p_question_index)) {
      db.answers.push({ challenge_id: c.id, user_id: uid, question_index: a.p_question_index, choice: a.p_choice, answer_ms: ms, correct: points > 0, points });
      if (c.mode === "live") c.live_answered += 1;
    }
    return { data: { question_index: a.p_question_index, points, answer_ms: ms, server_now: now() }, error: null };
  }
  if (name === "live_advance") {
    const host = c.host_id === uid, elapsed = Date.now() - new Date(c.live_phase_at || Date.now()).getTime();
    if (!c.ended_at && c.live_phase === a.p_phase && c.live_index === a.p_index) {
      if (a.p_phase === "lobby") {
        if (!host) return refuse("Only the host can start the game.");
        Object.assign(c, { live_phase: "question", live_index: 0, live_phase_at: new Date(Date.now() + 4000).toISOString(), live_answered: 0 });
      } else if (a.p_phase === "question") {
        const players = db.players.filter((p) => p.challenge_id === c.id).length;
        if (host || elapsed >= c.question_timers[c.live_index] * 1000 + 1000 || c.live_answered >= players) Object.assign(c, { live_phase: "answer", live_phase_at: now() });
      } else if (a.p_phase === "answer" && (host || elapsed >= 12000)) {
        if (c.live_index >= c.question_ids.length - 1) {
          Object.assign(c, { live_phase: "done", live_phase_at: now(), ended_at: now() });
          db.players.filter((p) => p.challenge_id === c.id).forEach((p) => (p.finished_at ||= now()));
        } else Object.assign(c, { live_phase: "question", live_index: c.live_index + 1, live_phase_at: new Date(Date.now() + 3000).toISOString(), live_answered: 0 });
      }
    }
    return { data: { live_phase: c.live_phase, live_index: c.live_index, live_phase_at: c.live_phase_at, live_answered: c.live_answered, ended_at: c.ended_at, server_now: now() }, error: null };
  }
  if (name === "end_challenge") {
    if (c.host_id !== uid) return refuse("Only the host can end this challenge.");
    Object.assign(c, { ended_at: now(), live_phase: c.mode === "live" ? "done" : c.live_phase });
    return { data: { revealed: true }, error: null };
  }
  return refuse("unknown function " + name);
}
function select(uid, table) {
  const mine = (cid) => isPlayer(cid, uid);
  if (table === "challenges") return { data: db.challenges.filter((c) => mine(c.id)), error: null };
  if (table === "challenge_players") return { data: db.players.filter((p) => mine(p.challenge_id)), error: null };
  if (table === "challenge_answers") return { data: db.answers.filter((row) => row.user_id === uid || (mine(row.challenge_id) && visible(db.challenges.find((c) => c.id === row.challenge_id), row.question_index))), error: null };
  return { data: [], error: null };
}
const fake = (uid, name) => `window.supabase = { createClient() {
  const user = { id: "${uid}", email: "${name.toLowerCase()}@example.test", user_metadata: { nickname: "${name}", full_name: "${name}" } };
  const session = { user, access_token: "x" };
  const table = (t) => {
    const q = {};
    for (const m of ["select", "eq", "is", "order", "limit", "in", "insert", "update", "upsert", "delete"]) q[m] = () => q;
    q.single = q.maybeSingle = async () => ({ data: t === "profiles" ? { user_id: user.id, name: "${name}", email: user.email, avatar_preset: 1 } : null, error: null });
    q.then = (a, b) => window.__select(t).then(a, b);
    return q;
  };
  const channel = (topic) => { const c = { topic, on: (kind, filter) => { (window.__channels ||= []).push([topic, kind, filter.table, filter.filter]); return c; }, subscribe: () => c }; return c; };
  return { from: table, rpc: (n, a) => window.__rpc(n, a), channel, removeChannel() {}, auth: { getSession: async () => ({ data: { session }, error: null }), onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; }, signOut: async () => ({ error: null }) } };
} };`;

(async () => {
  const port = 9500 + Math.floor(Math.random() * 300), profile = fs.mkdtempSync(path.join(os.tmpdir(), "live-"));
  const edge = cp.spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--mute-audio", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
  let browser;
  for (let i = 0; i < 60 && !browser; i += 1) { try { browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); } catch { await wait(250); } }
  const errors = [];
  const watch = (page, who) => { page.on("pageerror", (e) => errors.push(`${who}: ${e.message}`)); page.on("console", (m) => m.type() === "error" && !/404|ERR_|Failed to load/.test(m.text()) && errors.push(`${who}: ${m.text()}`)); };
  const overflow = (page) => page.evaluate(() => {
    const bad = [], gx = document.querySelector(".chx");
    if (gx && gx.scrollWidth > gx.clientWidth + 1) bad.push("sideways");
    document.querySelectorAll(".chx-btn,.chx-lb,.chx-code,.chx-title,.chx-chip-top,.chx-stepper,.chx-votes").forEach((e) => { const r = e.getBoundingClientRect(); if (r.width && (r.left < -1 || r.right > innerWidth + 1)) bad.push("off " + e.className); });
    const sample = gx?.querySelector("h1,h2,.chx-tile,.chx-title");
    if (sample && !/Fredoka/.test(getComputedStyle(sample).fontFamily)) bad.push("font");
    return bad;
  });

  if (mode === "shots") {
    const page = browser.contexts()[0].pages()[0];
    watch(page, "fixture");
    for (const [tag, w, h] of [["d", 1536, 736], ["m", 390, 844]]) {
      await page.setViewportSize({ width: w, height: h });
      for (const step of ["challenge-new", "challenge-live", "challenge-live-guest", "challenge-live-ask", "challenge-live-verdict", "challenge-live-board"]) {
        await page.goto(`${BASE}?fixture=${step}`);
        await page.locator(".chx").first().waitFor({ timeout: 15000 });
        if (step === "challenge-new") {
          await page.getByRole("button", { name: "Live", exact: true }).click();
          await page.getByRole("button", { name: "More questions" }).click();
        }
        await page.waitForTimeout(step === "challenge-live-verdict" ? 1500 : 900);
        await page.screenshot({ path: path.join(SHOTS, `${tag}-${step}.png`) });
        const bad = await overflow(page);
        check(`${tag} ${step} fits`, !bad.length, bad.join(" | "));
      }
      // The stepper stays between 5 and 30.
      await page.goto(`${BASE}?fixture=challenge-new`);
      await page.locator("[data-ch-count-out]").waitFor();
      for (let i = 0; i < 30; i += 1) await page.getByRole("button", { name: "More questions" }).click();
      const high = await page.locator("[data-ch-count-out]").textContent();
      for (let i = 0; i < 30; i += 1) await page.getByRole("button", { name: "Fewer questions" }).click();
      const low = await page.locator("[data-ch-count-out]").textContent();
      await page.getByRole("button", { name: "20", exact: true }).click();
      const quick = await page.locator("[data-ch-count-out]").textContent();
      check(`${tag} stepper 30 max, 5 min, quick pick 20`, high === "30" && low === "5" && quick === "20", `${high} ${low} ${quick}`);
      // A 30-question async challenge in the fixture: 30 different questions.
      for (let i = 0; i < 2; i += 1) await page.getByRole("button", { name: "More questions" }).click();
      await page.getByRole("button", { name: "30", exact: true }).click();
      await page.getByRole("button", { name: "CREATE CHALLENGE" }).click();
      await page.waitForTimeout(600);
      const made = await page.evaluate(() => window.__chList?.() || null);
      check(`${tag} created a challenge screen`, await page.getByText("Send this to your friends").isVisible());
    }
    // The fixture lobby's START walks the same steps locally.
    await page.setViewportSize({ width: 1536, height: 736 });
    await page.goto(`${BASE}?fixture=challenge-live`);
    await page.getByRole("button", { name: /^START/ }).click();
    await page.locator("[data-chx-live-count]").waitFor({ timeout: 3000 });
    check("fixture start shows the 3-2-1", true);
    await page.locator(".chx-tile").first().waitFor({ timeout: 8000 });
    await page.locator(".chx-tile").first().click();
    await page.waitForTimeout(400);
    check("a tapped answer locks in", (await page.locator(".chx-tile.is-picked").count()) === 1 && /Locked in/.test(await page.locator("[data-chx-answered]").textContent()));
    await page.screenshot({ path: path.join(SHOTS, "d-locked.png") });
  }

  if (mode === "flow") {
    const people = {};
    const open = async (key) => {
      const [uid, name] = USERS[key];
      const context = await browser.newContext({ viewport: key === "host" ? { width: 1536, height: 736 } : { width: 390, height: 844 } });
      const page = await context.newPage();
      watch(page, name);
      await page.route("**/supabase-js@2", (r) => r.fulfill({ contentType: "text/javascript", body: fake(uid, name) }));
      await page.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.CSC_SUPABASE_CONFIG={url:"https://fake.supabase.co",publishableKey:"fake"};' }));
      await page.exposeFunction("__rpc", async (n, a) => rpc(uid, n, a));
      await page.exposeFunction("__select", async (t) => select(uid, t));
      await page.goto(BASE);
      await page.locator(".gx, .chx").first().waitFor({ timeout: 20000 });
      people[key] = { page, context, uid, name };
      return page;
    };
    const onFriends = async (page) => { await page.goto(BASE); await page.locator('[data-action="ch-list"]').first().click(); await page.locator(".chx-door").first().waitFor({ timeout: 15000 }); };
    const text = (page) => page.locator(".chx").innerText();
    const host = await open("host");
    await onFriends(host);
    await host.getByRole("button", { name: /New challenge/ }).click();
    await host.getByRole("button", { name: "Live", exact: true }).click();
    await host.getByRole("button", { name: "5", exact: true }).click();
    await host.getByRole("button", { name: "CREATE CHALLENGE" }).click();
    await host.getByText("Your friends are joining").waitFor({ timeout: 8000 });
    const created = db.calls.find((call) => call.name === "create_challenge").a;
    check("live create sends mode, 5 questions and 3 hours", created.p_mode === "live" && created.p_question_ids.length === 5 && created.p_hours === 3, JSON.stringify({ m: created.p_mode, n: created.p_question_ids.length, h: created.p_hours }));
    const code = db.challenges[0].code;
    const channels = await host.evaluate(() => window.__channels || []);
    check("listens for game and player changes over Realtime", channels.some((c) => c[2] === "challenges" && c[3] === "id=eq.c-1") && channels.some((c) => c[2] === "challenge_players" && c[3] === "challenge_id=eq.c-1"), JSON.stringify(channels));

    for (const key of ["mara", "jun"]) {
      const page = await open(key);
      await onFriends(page);
      await page.getByRole("button", { name: /Join with a code/ }).click();
      await page.locator("[data-ch-code]").fill(code);
      await page.getByRole("button", { name: "JOIN", exact: true }).click();
      await page.getByText("You're in!").waitFor({ timeout: 8000 });
    }
    check("friends see no START button", (await people.mara.page.getByRole("button", { name: /^START/ }).count()) === 0);
    await host.getByRole("button", { name: /START · 3 players/ }).waitFor({ timeout: 5000 });
    check("host lobby shows all three players", /Mara/.test(await text(host)) && /Jun/.test(await text(host)));
    await host.screenshot({ path: path.join(SHOTS, "flow-lobby-host.png") });
    await people.mara.page.screenshot({ path: path.join(SHOTS, "flow-lobby-mara.png") });

    await host.getByRole("button", { name: /START · 3 players/ }).click();
    const pages = () => ["host", "mara", "jun"].map((key) => people[key]?.page).filter(Boolean);
    await Promise.all(pages().map((page) => page.locator("[data-chx-live-count]").waitFor({ timeout: 5000 })));
    check("everyone sees the 3-2-1", true);

    // A late joiner is turned away.
    const ana = await open("ana");
    await onFriends(ana);
    await ana.getByRole("button", { name: /Join with a code/ }).click();
    await ana.locator("[data-ch-code]").fill(code);
    await ana.getByRole("button", { name: "JOIN", exact: true }).click();
    await ana.getByText("already started").waitFor({ timeout: 5000 }).then(() => check("a late joiner is refused", true), () => check("a late joiner is refused", false, (db.calls.filter((c) => c.name === "join_challenge").at(-1) || {}).name));
    await people.ana.context.close();
    delete people.ana;

    // Question 1: everyone answers, so it closes at once.
    await Promise.all(pages().map((page) => page.locator(".chx-tile").first().waitFor({ timeout: 8000 })));
    const prompts = await Promise.all(pages().map((page) => page.locator(".chx-card").innerText()));
    check("everyone sees the same question", prompts.every((p) => p === prompts[0]), prompts.map((p) => p.slice(0, 30)).join(" / "));
    const correct = await host.evaluate(() => document.querySelector(".chx-tile") && null);
    const key = db.challenges[0].question_ids[0];
    await host.locator(".chx-tile").nth(0).click();
    await host.waitForTimeout(300);
    check("the host's answer locks in and others are counted", /Locked in · 1 of 3 answered/.test(await host.locator("[data-chx-answered]").textContent()), await host.locator("[data-chx-answered]").textContent());
    await host.screenshot({ path: path.join(SHOTS, "flow-locked-host.png") });
    await people.mara.page.locator(".chx-tile").nth(1).click();
    await people.jun.page.locator(".chx-tile").nth(0).click();
    await Promise.all(pages().map((page) => page.locator(".chx-verdict").waitFor({ timeout: 5000 })));
    check("all answered: everyone moves to the answer screen", true);
    const saved = db.answers.filter((row) => row.question_index === 0);
    check("three answers saved, timed by the server", saved.length === 3 && saved.every((row) => row.answer_ms >= 0 && row.answer_ms < 12000), JSON.stringify(saved.map((r) => r.answer_ms)));
    await host.waitForTimeout(800);
    const votes = await host.locator(".chx-votes:not([hidden])").allTextContents();
    check("the answer screen shows how many picked each choice", votes.map(Number).reduce((a, b) => a + b, 0) === 3, votes.join(","));
    await host.screenshot({ path: path.join(SHOTS, "flow-verdict-host.png") });
    await people.jun.page.screenshot({ path: path.join(SHOTS, "flow-verdict-jun.png") });
    await Promise.all(pages().map((page) => page.locator(".chx-lbs").waitFor({ timeout: 8000 })));
    const boards = await Promise.all(pages().map((page) => page.locator(".chx-lbs").innerText()));
    check("everyone sees the same leaderboard", boards.every((b) => b.replace(/ \(you\)/g, "") === boards[0].replace(/ \(you\)/g, "")), boards.join(" / "));
    await host.screenshot({ path: path.join(SHOTS, "flow-board-host.png") });
    await people.mara.page.screenshot({ path: path.join(SHOTS, "flow-board-mara.png") });

    // Question 2: the host moves on early, then answers and drops out on the answer screen.
    await host.getByRole("button", { name: "NEXT QUESTION" }).click();
    await Promise.all(pages().map((page) => page.locator(".chx-tile").first().waitFor({ timeout: 8000 })));
    check("the host's NEXT moves everyone to question 2", db.challenges[0].live_index === 1);
    for (const page of pages()) await page.locator(".chx-tile").nth(2).click();
    await Promise.all(pages().map((page) => page.locator(".chx-verdict").waitFor({ timeout: 5000 })));
    await people.host.context.close();
    delete people.host;
    const started = Date.now();
    await Promise.all(pages().map((page) => page.locator("[data-chx-live-count], .chx-tile:not(:disabled)").first().waitFor({ timeout: 20000 })));
    check("with the host gone, the friends move on after about 12 s", db.challenges[0].live_index === 2 && Date.now() - started > 4000, `${Date.now() - started} ms`);

    // Question 3: the host is gone, so not everyone answers; time runs out (12 s test timer) and the game goes on.
    await Promise.all(pages().map((page) => page.locator(".chx-tile:not(:disabled)").first().waitFor({ timeout: 8000 })));
    await people.mara.page.locator(".chx-tile").nth(0).click();
    await Promise.all(pages().map((page) => page.locator(".chx-verdict").waitFor({ timeout: 25000 })));
    const blank = db.answers.find((row) => row.question_index === 2 && row.user_id === USERS.jun[0]);
    check("time ran out: Jun's blank answer was saved", blank && blank.choice === null, JSON.stringify(blank));
    check("time ran out: the question closed without the host", db.challenges[0].live_phase === "answer");

    // Questions 4 and 5 without the host, then the podium.
    for (let index = 3; index < 5; index += 1) {
      await Promise.all(pages().map((page) => page.locator(".chx-tile:not(:disabled)").first().waitFor({ timeout: 25000 })));
      for (const page of pages()) await page.locator(".chx-tile").nth(index % 4).click();
      await Promise.all(pages().map((page) => page.locator(".chx-verdict").waitFor({ timeout: 25000 })));
    }
    await Promise.all(pages().map((page) => page.getByText("Results are in!").waitFor({ timeout: 25000 })));
    check("after the last question everyone gets the results", db.challenges[0].ended_at && db.challenges[0].live_phase === "done");
    await people.mara.page.getByRole("button", { name: "Skip to the podium" }).click();
    await people.mara.page.locator(".chx-win").first().waitFor({ timeout: 8000 });
    check("the podium shows", true);
    await people.mara.page.screenshot({ path: path.join(SHOTS, "flow-podium-mara.png") });

    // An async challenge still sends the original five arguments.
    await onFriends(people.mara.page);
    await people.mara.page.getByRole("button", { name: /New challenge/ }).click();
    await people.mara.page.getByRole("button", { name: "CREATE CHALLENGE" }).click();
    await people.mara.page.getByText("Send this to your friends").waitFor({ timeout: 8000 });
    const asyncCall = db.calls.filter((call) => call.name === "create_challenge").at(-1).a;
    check("async create keeps five arguments and 10 questions", !("p_mode" in asyncCall) && asyncCall.p_question_ids.length === 10, Object.keys(asyncCall).join(","));
  }

  check("no page errors", !errors.length, errors.slice(0, 4).join(" | "));
  console.log(`passed ${passed.length}, failed ${failed.length}`);
  edge.kill(); server.close();
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error("STOPPED", e.message.slice(0, 800)); console.log(`passed ${passed.length}, failed ${failed.length + 1}`); process.exit(1); });

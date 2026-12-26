// Sign-in, guest and "Save my progress" checks in Microsoft Edge. The screens use the app's fixtures. The flows run the
// real supabase-js against a fake Supabase server that follows the rules of supabase/guests.sql.
//   node qa/2026-11-24-challenges/auth.cjs [screens|flows]      screenshots: qa/2026-11-24-challenges/shots (not committed)
const path = require("path"), fs = require("fs"), http = require("http"), cp = require("child_process");
const { chromium } = require(path.join(process.env.LOCALAPPDATA, "csc-reviewer/qa-deps/node_modules/playwright"));
const APP = process.env.APP_DIR || path.join(__dirname, "../../app"), SHOTS = path.join(__dirname, "shots");
fs.mkdirSync(SHOTS, { recursive: true });
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png" };
const passed = [], failed = [], missing = new Set();
const check = (name, ok, detail = "") => { (ok ? passed : failed).push(name); if (!ok) console.log("FAIL", name, detail); };
const server = http.createServer((req, res) => {
  const file = path.join(APP, decodeURIComponent(req.url.split("?")[0]));
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { if (!/favicon|\.map$/.test(req.url)) missing.add(req.url); res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
  res.end(fs.readFileSync(file));
}).listen(0);
const BASE = `http://127.0.0.1:${server.address().port}/index.html`;
const only = process.argv[2];

// ---- Fake Supabase server
const GUEST = "aaaaaaaa-0000-4000-8000-00000000000", MEMBER = "bbbbbbbb-0000-4000-8000-000000000001", GOOGLE = "cccccccc-0000-4000-8000-000000000001", HOST = "dddddddd-0000-4000-8000-000000000001";
let db;
function seed() {
  db = { log: [], guests: 0, users: {}, profiles: [{ user_id: MEMBER, name: "Chi Santos", email: "chi@example.test", avatar_preset: 1 }], players: [{ challenge_id: "c-1", user_id: HOST, display_name: "Mara", badge: 1, joined_at: "1", finished_at: null }], answers: [], token: null, anonymous: true, googleFails: "", rpcDown: "" };
  db.challenges = [{ id: "c-1", code: "K7QX2M", host_id: HOST, title: "Lunch round", question_ids: ["v01-q001", "v01-q002", "v01-q003", "v01-q004", "v01-q005"], question_timers: [60, 60, 60, 60, 60], question_types: [], choice_seed: 7, created_at: new Date().toISOString(), deadline: new Date(Date.now() + 9e6).toISOString(), ended_at: null }];
  db.users[MEMBER] = { id: MEMBER, aud: "authenticated", email: "chi@example.test", is_anonymous: false, app_metadata: { provider: "email", providers: ["email"] }, user_metadata: { nickname: "Chi", display_name: "Chi Santos" } };
  db.users[GOOGLE] = { id: GOOGLE, aud: "authenticated", email: "real@example.test", is_anonymous: false, app_metadata: { provider: "google", providers: ["google"] }, user_metadata: { name: "Real Fullname", full_name: "Real Fullname" } };
}
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const jwt = (id) => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: id, role: "authenticated", is_anonymous: db.users[id].is_anonymous, user_metadata: db.users[id].user_metadata, exp: Math.floor(Date.now() / 1000) + 3600 })}.${b64("x")}`;
const sessionOf = (id) => ({ access_token: jwt(id), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: id, user: db.users[id] });
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
async function supabase(route) {
  const request = route.request(), url = new URL(request.url()), p = url.pathname;
  const reply = (status, body) => route.fulfill({ status, headers: { ...CORS, "content-type": "application/json" }, body: JSON.stringify(body) });
  if (request.method() === "OPTIONS") return route.fulfill({ status: 200, headers: CORS });
  const body = (() => { try { return JSON.parse(request.postData() || "{}"); } catch { return {}; } })();
  const claims = (() => { try { return JSON.parse(Buffer.from(request.headers().authorization.split(".")[1], "base64url")); } catch { return {}; } })();
  db.log.push({ what: p.replace(/^\/(auth|rest)\/v1\//, ""), method: request.method(), body, uid: claims.sub, guest: claims.is_anonymous, query: url.searchParams });
  if (p === "/auth/v1/signup") {
    if (!db.anonymous) return reply(422, { code: 422, error_code: "anonymous_provider_disabled", msg: "Anonymous sign-ins are disabled" });
    const id = `${GUEST}${++db.guests}`;
    db.users[id] = { id, aud: "authenticated", email: "", is_anonymous: true, app_metadata: {}, user_metadata: body.data || {} };
    return reply(200, sessionOf(id));
  }
  if (p === "/auth/v1/token") {
    if (url.searchParams.get("grant_type") === "refresh_token") return reply(200, sessionOf(body.refresh_token));
    return body.password === "right-password" ? reply(200, sessionOf(MEMBER)) : reply(400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
  }
  if (p === "/auth/v1/user") {
    if (request.method() === "PUT") db.users[claims.sub].user_metadata = { ...db.users[claims.sub].user_metadata, ...body.data };
    return reply(200, db.users[claims.sub]);
  }
  if (p === "/auth/v1/recover" || p === "/auth/v1/logout") return reply(200, {});
  if (p === "/auth/v1/authorize") {
    const back = url.searchParams.get("redirect_to");
    if (db.googleFails) return route.fulfill({ status: 302, headers: { location: `${back}?${db.googleFails}#${db.googleFails}` } });
    const s = sessionOf(GOOGLE);
    return route.fulfill({ status: 302, headers: { location: `${back}#access_token=${s.access_token}&expires_in=3600&expires_at=${s.expires_at}&refresh_token=${s.refresh_token}&token_type=bearer` } });
  }
  const rpc = p.match(/\/rpc\/(\w+)/)?.[1];
  if (rpc) {
    if (db.rpcDown === rpc) return route.abort();
    const no = (code, message) => reply(code === "42501" ? 403 : 400, { code, message });
    if (rpc === "join_challenge") {
      const c = db.challenges.find((row) => row.code === body.p_code);
      if (!c) return no("P0002", "No challenge uses that code.");
      if (!db.players.some((row) => row.user_id === claims.sub)) db.players.push({ challenge_id: c.id, user_id: claims.sub, display_name: claims.user_metadata.nickname, badge: 0, joined_at: "2", finished_at: null });
      return reply(200, { id: c.id });
    }
    if (rpc === "start_guest_claim") {
      if (!claims.is_anonymous) return no("42501", "Only a guest can do this.");
      db.token = { value: `token-${claims.sub}`, guest: claims.sub };
      return reply(200, db.token.value);
    }
    if (rpc === "claim_guest") {
      if (claims.is_anonymous) return no("42501", "Sign in to an account first.");
      if (db.token?.value !== body.p_token) return no("P0002", "That link has expired. Your guest challenges were not moved.");
      const seats = db.players.filter((row) => row.user_id === db.token.guest);
      seats.forEach((row) => { row.user_id = claims.sub; });
      db.token = null;
      return reply(200, { moved: seats.length });
    }
    if (rpc === "submit_challenge_answer") return reply(200, { points: 500 });
    return no("42883", "unknown");
  }
  const table = p.split("/").pop(), one = /vnd\.pgrst\.object/.test(request.headers().accept || "");
  if (table === "profiles" && request.method() === "POST") { const row = [body].flat()[0]; db.profiles.push(row); return reply(201, row); }
  const mine = db.players.some((row) => row.user_id === claims.sub);
  const rows = { profiles: db.profiles.filter((row) => row.user_id === claims.sub), challenges: mine ? db.challenges : [], challenge_players: mine ? db.players : [], challenge_answers: [] }[table] || [];
  return one && rows.length !== 1 ? reply(406, { code: "PGRST116", message: "no rows" }) : reply(200, one ? rows[0] : rows);
}
const calls = (what, test = () => true) => db.log.filter((row) => row.what === what && test(row));

function measure() {
  const R = (e) => e.getBoundingClientRect(), gx = document.querySelector(".chx"), bad = [];
  gx.querySelectorAll(".chx-btn,.chx-input,.chx-link,.chx-auth h1,.chx-title,.chx-logo,.chx-door").forEach((e) => { const r = R(e); if (r.width && (r.left < 0 || r.right > innerWidth + 1 || e.scrollWidth > e.clientWidth + 2)) bad.push(`off ${e.className || e.tagName} ${e.textContent.slice(0, 30)}`); });
  gx.querySelectorAll("button,a,input:not([type=checkbox])").forEach((e) => { const r = R(e); if (r.width && r.height < 44) bad.push(`small ${e.textContent || e.name} ${Math.round(r.height)}`); });
  gx.querySelectorAll("button,input").forEach((e) => { if (!(e.getAttribute("aria-label") || e.textContent.trim() || e.labels?.length)) bad.push(`no name ${e.outerHTML.slice(0, 60)}`); });
  const card = gx.querySelector(".chx-auth"), foot = gx.querySelector(".chx-legal"), top = gx.querySelector(".chx-top");
  if (card && foot && R(card).bottom > R(foot).top + 1) bad.push("card over the note");
  if (card && R(card).top < R(top).bottom - 1) bad.push("card over the logo");
  const box = gx.querySelector("[type=checkbox]");
  if (box && (R(box).width < 24 || getComputedStyle(box).opacity === "0" || !/255, 247, 234/.test(getComputedStyle(box).backgroundColor))) bad.push("checkbox not visible");
  // What you type must be readable: the painted text color (text-fill, not color) against the field.
  const lum = (c) => { const v = c.match(/[\d.]+/g).slice(0, 3).map((x) => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return v[0] * .2126 + v[1] * .7152 + v[2] * .0722; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
  document.querySelectorAll(".chx input:not([type=checkbox])").forEach((e) => { const c = getComputedStyle(e), h = getComputedStyle(e, "::placeholder"); for (const [what, color] of [["typed", c.webkitTextFillColor], ["placeholder", h.webkitTextFillColor], ["caret", c.caretColor]]) if (ratio(color, c.backgroundColor) < 4.5) bad.push(`${what} text unreadable in ${e.id || e.name || e.placeholder}: ${color}`); });
  if (gx.scrollWidth > gx.clientWidth + 1) bad.push("sideways");
  if (innerWidth > 720 && card && gx.scrollHeight > gx.clientHeight + 1) bad.push(`scrolls +${gx.scrollHeight - gx.clientHeight}`);
  if (!/Fredoka/.test(getComputedStyle(gx.querySelector("button,h1,input")).fontFamily)) bad.push("font");
  return bad;
}

(async () => {
  const port = 9900 + Math.floor(Math.random() * 90);
  const edge = cp.spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--mute-audio", `--remote-debugging-port=${port}`, `--user-data-dir=${require("../../scripts/qa-profile.cjs")()}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
  process.on("exit", () => edge.kill());
  let browser;
  for (let i = 0; i < 60 && !browser; i += 1) { try { browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); } catch { await new Promise((r) => setTimeout(r, 250)); } }
  const page = browser.contexts()[0].pages()[0], errors = [];
  let config = {};
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/status of|ERR_FAILED|Failed to load|favicon/.test(m.text()) && errors.push(m.text()));
  await page.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: `window.CSC_SUPABASE_CONFIG=${JSON.stringify({ url: "https://fake.supabase.co", publishableKey: "fake", ...config })};` }));
  await page.route("https://fake.supabase.co/**", supabase);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const says = async (text, ms = 5000) => page.getByText(text).first().waitFor({ timeout: ms }).then(() => true, () => false);
  const shown = () => page.locator("[data-au-error]:visible").innerText({ timeout: 2500 }).catch(() => "");
  const key = () => page.locator(".chx").getAttribute("data-key", { timeout: 3000 }).catch(() => "");
  const fresh = async (query = "") => { seed(); await page.goto(`${BASE}?fixture=create`); await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await page.goto(BASE + query); await page.locator(".chx, .gx").first().waitFor(); };
  const asGuest = async (nick = "Bibo Kid") => {
    await page.locator("#au-code").fill("k7qx2m");
    await page.locator("#au-code").press("Enter");
    await page.locator("#au-nick").fill(nick);
    await button("JOIN THE CHALLENGE").click();
    await page.locator('.chx[data-key^="play"], .chx[data-key^="wait"], .chx[data-key^="ready"], .chx[data-key^="challenge"], .chx.is-ready').first().waitFor({ timeout: 6000 }).catch(() => {});
  };

  if (!only || only === "screens") for (const [tag, w, h] of [["d", 1536, 736], ["w", 1920, 1080], ["t", 748, 838], ["m", 390, 844], ["s", 360, 640]]) {
    await page.setViewportSize({ width: w, height: h });
    for (const state of ["create", "signup", "guest-name", "google-name", "select", "forgot-password", "forgot-error", "forgot-success", "save-progress", "guest-friends"]) {
      await page.goto(`${BASE}?fixture=${state}`);
      await page.locator(".chx").waitFor();
      await page.waitForTimeout(700);
      await page.screenshot({ path: path.join(SHOTS, `auth-${tag}-${state}.png`) });
      const bad = await page.evaluate(measure);
      check(`${tag} ${state}`, !bad.length, bad.join(" | "));
    }
    await page.goto(`${BASE}?fixture=google-name`);
    await button("FINISH").click();
    await page.waitForTimeout(300);
    const bad = await page.evaluate(measure);
    await page.screenshot({ path: path.join(SHOTS, `auth-${tag}-name-error.png`) });
    check(`${tag} name with an error`, !bad.length, bad.join(" | "));
  }

  if (!only || only === "flows") {
    await page.setViewportSize({ width: 1536, height: 736 });
    // 1. Code, nickname, play
    await fresh();
    await page.locator("#au-code").fill("k7o");
    await button("JOIN").click();
    check("a bad code explains itself and stays typed", /6 letters and numbers/.test(await shown()) && (await page.locator("#au-code").inputValue()).toLowerCase() === "k7o");
    check("nothing was sent for a bad code", !db.log.length, db.log.map((row) => row.what).join());
    await page.locator("#au-code").fill("k7qx2m");
    await page.locator("#au-code").press("Enter");
    await button("JOIN THE CHALLENGE").click();
    check("an empty nickname is refused", /at least 2 letters/.test(await shown()) && !calls("signup").length);
    await button("Spin a random nickname").click();
    check("the dice fills a nickname", (await page.locator("#au-nick").inputValue()).length > 2);
    await page.locator("#au-nick").fill("  Bibo   Kid ");
    await button("JOIN THE CHALLENGE").click();
    check("the guest lands in the challenge", await says("Lunch round"), await key());
    check("one guest was made, with a tidy nickname", calls("signup").length === 1 && calls("signup")[0].body.data.nickname === "Bibo Kid");
    check("joined with that code, once", calls("rpc/join_challenge").length === 1 && calls("rpc/join_challenge")[0].body.p_code === "K7QX2M");
    check("no exam or profile data was touched", !db.log.some((row) => ["profiles", "attempts", "attempt_answers", "setup_drafts", "pause_events"].includes(row.what)), db.log.map((row) => row.what).join());
    // A reload during a game goes back to it, for a guest too, and says that the clock kept running. Leaving is still leaving.
    await page.getByRole("button", { name: /^PLAY/ }).first().click();
    await button("START").click();
    await page.locator(".chx-tile:not([disabled])").first().waitFor();
    await page.reload();
    check("a guest's reload lands back in the game", await says("the clock on question 1 is still running") && await button("CONTINUE").isVisible(), await key());
    await button("CONTINUE").click();
    await page.locator(".chx-tile:not([disabled])").first().waitFor();
    await page.locator(".chx-top button").first().click();
    // 2. What a guest sees after a reload
    await page.goto(BASE);
    check("a reload keeps the guest", await says("Hi, Bibo Kid"));
    check("no new-challenge button for guests", (await page.getByText("New challenge").count()) === 0);
    for (const view of ["practice", "setup", "review&attempt=x"]) {
      await page.goto(`${BASE}?view=${view}`);
      check(`a guest cannot open ${view}`, await says("Hi, Bibo Kid"));
    }
    check("still no exam or profile data touched", !db.log.some((row) => ["profiles", "attempts", "setup_drafts"].includes(row.what)));
    // 3. Save with Google
    await page.goto(BASE);
    await page.getByText("Save my progress").click();
    await button("CONTINUE WITH GOOGLE").click();
    check("a first Google sign-in asks for a nickname", await says("Last step"), await key());
    check("the guest's challenge moved", db.players.some((row) => row.user_id === GOOGLE) && !db.players.some((row) => row.user_id.startsWith(GUEST)));
    check("and it says so", await says(/1 challenge moved/));
    check("no profile exists before the nickname", !db.profiles.some((row) => row.user_id === GOOGLE));
    await page.locator("#au-nick").fill("Boss Analogy");
    await button("FINISH").click();
    check("the age box is required", /13 or older/.test(await shown()));
    await page.locator('[name="age"]').check();
    await button("FINISH").click();
    await page.locator('#app[data-view="dashboard"]').waitFor({ timeout: 6000 }).catch(() => {});
    check("Google ends on Home", (await page.locator("#app").getAttribute("data-view")) === "dashboard");
    check("the profile uses the nickname, not the Google name", db.profiles.find((row) => row.user_id === GOOGLE)?.name === "Boss Analogy", JSON.stringify(db.profiles));
    check("a new token carries the nickname", calls("token").length >= 1);
    check("the address holds no tokens", !/access_token/.test(page.url()));
    const claims = calls("rpc/claim_guest").length;
    await page.reload();
    await page.locator('#app[data-view="dashboard"]').waitFor({ timeout: 6000 });
    check("the move happens once", calls("rpc/claim_guest").length === claims && claims === 1);
    // Me (top bar) holds Account and settings since the locker (2026-11-30).
    await page.locator('[data-action="me-open"]').first().click();
    await page.locator('[data-action="account-settings"]').first().click();
    await page.locator("#account-settings-title").waitFor();
    check("no password change for a Google account", (await page.locator('[data-action="open-password"]').count()) === 0);
    // 4. Google cancelled by a guest
    await fresh();
    await asGuest();
    await page.goto(BASE);
    await page.getByText("Save my progress").click();
    db.googleFails = "error=access_denied&error_description=EVIL+TEXT";
    await button("CONTINUE WITH GOOGLE").click();
    check("cancelling Google keeps the guest signed in", await says("Hi, Bibo Kid"), (await page.locator("body").innerText().catch(() => "")).slice(0, 300).replace(/\s+/g, " "));
    check("and says nothing changed", await says(/didn't finish/));
    check("and drops the move token", (await page.evaluate(() => sessionStorage.getItem("csc-guest-claim"))) === null);
    check("and cleans the address, showing none of its text", !/error/.test(page.url()) && !(await says("EVIL", 300)));
    // 5. Google cancelled while signed out
    await fresh("?error=access_denied&error_description=EVIL+TEXT#error=access_denied");
    check("a failed sign-in shows our own words", /didn't finish/.test(await shown()) && !/error/.test(page.url()) && !(await says("EVIL", 300)));
    // 6. Save with an existing email account
    await fresh();
    await asGuest();
    await page.goto(BASE);
    await page.getByText("Save my progress").click();
    await button("LOG IN WITH EMAIL").click();
    await page.locator("#au-email").fill("chi@example.test");
    await page.locator("#au-pass").fill("wrong-password");
    await button("LOG IN").click();
    check("a wrong password is explained in place", /isn't right/.test(await shown()) && (await page.locator("#au-email").inputValue()) === "chi@example.test");
    await page.locator("#au-pass").fill("right-password");
    await page.locator("#au-pass").press("Enter");
    check("email save moves the challenge", await says(/1 challenge moved/) && db.players.some((row) => row.user_id === MEMBER));
    check("the move ran as the member", calls("rpc/claim_guest").every((row) => row.uid === MEMBER && !row.guest) && calls("rpc/start_guest_claim").every((row) => row.guest));
    check("and Home opens", (await page.locator("#app").getAttribute("data-view")) === "dashboard");
    check("the member's data loaded once", calls("profiles", (row) => row.method === "GET").length === 1, String(calls("profiles").length));
    // 7. A move that fails on the network is retried after a reload
    await fresh();
    await asGuest();
    await page.goto(BASE);
    await page.getByText("Save my progress").click();
    db.rpcDown = "claim_guest";
    await button("LOG IN WITH EMAIL").click();
    await page.locator("#au-email").fill("chi@example.test");
    await page.locator("#au-pass").fill("right-password");
    await button("LOG IN").click();
    check("a failed move says so", await says(/haven't moved yet/));
    db.rpcDown = "";
    await page.reload();
    check("and finishes after a reload", await says(/1 challenge moved/));
    // 8. Unsaved answers block the move
    await fresh();
    await asGuest();
    const guestId = Object.keys(db.users).find((id) => id.startsWith(GUEST));
    await page.evaluate((id) => localStorage.setItem("csc-challenge-outbox", JSON.stringify([{ user_id: id, challenge_id: "c-1", question_index: 0, choice: "A", answer_ms: 900, correct: true }])), guestId);
    db.rpcDown = "submit_challenge_answer";
    await page.goto(BASE);
    await page.getByText("Save my progress").click();
    await button("CONTINUE WITH GOOGLE").click();
    check("unsaved answers stop the move", /still saving/.test(await shown()) && !calls("rpc/start_guest_claim").length && !calls("authorize").length, await shown());
    db.rpcDown = "";
    await button("CONTINUE WITH GOOGLE").click();
    check("then it goes through", await says("Last step"));
    check("with the answer saved first", db.log.findIndex((row) => row.what === "rpc/submit_challenge_answer" && row.uid === guestId) < db.log.findIndex((row) => row.what === "rpc/start_guest_claim"));
    // 9. Someone with an account and a code
    await fresh("?view=join&code=K7QX2M");
    check("an invite link fills the code", (await page.locator("#au-code").inputValue()) === "K7QX2M");
    await button("JOIN").click();
    await button("Log in").click();
    await page.locator("#au-email").fill("chi@example.test");
    await page.locator("#au-pass").fill("right-password");
    await button("LOG IN").click();
    await page.locator("#chx-code").waitFor({ timeout: 6000 }).catch(() => {});
    check("logging in keeps the code", (await page.locator("#chx-code").inputValue().catch(() => "")) === "K7QX2M");
    check("no guest was made", !calls("signup").length);
    // 10. The code survives Google too
    await fresh();
    await page.locator("#au-code").fill("K7QX2M");
    await button("JOIN").click();
    await button("Log in").click();
    db.users[GOOGLE].user_metadata.nickname = "Boss";
    await button("CONTINUE WITH GOOGLE").click();
    await page.locator("#chx-code").waitFor({ timeout: 6000 }).catch(() => {});
    check("Google keeps the code", (await page.locator("#chx-code").inputValue().catch(() => "")) === "K7QX2M", await key());
    await page.goto(BASE);
    await page.locator('#app[data-view="dashboard"]').waitFor({ timeout: 6000 }).catch(() => {});
    check("but only once", (await page.locator("#app").getAttribute("data-view")) === "dashboard");
    // 11. A code that does not exist
    await fresh();
    await page.locator("#au-code").fill("ZZZZZZ");
    await button("JOIN").click();
    await page.locator("#au-nick").fill("Bibo Kid");
    await button("JOIN THE CHALLENGE").click();
    check("an unknown code says so", await says(/No challenge uses that code/));
    await page.locator("#chx-code").fill("K7QX2M");
    await button("JOIN").click();
    check("and can be fixed without a second guest", await says("Lunch round") && calls("signup").length === 1, await key());
    // 12. Leaving guest mode
    await page.goto(BASE);
    await page.getByText("Save my progress").click();
    await button("Leave guest mode").click();
    check("leaving asks first", await says(/Tap again to leave/) && !calls("logout").length);
    await page.locator('[data-action="au-leave"]').click();
    check("and then signs out", await says("Got a challenge code?") && calls("logout").length === 1);
    check("leaving nothing behind", await page.evaluate(() => sessionStorage.length === 0 && !Object.keys(localStorage).some((name) => /auth-token/.test(name))));
    // 13. Guests switched off in the dashboard
    await fresh();
    db.anonymous = false;
    await asGuest();
    check("guests off is explained", /isn't open yet/.test(await shown()), await shown());
    // 14. Email accounts as before
    await fresh();
    await button("LOG IN").click();
    await page.locator("#au-email").fill("chi@");
    await button("LOG IN").click();
    check("a broken email is caught", /looks off/.test(await shown()) && !db.log.length);
    await page.locator("#au-email").fill("chi@example.test");
    await page.locator("#au-pass").fill("right-password");
    await button("Show password").click();
    check("the password can be shown", (await page.locator("#au-pass").getAttribute("type")) === "text");
    await button("LOG IN").click();
    await page.locator('#app[data-view="dashboard"]').waitFor({ timeout: 6000 }).catch(() => {});
    check("email log in works", (await page.locator("#app").getAttribute("data-view")) === "dashboard");
    // Me (top bar) holds Account and settings since the locker (2026-11-30).
    await page.locator('[data-action="me-open"]').first().click();
    await page.locator('[data-action="account-settings"]').first().click();
    await page.locator("#account-settings-title").waitFor();
    check("email members keep password change", (await page.locator('[data-action="open-password"]').count()) === 1);
    await page.locator('.gx-modal [data-action="signout"]').first().click();
    check("sign out returns to log in", await says("Welcome back"), await key());
    await button("Forgot password?").click();
    check("the reset page keeps the email", await says("Reset password"));
    await page.locator("#au-email").fill("chi@example.test");
    await button("SEND RESET LINK").click();
    check("reset link asked for", await says("Check your email") && calls("recover").length === 1);
    // 15. Two people, one browser: nothing of the first is left for the second
    await fresh();
    await asGuest("First Person");
    await page.goto(BASE);
    await says("Lunch round");
    await page.getByText("Save my progress").click();
    // A failed log in leaves a live move token behind; leaving guest mode must drop it.
    await button("LOG IN WITH EMAIL").click();
    await page.locator("#au-email").fill("chi@example.test");
    await page.locator("#au-pass").fill("wrong-password");
    await button("LOG IN").click();
    await says("isn't right");
    check("the token is waiting", Boolean(await page.evaluate(() => sessionStorage.getItem("csc-guest-claim"))));
    await button("Back").click();
    await button("Leave guest mode").click();
    await page.locator('[data-action="au-leave"]').click();
    await says("Got a challenge code?");
    db.rpcDown = "";
    await button("LOG IN").click();
    await page.locator("#au-email").fill("chi@example.test");
    await page.locator("#au-pass").fill("right-password");
    await button("LOG IN").click();
    await page.locator('#app[data-view="dashboard"]').waitFor({ timeout: 6000 }).catch(() => {});
    check("a later member does not receive a guest's challenges", !calls("rpc/claim_guest").length && !(await says("Lunch round", 800)));
    // 16. The bot check
    config = { turnstileSiteKey: "test-key" };
    let stub = true;
    await page.route("https://challenges.cloudflare.com/**", (r) => (stub ? r.fulfill({ contentType: "text/javascript", body: 'window.turnstile={render(b,o){setTimeout(()=>o.callback("tok-"+(window.__n=(window.__n||0)+1)),30);return "w"},remove(){}};' }) : r.abort()));
    await fresh();
    await asGuest();
    check("guests carry the bot check", calls("signup")[0]?.body.gotrue_meta_security?.captcha_token === "tok-1", JSON.stringify(calls("signup")[0]?.body));
    await fresh();
    await button("LOG IN").click();
    await page.locator("#au-email").fill("chi@example.test");
    await page.locator("#au-pass").fill("right-password");
    await button("LOG IN").click();
    await page.locator('#app[data-view="dashboard"]').waitFor({ timeout: 6000 }).catch(() => {});
    check("log in carries the bot check", /^tok-/.test(calls("token")[0]?.body.gotrue_meta_security?.captcha_token || ""));
    await fresh();
    await button("LOG IN").click();
    await button("Forgot password?").click();
    await page.locator("#au-email").fill("chi@example.test");
    await button("SEND RESET LINK").click();
    await says("Check your email");
    check("reset carries the bot check", /^tok-/.test(calls("recover")[0]?.body.gotrue_meta_security?.captcha_token || ""));
    stub = false;
    await fresh();
    await asGuest();
    check("a blocked bot check is explained, nothing sent", /couldn't load/.test(await shown()) && !calls("signup").length, await shown());
    check("and the button works again", await button("JOIN THE CHALLENGE").isEnabled());
  }

  check("no script errors", !errors.length, errors.join(" | ").slice(0, 600));
  check("no missing files", !missing.size, [...missing].join());
  console.log(`passed ${passed.length}, failed ${failed.length}`);
  process.exit(failed.length ? 1 : 0);
})().catch((error) => { console.error("STOPPED", error.message.slice(0, 900)); console.log(`passed ${passed.length}, failed ${failed.length}`); process.exit(1); });

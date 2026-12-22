// Saving and safety, in headless Microsoft Edge with the real supabase-js against a fake Supabase that follows
// supabase/finished_attempts_guard.sql and account_delete.sql.
//   npm run qa:safety        screenshots: qa/2026-12-22-safety/shots (not committed)
const path = require("path"), fs = require("fs"), vm = require("vm");
const start = require("../../scripts/qa-edge.cjs"), select = require("../../scripts/pgrst-select.cjs");
const SHOTS = path.join(__dirname, "shots");
fs.mkdirSync(SHOTS, { recursive: true });

const EXPECTED = [
  "refresh: resumes the question, answer and flag", "interrupted save: kept through a reload, then saved", "normal submit: saved with its score",
  "submit during a save: answers go out first", "lost reply: the retry is accepted and changes nothing", "offline submit: says so, then saves",
  "stale tab: shows the submitted result and says why", "stale tab: saved result unchanged", "stale tab: stops retrying", "stale tab: its own answers stay on the device",
  "duplicate submit: second tab shows the first result", "stale tab beside an open run: the open run still saves", "deleted elsewhere: goes Home and says why",
  "broken question: error screen, no blank page", "broken question: no technical text", "broken question: next question works", "broken question: progress kept", "broken question: Home works",
  "broken page: error screen with Home", "broken page: try again works once it is fixed", "error screen m: fits a phone",
  "delete account: reached from Account", "delete account: needs DELETE typed", "delete account: a failure says nothing was deleted", "delete account: signs out, says so, clears the device",
  "my data: the file holds the sign-in, runs and answers", "my data: a failure says so and makes no file", "my data m: buttons fit a phone",
  "guest: can delete their data", "daily limit: says so in plain words",
  "lean open: no question text or activity log is downloaded", "lean open: Home and Progress as before", "lean open: more than one page of runs is read whole",
  "lean open: a closed run is never saved", "lean open: Review reads one run and shows its own saved text", "lean open: a failed read says so, then opens",
  "lean open: resuming keeps the text and activity log",
  "no page errors"
];
const results = new Map();
const check = (name, ok, detail = "") => { if (results.has(name)) throw new Error(`duplicate check ${name}`); results.set(name, Boolean(ok)); if (!ok) console.log("FAIL", name, detail); };

const ME = "bbbbbbbb-0000-4000-8000-000000000001";
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const user = { id: ME, aud: "authenticated", email: "chi@example.test", is_anonymous: false, app_metadata: { provider: "email", providers: ["email"] }, user_metadata: { nickname: "Chi" } };
const exp = Math.floor(Date.now() / 1000) + 3600;
const sessionOf = (user) => ({ access_token: `${b64({ alg: "HS256" })}.${b64({ sub: ME, role: "authenticated", exp })}.${b64("x")}`, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "r", user });
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };

const w = { CSC_EXAM_VERSIONS: [] }; w.window = w; vm.createContext(w);
for (const file of ["manifest.js", "version-01.js"]) vm.runInContext(fs.readFileSync(path.join(__dirname, "../../app/question-bank", file), "utf8"), w);
const bank = w.CSC_EXAM_VERSIONS[0].questions.slice(0, 4);

const FINISHED = ["submitted", "timed_out"];
const same = (a, b) => ["status", "score", "percent", "timed_out"].every((key) => a[key] === b[key]) && Date.parse(a.submitted_at) === Date.parse(b.submitted_at);

// One fake project per scenario, so scenarios can run side by side.
function project(user) {
  const db = { attempts: [], answers: [], down: false, writes: [], reads: [], slow: 0, dropReply: false, deleteFails: false, deleted: false };
  db.seed = (id, options = {}) => {
    const at = new Date(Date.now() - 60000).toISOString();
    db.attempts.push({ id, user_id: ME, mode: "full", title: "Mock 01", exam_version_id: w.CSC_EXAM_VERSIONS[0].id, status: "in_progress", started_at: at, submitted_at: null, updated_at: at, elapsed_seconds: 10, current_question_index: 0, total_questions: 4, total_time_seconds: 11400, score: null, percent: null, timed_out: false, options: {}, question_order: bank.map((q) => q.id), ...options });
    bank.forEach((q, position) => db.answers.push({ attempt_id: id, user_id: ME, question_id: q.id, position, display_number: position + 1, section: q.section, subtopic: q.subtopic, csc_skill: q.cscSkill, prompt: q.prompt, choices: q.choices, correct_choice: q.correctChoice, original_correct_choice: q.correctChoice, explanation: q.explanation, stimulus: null, difficulty: "medium", selected_choice: null, skipped: false, flagged: false, time_spent_seconds: 0, visit_count: 0, answer_changes: 0, changed_wrong_to_correct: 0, changed_correct_to_wrong: 0, answer_history: [] }));
    return db.attempts.at(-1);
  };
  db.of = (id) => db.answers.filter((row) => row.attempt_id === id).sort((a, b) => a.position - b.position);
  // Submitted from "another device": every answer right.
  db.submitElsewhere = (id) => {
    db.of(id).forEach((row) => { row.selected_choice = row.correct_choice; });
    Object.assign(db.attempts.find((row) => row.id === id), { status: "submitted", submitted_at: new Date(Date.now() - 1000).toISOString(), score: 4, percent: 100 });
    return JSON.stringify([db.attempts.find((row) => row.id === id), db.of(id)]);
  };
  db.handle = async (route) => {
    const request = route.request(), url = new URL(request.url()), method = request.method(), table = url.pathname.split("/").pop();
    const reply = (status, body) => route.fulfill({ status, headers: { ...CORS, "content-type": "application/json" }, body: JSON.stringify(body) });
    if (method === "OPTIONS") return route.fulfill({ status: 200, headers: CORS });
    if (url.pathname.startsWith("/auth/v1/logout")) return reply(403, { code: 403, error_code: "user_not_found", msg: "User from sub claim in JWT does not exist" });
    if (url.pathname.startsWith("/auth/")) return reply(200, url.pathname.includes("token") ? sessionOf(user) : user);
    if (db.down && method !== "GET") return route.abort();
    const body = JSON.parse(request.postData() || "null"), one = /vnd\.pgrst\.object/.test(request.headers().accept || "");
    const refuse = () => reply(409, { code: "PT409", message: "This attempt was already submitted." });
    if (table === "delete_my_account") {
      if (db.deleteFails) return reply(500, { code: "XX000", message: "internal detail" });
      db.deleted = body.p_confirmation === "DELETE";
      return reply(200, null);
    }
    if (db.readFails && url.searchParams.has("offset")) return reply(500, { code: "XX000", message: "internal detail" });
    if (table === "attempts" && method === "POST" && db.limit) return reply(429, { code: "PT429", message: "That is a lot of practice for one day! Take a break and start a new run later. Your saved runs are safe." });
    if (table === "attempts") {
      const id = (url.searchParams.get("id") || "").replace(/^eq\./, "");
      if (method === "PATCH") {
        const row = db.attempts.find((attempt) => attempt.id === id);
        db.writes.push(["attempt", id, body.status]);
        if (row && FINISHED.includes(row.status)) return same(row, body) ? reply(204, null) : refuse();
        if (row) Object.assign(row, body);
        if (db.dropReply && FINISHED.includes(body.status)) { db.dropReply = false; return route.abort(); }
        return reply(204, null);
      }
      const ids = id.startsWith("in.(") ? id.slice(4, -1).split(",") : null;
      const rows = db.attempts.filter((row) => !ids || ids.includes(row.id)).map((row) => ({ ...row, attempt_answers: db.of(row.id) }));
      const from = Number(url.searchParams.get("offset") || 0), sent = select(rows.slice(from, from + Number(url.searchParams.get("limit") || 1000)), url.searchParams.get("select"));
      if (ids && db.openFails) return reply(500, { code: "XX000", message: "internal detail" });
      db.reads.push({ ids, body: JSON.stringify(sent) });
      return reply(200, sent);
    }
    if (table === "attempt_answers") {
      if (db.slow) await new Promise((resolve) => setTimeout(resolve, db.slow));
      const rows = [body].flat();
      db.writes.push(["answers", rows[0].attempt_id, rows.map((row) => row.selected_choice).join("")]);
      if (rows.some((row) => !db.attempts.some((attempt) => attempt.id === row.attempt_id))) return reply(403, { code: "42501", message: "new row violates row-level security policy" });
      for (const row of rows) {
        const old = db.answers.find((answer) => answer.attempt_id === row.attempt_id && answer.question_id === row.question_id);
        const done = FINISHED.includes(db.attempts.find((attempt) => attempt.id === row.attempt_id).status);
        if (done && ["selected_choice", "flagged", "skipped", "visit_count", "time_spent_seconds"].some((key) => old[key] !== row[key])) return refuse();
      }
      rows.forEach((row) => Object.assign(db.answers.find((answer) => answer.attempt_id === row.attempt_id && answer.question_id === row.question_id), row));
      return reply(201, null);
    }
    if (table === "profiles") { const row = { user_id: ME, name: "Chi Santos", email: "chi@example.test", avatar_preset: 2 }; return reply(200, one ? row : [row]); }
    return one ? reply(406, { code: "PGRST116", message: "no rows" }) : reply(200, []);
  };
  return db;
}

(async () => {
  const { browser, base, stop } = await start();
  const errors = [];
  // A download makes Edge open its own blank page; closing the context before that page loads rejects inside Playwright.
  process.on("unhandledRejection", (error) => { if (error?.name !== "TargetClosedError" && !/has been closed/.test(error?.message)) throw error; });
  const scenario = async (run, viewport = { width: 1536, height: 736 }, who = user) => {
    const db = project(who);
    const context = await browser.newContext({ viewport });
    await context.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.CSC_SUPABASE_CONFIG={url:"https://fake.supabase.co",publishableKey:"fake"};' }));
    await context.route("https://fake.supabase.co/**", (r) => db.handle(r).catch(() => {}));
    await context.route("https://challenges.cloudflare.com/**", (r) => r.abort());
    await context.addInitScript((s) => { if (!localStorage.getItem("qa-in")) { localStorage.setItem("qa-in", "1"); localStorage.setItem("sb-fake-auth-token", JSON.stringify(s)); } }, sessionOf(who));
    const tab = async () => {
      const page = await context.newPage();
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => m.type() === "error" && !/runtime\.lastError|status of|Failed to load|net::|QA-BROKEN|Cannot read properties of/.test(m.text()) && errors.push(m.text()));
      page.home = async () => { await page.goto(base); await page.locator(".chx-hub").waitFor({ timeout: 25000 }); };
      page.exam = async () => { await page.home(); await page.getByRole("button", { name: /Mock Exam|Real Exam|Resume/i }).first().click(); const resume = page.locator('[data-action="resume-exam"]').first(); if (await resume.count() && !(await page.locator(".gx-choice, [data-crash]").count())) await resume.click(); await page.locator(".gx-choice, [data-crash]").first().waitFor(); };
      page.settle = () => page.waitForFunction(() => document.querySelectorAll(".gx-choice").length === 4); // the outgoing question has left
      page.pick = async (letter) => { await page.settle(); await page.locator(`.gx-choice[data-choice="${letter}"]`).click({ timeout: 20000 }); };
      page.next = () => page.locator('[data-action="next-question"]').first().click();
      page.submit = async () => { await page.locator('[data-action="open-submit"]').first().click(); await page.locator('[data-action="confirm-submit"]').click(); };
      page.shot = (name) => page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
      page.text = () => page.locator("#app").innerText();
      return page;
    };
    await run(db, tab);
    await context.close();
  };
  const until = async (test, ms = 9000) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 60))) if (await test()) return true; return false; };
  const A = "aaaaaaaa-0000-4000-8000-000000000001", B = "aaaaaaaa-0000-4000-8000-000000000002";
  const toResults = (page) => page.locator('#app[data-view="results"]').waitFor({ timeout: 9000 }).then(() => true, () => false);

  const scenarios = [
    async () => scenario(async (db, tab) => {
      db.seed(A); const page = await tab(); await page.exam();
      await page.pick("B"); await page.locator('[data-action="toggle-flag"]').first().click(); await page.next(); await page.pick("C");
      await until(() => db.of(A)[1].selected_choice === "C" && db.attempts[0].current_question_index === 1);
      await page.exam();
      check("refresh: resumes the question, answer and flag", (await page.locator('.gx-choice[data-choice="C"][aria-pressed="true"], .gx-choice[data-choice="C"][aria-checked="true"], .gx-choice[data-choice="C"].is-selected').count()) === 1 && db.of(A)[0].selected_choice === "B" && db.of(A)[0].flagged, await page.locator(".gx-choice").nth(2).evaluate((e) => e.outerHTML.slice(0, 200)));
      db.down = true;
      await page.pick("D"); await page.waitForTimeout(200);
      await page.exam();
      db.down = false;
      check("interrupted save: kept through a reload, then saved", await until(() => db.of(A)[1].selected_choice === "D"));
      await page.submit(); await toResults(page);
      const right = db.of(A).filter((row) => row.selected_choice === row.correct_choice).length;
      check("normal submit: saved with its score", await until(() => db.attempts[0].status === "submitted" && db.attempts[0].score === right));
    }),
    async () => scenario(async (db, tab) => {
      db.seed(A); const page = await tab(); await page.exam();
      db.slow = 1200; await page.pick("A");
      await until(() => db.writes.some((row) => row[0] === "attempt"), 6000);
      await page.pick("B"); await until(async () => page.evaluate(() => false), 3700); // the next autosave is now waiting on its answers
      await page.pick("C"); await page.submit(); await toResults(page);
      await until(() => db.attempts[0].status === "submitted");
      const at = db.writes.findIndex((row) => row[2] === "submitted"), before = db.writes.slice(0, at).filter((row) => row[0] === "answers").at(-1);
      check("submit during a save: answers go out first", before?.[2].startsWith("C") && db.of(A)[0].selected_choice === "C", JSON.stringify(db.writes));
    }),
    async () => scenario(async (db, tab) => {
      db.seed(A); const page = await tab(); await page.exam();
      await page.pick("A"); db.dropReply = true; await page.submit(); await toResults(page);
      const saved = JSON.stringify(db.attempts[0]);
      const retried = await until(() => db.writes.filter((row) => row[2] === "submitted").length >= 2);
      await page.waitForTimeout(400);
      check("lost reply: the retry is accepted and changes nothing", retried && saved === JSON.stringify(db.attempts[0]) && !/already submitted/.test(await page.text()));
    }),
    async () => scenario(async (db, tab) => {
      db.seed(A); const page = await tab(); await page.exam();
      await page.pick("A"); db.down = true; await page.submit(); await toResults(page);
      const said = await until(async () => /Not saved online yet/.test(await page.text()), 3000);
      db.down = false;
      check("offline submit: says so, then saves", said && await until(() => db.attempts[0].status === "submitted" && db.of(A)[0].selected_choice === "A"), String(said));
    }),
    async () => scenario(async (db, tab) => {
      db.seed(A); const page = await tab(); await page.exam();
      const saved = db.submitElsewhere(A);
      await page.pick(["A", "B", "C", "D"].find((letter) => letter !== bank[0].correctChoice));
      check("stale tab: shows the submitted result and says why", await toResults(page) && await until(async () => /already submitted in another tab/.test(await page.text()), 3000), (await page.text()).slice(0, 200));
      await page.shot("stale-tab");
      check("stale tab: saved result unchanged", JSON.stringify([db.attempts[0], db.of(A)]) === saved);
      const count = db.writes.length; await page.waitForTimeout(4500);
      check("stale tab: stops retrying", db.writes.length === count, JSON.stringify(db.writes));
      check("stale tab: its own answers stay on the device", await page.evaluate((id) => Object.keys(localStorage).some((key) => key.endsWith(id)), A));
    }),
    async () => scenario(async (db, tab) => {
      db.seed(A); const first = await tab(), second = await tab(); await first.exam(); await second.exam();
      // The second tab is offline while the first submits; otherwise its autosave finds out before it can submit too.
      let online = false;
      await second.route("https://fake.supabase.co/**", (r) => (online || r.request().method() === "GET" ? r.fallback() : r.abort()));
      await first.pick(bank[0].correctChoice); await first.submit(); await toResults(first);
      await until(() => db.attempts[0].status === "submitted"); const saved = JSON.stringify([db.attempts[0], db.of(A)]);
      await second.locator('[data-action="open-submit"]').first().click();
      const confirm = second.locator('[data-action="confirm-submit"]'); await confirm.waitFor();
      online = true; await confirm.evaluate((button) => button.click()); // at once: a normal click waits, and autosave could win
      await toResults(second); await until(async () => /already submitted/.test(await second.text()), 3000);
      check("duplicate submit: second tab shows the first result", saved === JSON.stringify([db.attempts[0], db.of(A)]) && /already submitted/.test(await second.text()) && db.attempts[0].score === 1, (await second.text()).slice(0, 200));
    }),
    async () => scenario(async (db, tab) => {
      db.seed(A); const page = await tab(); await page.exam();
      db.seed(B); await page.exam(); // both runs are open in this tab's memory; only one is on screen
      const shown = db.writes.at(-1)?.[1];
      db.down = true; await page.pick("A"); await page.waitForTimeout(300);
      const open = (await page.evaluate(() => Object.keys(localStorage).find((key) => key.includes("attempt-recovery")))).split(":").at(-1);
      const other = open === A ? B : A;
      db.submitElsewhere(other); db.down = false;
      check("stale tab beside an open run: the open run still saves", await until(() => db.of(open)[0].selected_choice === "A"), `${shown} ${open}`);
    }),
    async () => scenario(async (db, tab) => {
      db.seed(A); const page = await tab(); await page.exam();
      db.attempts = []; db.answers = []; await page.pick("A").catch(() => {}); // the autosave may notice first
      check("deleted elsewhere: goes Home and says why", await until(async () => /deleted in another tab/.test(await page.text())) && (await page.locator("#app").getAttribute("data-view")) === "dashboard");
    }),
    async () => scenario(async (db, tab) => {
      db.seed(A); db.of(A)[1].choices = [null]; // a damaged question
      const page = await tab(); await page.exam(); await page.pick("A"); await page.next();
      const crash = page.locator("[data-crash]");
      check("broken question: error screen, no blank page", await crash.waitFor({ timeout: 5000 }).then(() => true, () => false), (await page.text()).slice(0, 200));
      await page.shot("broken-question");
      check("broken question: no technical text", !/TypeError|undefined|null|app\.js|\bat \w+ \(/.test(await page.text()), await page.text());
      await page.locator('[data-action="crash-skip"]').click();
      await page.settle();
      check("broken question: next question works", await page.locator(".gx-choice").count() === 4 && (await page.text()).includes(bank[2].prompt.slice(0, 30)));
      await page.pick("B");
      check("broken question: progress kept", await until(() => db.of(A)[0].selected_choice === "A" && db.of(A)[2].selected_choice === "B"));
      await page.locator('[data-action="previous-question"]').first().click(); await crash.waitFor();
      await page.locator('[data-crash] [data-action="dashboard"]').click();
      check("broken question: Home works", await page.locator(".chx-hub").waitFor({ timeout: 5000 }).then(() => true, () => false));
    }),
    async () => scenario(async (db, tab) => {
      const page = await tab(); await page.home();
      await page.evaluate(() => { const real = window.CSC_XP.level; window.qaBroken = true; window.CSC_XP.level = (xp) => { if (window.qaBroken) throw new Error("QA-BROKEN"); return real(xp); }; });
      await page.locator('[data-action="me-open"]').first().click();
      check("broken page: error screen with Home", await page.locator('[data-crash] [data-action="dashboard"]').waitFor({ timeout: 4000 }).then(() => true, () => false));
      await page.setViewportSize({ width: 390, height: 844 }); await page.shot("broken-page-m");
      check("error screen m: fits a phone", await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll("[data-crash] button")].every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.height >= 44; })));
      await page.evaluate(() => { window.qaBroken = false; }); await page.locator('[data-action="crash-retry"]').click();
      check("broken page: try again works once it is fixed", await page.locator(".lk-page").waitFor({ timeout: 4000 }).then(() => true, () => false));
    }),
    async () => scenario(async (db, tab) => {
      db.seed(A); const page = await tab(); await page.exam(); await page.pick("A"); await page.waitForTimeout(200);
      db.down = true; await page.pick("B"); await page.waitForTimeout(200); await page.home(); db.down = false;
      await page.locator('[data-action="me-open"]').first().click(); await page.getByRole("button", { name: "Account and settings" }).click();
      const entry = page.getByRole("button", { name: "Delete account" }); await entry.scrollIntoViewIfNeeded(); await page.shot("account");
      check("delete account: reached from Account", await entry.isVisible()); await entry.click();
      const confirm = page.locator('[data-action="confirm-delete-account"]'), box = page.locator("[data-delete-confirm]");
      const closed = await confirm.isDisabled(); await box.fill("delete"); const still = await confirm.isDisabled(); await box.fill("DELETE");
      check("delete account: needs DELETE typed", closed && still && await confirm.isEnabled()); await page.shot("delete-account");
      db.deleteFails = true; await confirm.click();
      check("delete account: a failure says nothing was deleted", await until(async () => /was not deleted/.test(await page.text()), 4000) && !/internal detail/.test(await page.text()) && !db.deleted);
      db.deleteFails = false; await box.fill("DELETE"); await confirm.click();
      const said = await until(async () => /account and its data were deleted/i.test(await page.text()), 5000); await page.shot("deleted");
      const left = await page.evaluate(() => Object.keys(localStorage).filter((key) => /attempt-recovery|auth-token/.test(key)));
      check("delete account: signs out, says so, clears the device", db.deleted && said && !left.length, `${said} ${left}`);
    }),
    async () => scenario(async (db, tab) => {
      db.seed(A); const page = await tab(); await page.home(); await page.setViewportSize({ width: 390, height: 844 });
      let files = 0; page.on("download", () => { files += 1; });
      await page.locator('[data-action="me-open"]').first().click(); await page.getByRole("button", { name: "Account and settings" }).click();
      const get = page.getByRole("button", { name: "Download my data" });
      db.readFails = true; await get.click();
      check("my data: a failure says so and makes no file", await until(async () => /couldn't be gathered/.test(await page.text()), 4000) && !files);
      db.readFails = false; await get.scrollIntoViewIfNeeded(); await page.shot("account-m");
      check("my data m: buttons fit a phone", await page.evaluate(() => [...document.querySelectorAll(".gx-modal.is-drawer button")].every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })));
      const [download] = await Promise.all([page.waitForEvent("download", { timeout: 9000 }), get.click()]);
      const file = JSON.parse(fs.readFileSync(await download.path(), "utf8"));
      check("my data: the file holds the sign-in, runs and answers", /^syorpass-my-data-.*\.json$/.test(download.suggestedFilename()) && file.sign_in?.email === "chi@example.test" && file.runs?.length === 1 && file.runs[0].attempt_answers.length === 4 && file.profile.length === 1 && Array.isArray(file.challenge_answers), JSON.stringify(file).slice(0, 200));
    }),
    async () => scenario(async (db, tab) => {
      const page = await tab(); await page.goto(base); await page.locator('[data-action="au-save"]').first().click({ timeout: 25000 });
      await page.getByRole("button", { name: "Delete my guest data" }).click(); await page.locator("[data-delete-confirm]").fill("DELETE"); await page.waitForTimeout(700); await page.shot("guest-delete");
      await page.getByRole("button", { name: "DELETE MY DATA" }).click();
      check("guest: can delete their data", await until(async () => /data were deleted/i.test(await page.text()), 5000) && db.deleted);
    }, undefined, { ...user, email: "", is_anonymous: true, app_metadata: {}, user_metadata: { nickname: "Guest Kid" } }),
    async () => scenario(async (db, tab) => {
      const log = [{ action: "select", choice: "A", at: "2026-12-01T00:00:00.000Z" }];
      const old = db.seed(B, { status: "submitted", submitted_at: new Date(Date.now() - 50000).toISOString(), score: 3, percent: 75 });
      db.of(B).forEach((row, i) => Object.assign(row, { selected_choice: i ? row.correct_choice : "ABCD".replace(row.correct_choice, "")[0], prompt: `Old wording ${i}`, answer_history: log }));
      db.seed(A); db.of(A).forEach((row) => Object.assign(row, { prompt: `Open wording ${row.position}`, answer_history: log, first_seen_at: log[0].at }));
      db.attempts[1].options = { telemetry: { version: 1, eventCount: 7, actionCounts: {}, visibility: {}, events: [{ type: "kept" }] } };
      const saved = JSON.stringify([old, db.of(B)]);
      const page = await tab(); await page.home();
      check("lean open: no question text or activity log is downloaded", db.reads.length === 1 && !/prompt|wording|choices|explanation|stimulus|telemetry|2026-12-01/.test(db.reads[0].body), db.reads[0].body.slice(0, 300));
      const home = await page.text(); await page.locator('[data-action="recent-page"]').first().click();
      const text = await page.text();
      check("lean open: Home and Progress as before", /1 to fix/.test(home) && /75%/.test(text) && /308 XP/.test(text), text.slice(0, 500));
      // Leaving the page and changing tabs must not write a run that was never opened.
      await page.evaluate(() => { dispatchEvent(new Event("pagehide")); dispatchEvent(new Event("beforeunload")); }); await page.waitForTimeout(3500);
      check("lean open: a closed run is never saved", !db.writes.length && await page.evaluate(() => !Object.keys(localStorage).some((key) => key.includes("attempt-recovery"))), JSON.stringify(db.writes));
      db.openFails = true;
      await page.locator(`[data-attempt-open="${B}"]`).click(); await toResults(page); await page.locator('[data-action="review-answers"]').first().click();
      const said = await page.getByText("This run didn't open").waitFor({ timeout: 9000 }).then(() => true, () => false); await page.shot("run-failed");
      db.openFails = false; db.reads.length = 0; await page.locator('[data-action="crash-retry"]').click();
      const opened = await until(async () => /Old wording 0/.test(await page.text()));
      check("lean open: a failed read says so, then opens", said && opened);
      check("lean open: Review reads one run and shows its own saved text", opened && db.reads.length === 1 && db.reads[0].ids.join() === B && JSON.stringify([old, db.of(B)]) === saved, await page.text());
      // A slow open: closing the page while it loads must not leave a blank recovery copy behind.
      await page.home(); db.writes.length = 0; let hold = true; await page.route(/\/attempts\?.*id=in\./, async (r) => { while (hold) await new Promise((f) => setTimeout(f, 50)); return r.fallback(); });
      await page.locator('[data-action="resume-exam"]').first().click(); await page.getByText("Opening your run").waitFor(); await page.keyboard.press("a");
      await page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); dispatchEvent(new Event("pagehide")); }); await page.waitForTimeout(3500);
      const quiet = !db.writes.length && await page.evaluate(() => !Object.keys(localStorage).some((key) => key.includes("attempt-recovery")));
      hold = false; await page.settle(); await page.pick("B"); await until(() => db.of(A)[0].selected_choice === "B" && db.attempts[1].options.telemetry?.eventCount > 7);
      const row = db.of(A)[0], options = db.attempts[1].options;
      check("lean open: resuming keeps the text and activity log", quiet && row.prompt === "Open wording 0" && row.choices.length === 4 && row.explanation && row.answer_history.length === 2 && row.first_seen_at === log[0].at && options.telemetry.events[0].type === "kept", JSON.stringify([quiet, db.writes, options, row]).slice(0, 900));
    }),
    async () => scenario(async (db, tab) => {
      const at = (i) => new Date(Date.UTC(2026, 0, 1) + i * 60000).toISOString();
      const run = (i) => `cccccccc-0000-4000-8000-${String(i).padStart(12, "0")}`;
      for (let i = 0; i < 205; i += 1) db.seed(run(i), { mode: "practice", total_time_seconds: null, status: "submitted", started_at: at(i), submitted_at: at(i), updated_at: at(i) });
      const page = await tab(); await page.home(); await page.locator('[data-action="recent-page"]').first().click();
      check("lean open: more than one page of runs is read whole", await until(async () => /205\s*finished runs/.test(await page.text())) && db.reads.length === 2, `${db.reads.length} reads`);
    }),
    async () => scenario(async (db, tab) => {
      const page = await tab(); await page.home(); db.limit = true; await page.getByRole("button", { name: "PLAY", exact: true }).click();
      check("daily limit: says so in plain words", await until(async () => /a lot of practice for one day/.test(await page.text()), 5000), (await page.text()).slice(0, 200));
    })
  ];
  // Four at a time keeps the run short without starving the page clocks.
  const queue = [...scenarios];
  await Promise.all(Array.from({ length: 4 }, async () => { for (let run = queue.shift(); run; run = queue.shift()) await run().catch((error) => console.log("FAIL scenario:", error.message.split("\n").slice(0, 4).join(" "))); }));
  check("no page errors", !errors.length, errors.join(" | "));
  const missing = EXPECTED.filter((name) => !results.has(name)), extra = [...results.keys()].filter((name) => !EXPECTED.includes(name));
  if (missing.length || extra.length) console.log("missing:", missing, "unexpected:", extra);
  const passed = [...results.values()].filter(Boolean).length;
  console.log(`safety: ${passed}/${EXPECTED.length} passed`);
  await stop(passed === EXPECTED.length && !extra.length ? 0 : 1);
})().catch((error) => { console.error(error); process.exit(1); });

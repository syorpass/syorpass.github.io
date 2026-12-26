// The questions load behind the page: holds them back on purpose and tries every way in. node qa/2026-12-25-fast-open/check.cjs [screenshot folder]
const start = require("../../scripts/qa-edge.cjs"), select = require("../../scripts/pgrst-select.cjs");
const ME = "bbbbbbbb-0000-4000-8000-000000000001", SHOTS = process.argv[2];
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const user = { id: ME, aud: "authenticated", email: "chi@example.test", is_anonymous: false, app_metadata: { provider: "email", providers: ["email"] }, user_metadata: { nickname: "Chi" } };
const exp = Math.floor(Date.now() / 1000) + 3600;
const session = { access_token: `${b64({ alg: "HS256" })}.${b64({ sub: ME, role: "authenticated", exp })}.${b64("x")}`, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "r", user };
const profile = { user_id: ME, name: "Chi Santos", nickname: "Chi", email: "chi@example.test", avatar_preset: 2 };
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : detail); if (!ok) failed += 1; };

(async () => {
  const { browser, base, stop } = await start();
  // One browser tab with its own fake account; the questions wait until release().
  const open = async (query, { signedIn = true, broken = "", offline = false } = {}) => {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 } }), page = await context.newPage(), errors = [], attempts = [], answers = [];
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/question-bank/*", async (route) => { await held; return broken && route.request().url().includes(broken) ? route.abort() : route.continue(); });
    await page.route("**/supabase-config.js*", (route) => route.fulfill({ contentType: "text/javascript", body: 'window.CSC_SUPABASE_CONFIG={url:"https://fake.supabase.co",publishableKey:"fake"};' }));
    await page.route("https://challenges.cloudflare.com/**", (route) => route.abort());
    await page.route("https://fake.supabase.co/**", (route) => {
      if (offline) return route.abort();
      const request = route.request(), url = new URL(request.url()), table = url.pathname.split("/").pop(), one = /vnd\.pgrst\.object/.test(request.headers().accept || "");
      const reply = (status, body) => route.fulfill({ status, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "content-type": "application/json" }, body: JSON.stringify(body) });
      if (request.method() === "OPTIONS") return reply(200, {});
      if (url.pathname.startsWith("/auth/v1/token")) return reply(200, session);
      if (url.pathname.startsWith("/auth/")) return reply(200, user);
      if (table === "profiles") return reply(200, one ? profile : [profile]);
      if (["attempts", "attempt_answers"].includes(table)) {
        const rows = table === "attempts" ? attempts : answers;
        if (request.method() === "GET") return reply(200, select(rows.map((row) => ({ ...row, attempt_answers: answers })), url.searchParams.get("select")));
        const sent = [request.postDataJSON()].flat();
        if (request.method() === "POST") rows.push(...sent);
        return reply(201, one ? sent[0] : sent);
      }
      return one ? reply(406, { code: "PGRST116", message: "no rows" }) : reply(200, []);
    });
    if (signedIn) await page.addInitScript((saved) => localStorage.setItem("sb-fake-auth-token", JSON.stringify(saved)), session);
    await page.goto(base + query, { waitUntil: "commit" });
    return { page, errors, release, attempts, close: () => context.close(), shot: (name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` }) };
  };
  const seen = (locator) => locator.first().waitFor({ timeout: 10000 }).then(() => true, () => false);
  const runs = [
    async () => {
      const t = await open("", { signedIn: false });
      check("sign-in opens before the questions", await seen(t.page.getByRole("button", { name: "JOIN", exact: true })));
      t.release(); await t.page.waitForLoadState();
      check("sign-in stays put when they arrive", await t.page.getByRole("button", { name: "JOIN", exact: true }).isVisible() && !t.errors.length, t.errors.join());
      await t.close();
    },
    async () => {
      const t = await open("");
      check("Home opens before the questions", await seen(t.page.locator(".chx-hub")) && await t.page.getByText("Loading…").isVisible());
      await t.shot("home-early");
      await t.page.getByRole("button", { name: "PLAY", exact: true }).click();
      check("Quick Play says it is getting ready", await seen(t.page.getByText("GETTING READY…")));
      t.release();
      check("Quick Play starts by itself when they arrive", await seen(t.page.locator("[data-ch-choice]")) && t.attempts.length === 1 && !t.errors.length, t.errors.join());
      await t.close();
    },
    async () => {
      const t = await open("");
      await seen(t.page.locator(".chx-hub"));
      await t.page.getByRole("button", { name: /Real Exam/ }).click();
      check("Real Exam waits on the opening screen", await seen(t.page.locator(".chx-boot")));
      await t.page.waitForTimeout(1000); await t.shot("exam-wait");
      t.release();
      check("Real Exam then lists all 23 mocks", await seen(t.page.getByText("23 full mocks")) && !t.errors.length, t.errors.join());
      await t.close();
    },
    async () => {
      const t = await open("");
      await seen(t.page.locator(".chx-hub")); t.release();
      check("Home counts the mistakes once they arrive", await seen(t.page.getByText("Nothing to fix yet")) && !t.errors.length, t.errors.join());
      await t.close();
    },
    async () => {
      const t = await open("?view=setup&version=" + VERSION);
      await t.page.waitForTimeout(500); t.release();
      await seen(t.page.getByText("23 full mocks"));
      const picked = await t.page.evaluate(() => new FormData(document.querySelector("[data-form='setup']")).get("versionId"));
      check("a link to one mock still opens that mock", picked === VERSION && !t.errors.length, `${picked} ${t.errors.join()}`);
      await t.close();
    },
    async () => {
      const t = await open("", { broken: "version-04.js" });
      await seen(t.page.locator(".chx-hub")); t.release(); await t.page.waitForLoadState();
      await t.page.getByRole("button", { name: "PLAY", exact: true }).click();
      check("a file that fails: Quick Play says so", await seen(t.page.getByText("The questions didn't load. Check your connection and reload the page.")));
      await t.page.getByRole("button", { name: /Real Exam/ }).click();
      check("a file that fails: exam page offers a reload", await seen(t.page.getByRole("button", { name: "RELOAD", exact: true })) && !t.errors.length, t.errors.join());
      await t.close();
    },
    async () => {
      const t = await open("", { offline: true }); t.release();
      const told = await seen(t.page.getByText("Can't connect right now")), text = await t.page.locator("#app").innerText();
      check("no connection: said in plain words, with a reload", told && /Check your internet/.test(text) && /RELOAD/.test(text) && !/TypeError|fetch|Supabase/i.test(text), text.slice(0, 200));
      await t.shot("no-connection");
      await t.close();
    }
  ];
  const vm = require("vm"), fs = require("fs"), path = require("path"), window = {}, context = vm.createContext({ window });
  for (const file of ["manifest.js", "version-05.js"]) vm.runInContext(fs.readFileSync(path.join(__dirname, "../../app/question-bank", file), "utf8"), context);
  const VERSION = window.CSC_EXAM_VERSIONS[0].id;
  for (const run of runs) await run().catch((error) => check("run finished", false, error.message));
  console.log(failed ? `${failed} failed` : "all passed");
  await stop(failed ? 1 : 0);
})();

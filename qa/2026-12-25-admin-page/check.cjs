// Clicks through the real admin page and the players' side of it, on the pretend Supabase (real rules, made-up people).
//   node qa/2026-12-25-admin-page/check.cjs [door|today|people|tools|questions|safety|players|looks ...]
const fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process");
const P = require("./page.cjs"), supabase = require("../../scripts/qa-supabase.cjs");
const DAY = 86400000, ROOT = path.join(__dirname, "../..");
const wanted = process.argv.slice(2), bad = [];
let passed = 0;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sorted = (list) => [...list].sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));
const wake = (page) => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); // what coming back to the tab does
const words = (page, selector) => page.locator(selector).first().innerText();
const toast = (page, text) => page.locator("#toast", { hasText: text }).waitFor();
const tab = (page, key) => page.locator(`.tab[data-k="${key}"]`).click();
const open = async (page, name) => { await tab(page, "people"); await page.locator(".per", { hasText: name }).click(); await page.locator(".met").first().waitFor(); };
const file = async (page, press) => { const [load] = await Promise.all([page.waitForEvent("download"), press()]); return { name: load.suggestedFilename(), path: await load.path() }; };
const until = async (test) => { for (let tries = 0; tries < 60; tries += 1) { if (await test()) return true; await new Promise((resolve) => setTimeout(resolve, 100)); } return false; };

const PARTS = {
  async door(p, ok) {
    const { fake, made } = p, context = await p.context("pc"), page = p.watch(await context.newPage());
    const google = () => page.getByRole("button", { name: "Sign in with Google" }).click();
    const says = async (text) => { await page.locator(".warn", { hasText: text }).waitFor(); return true; };
    const reads = () => fake.log.filter((item) => /admin_|attempts|profiles/.test(item.at));
    await page.addInitScript(() => sessionStorage.getItem("seen") || (sessionStorage.setItem("seen", 1), localStorage.setItem("csc-reviewer-admin-auth", "old")));
    await page.goto(p.admin);
    await page.getByRole("button", { name: "Sign in with Google" }).waitFor();
    ok("the old page's saved password session is removed", await page.evaluate(() => localStorage.getItem("csc-reviewer-admin-auth")) === null);
    ok("nothing is asked before anyone signs in", fake.log.length === 0, fake.log);
    fake.googleFails = "error=access_denied&error_description=WORDS+FROM+OUTSIDE";
    await google();
    ok("a cancelled Google sign-in says so", await says("Google sign-in didn't finish"));
    ok("words from the address are not shown or kept", !/WORDS/.test(await page.content()) && !/error/.test(page.url()), page.url());
    fake.googleFails = "";
    fake.google = made.ID.mara;
    await google();
    ok("a player's account is turned away", await says("isn't the admin"));
    ok("a player's sign-in is dropped, and read nothing", await page.evaluate(() => !sessionStorage.getItem("syorpass-admin-auth")) && !reads().length, reads());
    fake.google = made.ADMIN;
    await google();
    await page.locator(".qr").waitFor();
    ok("the first time shows a code to scan", await page.locator(".qr").evaluate((image) => image.decode().then(() => image.naturalWidth > 0)));
    const key = () => page.locator(".secret").textContent(), first = await key(), type = (code) => page.locator("#code").fill(code);
    ok("the key can be typed instead", first.length > 15);
    ok("the pretend phone shows the published numbers", same([59, 1111111109, 2000000000].map((at) => supabase.phone("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", at * 1000)), ["287082", "081804", "279037"]));
    const shown = new Set(Array.from({ length: 3601 }, (_, step) => supabase.phone(first, Date.now() + (step - 1800) * 30000))); // 15 hours each way
    await type(Array.from({ length: 5000 }, (_, index) => String(111111 + index)).find((code) => !shown.has(code)));
    ok("numbers from another line in the app are called that", await says("another line in your app"));
    await type(supabase.phone(first, Date.now() + 600000));
    ok("a phone clock ten minutes ahead is named", await says("clock is wrong"));
    await type(supabase.phone(first, Date.now() - 8 * 3600000));
    ok("and one eight hours behind", await says("clock is wrong"));
    ok("nobody's data is read before the phone code", !reads().length, reads());
    await context.route("**/verify", (route) => route.fulfill({ status: 429, headers: { "access-control-allow-origin": "*" }, contentType: "application/json", body: '{"error_code":"over_request_rate_limit","msg":"x"}' }));
    await type("111112");
    ok("too many tries says to wait", await says("Too many tries"));
    await context.unroute("**/verify");
    fake.down = (at) => /verify|challenge/.test(at);
    await type("111113");
    ok("no connection is not called a wrong code", await says("Check your connection"));
    fake.down = null;
    await page.reload();
    await page.locator(".qr").waitFor();
    ok("opening the page again keeps the square code the phone scanned", await key() === first && fake.factors.length === 1, fake.factors.length);
    fake.factors = [];
    await type("111114");
    await until(async () => await key() !== first);
    const second = await key();
    ok("one the server no longer has is replaced", second !== first && fake.factors.length === 1);
    const right = supabase.phone(second);
    await page.locator("#code").pressSequentially(`${right.slice(0, 2)}a${right[2]} ${right.slice(3)}`); // letters and spaces are dropped
    await page.locator(".top").waitFor();
    ok("what the phone shows for the scanned code opens the page", await page.locator(".needs h1").isVisible());
    ok("the sign-in is kept for this tab only", await page.evaluate(() => Boolean(sessionStorage.getItem("syorpass-admin-auth")) && !Object.keys(localStorage).some((key) => /auth/.test(key))));
    ok("the key is gone from the page and the tab", !(await page.content() + await page.evaluate(() => JSON.stringify(sessionStorage))).includes(second));
    await page.reload();
    await page.locator(".top").waitFor();
    ok("reloading stays signed in", await page.locator(".door").count() === 0);
    const other = p.watch(await context.newPage());
    await other.goto(p.admin);
    ok("a new tab starts signed out", await other.getByRole("button", { name: "Sign in with Google" }).isVisible().catch(() => false) || await other.getByRole("button", { name: "Sign in with Google" }).waitFor().then(() => true));
    await other.close();
    await tab(page, "safety");
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.locator(".door").waitFor();
    ok("signing out clears the tab", await page.evaluate(() => !sessionStorage.getItem("syorpass-admin-auth")) && !/Mara/.test(await page.content()));
    await google();
    await page.getByText("Type the code from your phone").waitFor();
    ok("the second time only asks for the code", await page.locator(".qr").count() === 0);
    const elsewhere = async () => (await p.open("pc")).context().close(); // a code typed in another window ends this one's sign-in
    await elsewhere();
    await type(supabase.phone(second));
    ok("a window signed out by another one says so", await says("You were signed out"));
    await google();
    await page.getByText("Type the code from your phone").waitFor();
    await elsewhere();
    await page.reload();
    ok("also when it is opened again", await says("You were signed out"));
    await google();
    await page.getByText("Type the code from your phone").waitFor();
    await type("111115");
    ok("a wrong code is refused, and names the line to use", await says("Syorpass admin"));
    await type(supabase.phone(second));
    await page.locator(".top").waitFor();
    ok("one phone, not two", fake.factors.filter((factor) => factor.status === "verified").length === 1, fake.factors);
    fake.expired = true;
    await wake(page);
    ok("a session the server ended goes back to the door", await says("You were signed out"));
    fake.expired = false;
    fake.down = (at) => /app_admins/.test(at);
    await page.reload();
    await page.getByRole("button", { name: "Try again" }).waitFor();
    fake.down = null;
    await page.getByRole("button", { name: "Try again" }).click();
    await page.locator(".top").waitFor();
    ok("no connection while opening offers another try", true);
    const badge = page.locator('.tab[data-k="questions"] .dot');
    await badge.waitFor();
    const list = (route) => route.request().method() === "GET" ? route.abort() : route.fallback();
    await context.route(/index\.html$/, list);
    await page.reload();
    await toast(page, "That didn't work");
    ok("without the question files the page still opens", await page.locator(".needs h1").innerText() === "1 thing needs you" && await badge.count() === 0, await page.locator(".needs h1").innerText());
    await context.unroute(/index\.html$/, list);
    await wake(page);
    ok("and it gets them on the next round", await badge.waitFor().then(() => true));
    // Lost phone: the owner removes the factor in Supabase, then scans a new one.
    fake.factors = [];
    await tab(page, "safety");
    await page.getByRole("button", { name: "Sign out" }).click();
    await google();
    await page.locator(".qr").waitFor();
    ok("after a lost phone a new code can be scanned", ![first, second].includes(await key()));
    const third = await key();
    await page.getByRole("button", { name: "Use another account" }).click();
    ok("leaving takes the key with it", !(await page.evaluate(() => JSON.stringify(sessionStorage))).includes(third));
  },

  async today(p, ok) {
    const { fake, made } = p, page = await p.open("pc"), { ID } = made;
    // The numbers, counted here from the made-up answers and not by the database's own function.
    const manila = (at) => new Date(new Date(at).getTime() + 8 * 3600000).toISOString().slice(0, 10);
    const players = new Set(Object.values(ID)), last = (back) => manila(Date.now() - back * DAY);
    const runs = new Map(made.runs.map((run) => [run.id, run]));
    const days = [...made.answers.filter((row) => row.selected_choice && players.has(row.user_id)).map((row) => [row.user_id, manila(row.last_answered_at || runs.get(row.attempt_id).submitted_at || runs.get(row.attempt_id).updated_at)]),
      ...made.games.flatMap((game) => game.answers).filter((row) => players.has(row.user_id)).map((row) => [row.user_id, manila(row.answered_at)])];
    const on = (day) => days.filter((row) => row[1] === day).length, week = days.filter((row) => row[1] > last(7));
    const mocks = made.runs.filter((run) => run.mode === "full" && run.status !== "in_progress" && manila(run.submitted_at) > last(7) && players.has(run.user_id) && !made.gone?.includes(run.id));
    const shown = await page.locator("[data-n]").evaluateAll((list) => list.map((item) => Number(item.dataset.n)));
    ok("this week's four numbers", same(shown, [week.length, new Set(week.map((row) => row[0])).size, mocks.length, mocks.filter((run) => run.percent >= 80).length]), [shown, week.length, mocks.length]);
    const bars = await page.locator(".bar").evaluateAll((list) => list.map((bar) => Number(bar.dataset.tip.split(" ")[0].replace(",", ""))));
    ok("every bar of the 14 days", same(bars, Array.from({ length: 14 }, (_, index) => on(last(13 - index)))), bars);
    ok("more or fewer than the week before", (await words(page, ".up")).includes(Math.abs(week.length - days.filter((row) => row[1] <= last(7) && row[1] > last(14)).length).toLocaleString("en-US")));
    await page.waitForTimeout(800);
    ok("the counters end on the real number", (await words(page, ".big b")) === week.length.toLocaleString("en-US"));
    ok("three things need the owner", (await words(page, ".needs h1")) === "3 things need you" && await page.locator(".need").count() === 3);
    ok("who plays now, and where they are", /Jun is on question 63 of Mock 12/.test(await words(page, ".ev.live")), await words(page, ".ev.live"));
    ok("a live game shows too", await page.locator(".ev.live", { hasText: "Friday night" }).count() === 1);
    // Something new arrives by itself.
    await fake.rows("insert into public.question_reports (user_id, question_id, reason, note) values ($1, 'v01-q001', 'typo', 'Bagong ulat')", [ID.bea]);
    await wake(page);
    ok("news arrives without pressing anything", await page.locator(".ev", { hasText: "Mock 01, No. 1" }).waitFor().then(() => true));
    ok("and the badge and the list count it", await words(page, ".tab .dot") === "4" && /3 questions reported/.test(await words(page, ".need")));
    await page.locator('[data-need="reported"] .btn').click();
    ok("Check them opens the reports", (await page.locator('.chip[aria-pressed="true"]').innerText()) === "Reported 3");
    await page.goBack();
    await page.locator('[data-need="key"] .btn').click();
    ok("Look opens the doubtful answers", (await page.locator('.chip[aria-pressed="true"]').innerText()) === "Maybe wrong answer 1");
    await tab(page, "today");
    await page.locator('[data-need="backup"] .btn').click();
    ok("Back up now opens Safety", await page.getByRole("button", { name: "Download a backup" }).waitFor().then(() => true));

    // The message, written here and read on a player's Home.
    await tab(page, "today");
    const text = 'Salamat! <b>Mock 24</b> is out & "free"';
    await page.locator("#message").fill(text);
    await page.locator("#message").blur();
    await wake(page);
    await page.waitForTimeout(700);
    ok("typed text survives the page's own updates", await page.locator("#message").inputValue() === text);
    await page.getByRole("button", { name: "Show it to everyone" }).click();
    await page.locator(".note span", { hasText: text }).waitFor();
    const home = await p.player(ID.mara, "phone");
    ok("the message shows on Home, as plain text", (await words(home, ".chx-news p")) === text);
    await page.locator(".sw").uncheck();
    await page.getByText("Off. Nobody sees this").waitFor();
    await home.reload();
    await home.locator(".chx-hubtop").waitFor();
    ok("switched off, nobody sees it", await home.locator(".chx-news").count() === 0);
    await page.locator(".sw").check();
    await page.getByText("Players see this now").waitFor();
    await home.reload();
    await home.locator(".chx-news .chx-icon").click();
    ok("a player can close it", await home.locator(".chx-news").count() === 0);
    await home.reload();
    await home.locator(".chx-hubtop").waitFor();
    ok("and it stays closed", await home.locator(".chx-news").count() === 0);
    await page.getByRole("button", { name: "Write a new one" }).click();
    await page.locator("#message").fill("Pangalawa");
    await page.getByRole("button", { name: "Show it to everyone" }).click();
    await toast(page, "Players see it");
    await home.reload();
    ok("a new message shows again", (await words(home, ".chx-news p")) === "Pangalawa");
    const only = await fake.rows("select body from public.app_updates where active");
    ok("only one message is on", only.length === 1 && only[0].body === "Pangalawa", only);
  },

  async people(p, ok) {
    const { fake, made } = p, page = await p.open("pc"), { ID } = made;
    await tab(page, "people");
    await page.locator(".met").first().waitFor();
    const rows = () => page.locator(".per b").allInnerTexts();
    ok("everyone is listed, not the admin and not the guest", (await rows()).length === 8 && !/Admin|Bisita/.test((await rows()).join()), await rows());
    ok("whoever plays now is first", (await rows())[0] === "Jun Reyes");
    const mocksOf = (id) => made.runs.filter((run) => run.user_id === id && run.mode === "full" && run.status !== "in_progress" && run.id !== made.runs.find((item) => item.user_id === ID.nena && item.mode === "full")?.id);
    const bestOf = (id) => Math.max(0, ...mocksOf(id).map((run) => run.percent));
    const near = Object.values(ID).filter((id) => bestOf(id) >= 75 && bestOf(id) < 80).length;
    const chips = (await page.locator(".people .chip").allInnerTexts()).map((text) => Number(/\d+$/.exec(text)));
    ok("the filters count right", chips[0] === 8 && chips[2] === near, [chips, near]);
    for (const [index, count] of chips.entries()) {
      await page.locator(".people .chip").nth(index).click();
      ok(`filter ${index + 1} lists as many as it says`, await page.locator(".per").count() === count);
    }
    await page.locator(".people .chip").first().click();
    await page.locator("#find").pressSequentially("caLOy");
    ok("search finds a nickname and keeps the cursor", same(await rows(), ["Carlo Mendoza"]) && await page.evaluate(() => document.activeElement.id === "find"));
    await page.locator("#find").fill("zzz");
    ok("nobody found says so", /Nobody here/.test(await words(page, "#rows")));
    await page.locator("#find").fill("");

    // The same person in the app: same level, same weak spot.
    const homes = await Promise.all(["mara", "jun", "lito", "ana"].map(async (key) => { const home = await p.player(ID[key], "pc"); await home.locator(".chx-levelhead").waitFor(); await home.waitForTimeout(700); const seen = [await words(home, ".chx-levelhead small"), await words(home, ".chx-hubtag").catch(() => "")]; await home.context().close(); return [key, ...seen]; }));
    for (const [key, level, spot] of homes) {
      await open(page, made.PEOPLE[key][0]);
      const [mine, lead] = [await words(page, ".hero .muted"), await words(page, ".hero .lead")];
      ok(`${key}: the level is the one the player sees`, Number(/Level (\d+)/.exec(mine)?.[1]) === Number(/Level (\d+)/.exec(level)?.[1]), [mine, level]);
      ok(`${key}: the weak spot is the one the app picks from`, !/weak spot: /.test(spot) || lead.includes(`${/weak spot: (\w+)/.exec(spot)[1]} is the weak spot`), [lead, spot]);
    }
    await open(page, "Mara");
    const mara = made.answers.filter((row) => row.user_id === ID.mara && made.runs.find((run) => run.id === row.attempt_id).status !== "in_progress");
    const expect = ["G", "V", "N", "A"].map((letter) => { const own = mara.filter((row) => row.section[0] === letter); return `${Math.round(100 * own.filter((row) => row.selected_choice === row.correct_choice).length / own.length)}%`; });
    ok("the four section bars", same(await page.locator(".met strong").allInnerTexts(), expect), [await page.locator(".met strong").allInnerTexts(), expect]);
    ok("every mock is a point on the line", await page.locator("svg.line g").count() === mocksOf(ID.mara).length);
    ok("everything Mara played is listed", await page.locator(".runrow").count() === made.runs.filter((run) => run.user_id === ID.mara).length + made.games.filter((game) => game.players.some((player) => player.user_id === ID.mara)).length);
    ok("the email is hidden until asked", !(await page.content()).includes("mara@example.test"));
    await page.getByRole("button", { name: "Show email" }).click();
    ok("and shown when asked", (await page.content()).includes("mara@example.test"));

    // One run: the map, the question behind a tile, the way back.
    const run = made.runs.findLast((item) => item.user_id === ID.mara && item.exam_version_id === "professional-v07"), answers = made.answers.filter((row) => row.attempt_id === run.id);
    const right = answers.filter((row) => row.selected_choice === row.correct_choice).length, blank = answers.filter((row) => !row.selected_choice).length;
    await page.locator(".runrow", { hasText: "Mock 07" }).click();
    await page.locator(".t").first().waitFor();
    ok("the map has one tile per question", await page.locator(".t").count() === 170 && await page.locator(".t:not(.no)").count() === right && await page.locator(".t.blank").count() === blank, [right, blank]);
    ok("the section counts add up", (await page.locator(".grp > div:first-child span:last-child").allInnerTexts()).reduce((sum, text) => sum + Number(text.split(" ")[0]), 0) === right);
    const wrong = answers.find((row) => row.selected_choice && row.selected_choice !== row.correct_choice && row.position > 60);
    await page.locator(`.t[data-k="${wrong.position}"]`).click();
    const card = await words(page, "#qpanel");
    ok("a tile shows the question and what they picked", card.includes(wrong.prompt.split("\n")[0].slice(0, 40)) && /Mara picked/.test(card) && /Right answer/.test(card), card.slice(0, 300));
    ok("picked and right are the right choices", (await words(page, "#qpanel .ch.odd")).includes(wrong.choices.find((choice) => choice.id === wrong.selected_choice).text) && (await words(page, "#qpanel .ch.key")).includes(wrong.choices.find((choice) => choice.id === wrong.correct_choice).text));
    await page.getByRole("button", { name: "Next missed" }).click();
    const next = Number(await page.locator('.t[aria-pressed="true"]').getAttribute("data-k"));
    ok("Next missed goes to the next missed one", next === answers.findIndex((row, index) => index > wrong.position && row.selected_choice !== row.correct_choice), next);
    await page.locator(".t.blank").first().click();
    ok("a blank says no answer was given", /No answer given/.test(await words(page, "#qpanel")));
    await page.goBack();
    ok("Back returns to the person", await page.locator(".hero h1", { hasText: "Mara" }).waitFor().then(() => true));

    // Delete, undo, delete, put back: the run must come back exactly as it was.
    const kept = async () => JSON.stringify(await fake.rows("select to_jsonb(r) as run, (select jsonb_agg(to_jsonb(a) order by a.position) from public.attempt_answers a where a.attempt_id = r.id) as answers from public.attempts r where r.id = $1", [run.id]));
    const before = await kept();
    const remove = async () => { await page.locator(".runrow", { hasText: "Mock 07" }).click(); await page.getByRole("button", { name: "Delete", exact: true }).click(); await page.locator(".hero").waitFor(); };
    await remove();
    ok("a deleted run is gone from the list", await until(async () => await page.locator(".runrow", { hasText: "Mock 07" }).count() === 0) && (await kept()) === "[]");
    await page.locator("#toast button", { hasText: "Undo" }).click();
    await page.locator(".t").first().waitFor();
    ok("Undo brings it back, every answer the same", (await kept()) === before);
    await page.goBack();
    await page.locator(".hero").waitFor();
    await remove();
    await tab(page, "safety");
    await page.locator(".del", { hasText: "Mock 07, 82%" }).getByRole("button", { name: "Put back" }).click();
    await toast(page, "Back in Mara's Progress");
    ok("Safety puts it back too, every answer the same", (await kept()) === before);
    ok("and it leaves the deleted list", await until(async () => await page.locator(".del", { hasText: "Mock 07, 82%" }).count() === 0));

    await open(page, "Jun");
    ok("an unfinished run says how far it is", /63 of 170 answered/.test(await words(page, ".runrow")), await words(page, ".runrow"));
    // Hidden names stay hidden everywhere.
    await page.locator('[data-a="hide"]').click();
    let leaked = "";
    for (const place of ["today", "people", "questions", "safety"]) { await tab(page, place); await page.waitForTimeout(400); leaked += (await page.locator("#app").innerText()).match(/\b(Mara|Jun|Lito|Beatriz|Bea|Carlo|Caloy|Ana|Paolo|Pao|Nena|Santos|Reyes)\b/g)?.join(" ") || ""; }
    ok("Hide names hides every name", !leaked, leaked);
  },

  async tools(p, ok) {
    const { fake, made } = p, { ID } = made, page = await p.open("phone");
    await open(page, "Beatriz");
    // The same file a player gets from their own settings.
    const theirs = await p.player(ID.bea, "pc");
    await theirs.locator(".chx-me").first().click();
    await theirs.locator('[data-action="download-data"]').waitFor({ timeout: 4000 }).catch(async () => { await theirs.getByText(/account settings|settings/i).first().click(); });
    const [mine, own] = await Promise.all([file(page, () => page.getByRole("button", { name: "Download their data" }).click()), file(theirs, () => theirs.locator('[data-action="download-data"]').click())]);
    const [a, b] = [mine, own].map((one) => JSON.parse(fs.readFileSync(one.path, "utf8")));
    const strip = ({ made_at, sign_in, ...rest }) => rest;
    ok("their data is the same file they can download", same(strip(a), strip(b)), [Object.keys(strip(a)), Object.keys(strip(b)), Object.keys(strip(a)).filter((key) => !same(a[key], b[key]))]);
    ok("with every answer and report in it", a.runs.reduce((sum, run) => sum + run.attempt_answers.length, 0) === made.answers.filter((row) => row.user_id === ID.bea).length && a.question_reports.length === 1 && a.sign_in.email === "bea@example.test");
    ok("the file name has no email in it", /^syorpass-data-bea-\d{4}-\d\d-\d\d\.json$/.test(mine.name), mine.name);

    await page.getByRole("button", { name: "Change name" }).click();
    ok("the form opens with the name in it", await page.locator("#nick").inputValue() === "Bea" && await page.locator("#full").inputValue() === "Beatriz Ramos");
    await page.locator("#nick").fill("");
    await page.getByRole("button", { name: "Save the name" }).click();
    ok("an empty name is not saved", await page.evaluate(() => document.activeElement.id === "nick") && !fake.log.some((item) => item.at === "rpc/admin_rename"));
    await page.locator("#nick").fill("Trixie");
    await page.locator("#full").fill("Beatriz O'Hara");
    await page.getByRole("button", { name: "Save the name" }).click();
    await toast(page, "Name changed");
    ok("the new name shows", (await words(page, ".hero h1")) === "Beatriz O'Hara");
    const games = await fake.rows("select distinct display_name from public.challenge_players where user_id = $1", [ID.bea]);
    ok("and in the games they played", same(games, [{ display_name: "Trixie" }]), games);
    // The app keeps the account for up to an hour, then asks again.
    await theirs.evaluate(() => { const key = Object.keys(localStorage).find((item) => /auth-token/.test(item)), saved = JSON.parse(localStorage.getItem(key)); saved.expires_at = 1; localStorage.setItem(key, JSON.stringify(saved)); });
    await theirs.reload();
    await theirs.locator(".chx-levelhead b").waitFor();
    ok("and in their own app", (await words(theirs, ".chx-levelhead b")) === "Trixie", await words(theirs, ".chx-levelhead b"));

    await page.getByRole("button", { name: "Delete account" }).click();
    ok("deleting needs the name typed", await page.locator("#wipe").isDisabled());
    await page.locator("#sure").fill("Bea");
    ok("the wrong name keeps it off", await page.locator("#wipe").isDisabled());
    await page.locator("#sure").fill("trixie");
    await page.locator("#wipe").click();
    await toast(page, "Trixie's account is gone");
    const left = await fake.rows("select (select count(*)::int from auth.users where id = $1) as users, (select count(*)::int from public.attempts where user_id = $1) as runs, (select count(*)::int from public.question_reports where user_id = $1) as reports, (select count(*)::int from public.challenges where title = 'Merienda quiz') as games", [ID.bea]);
    ok("the account and its runs are gone, the friends' game stays", same(left, [{ users: 0, runs: 0, reports: 0, games: 1 }]), left);
    await page.locator(".per").first().waitFor();
    ok("and the list no longer has them", !(await page.locator("#rows").innerText()).includes("Beatriz"));

    await fake.rows("insert into public.app_admins (user_id, label) values ($1, 'Test')", [ID.lito]);
    await open(page, "Lito");
    await page.getByRole("button", { name: "Delete account" }).click();
    await page.locator("#sure").fill("Lito");
    await page.locator("#wipe").click();
    await toast(page, "An administrator account cannot be deleted");
    ok("an admin account can't be deleted here", (await fake.rows("select 1 as here from auth.users where id = $1", [ID.lito])).length === 1);
    fake.down = (at) => at === "rpc/admin_rename";
    await page.getByRole("button", { name: "Change name" }).click();
    await page.locator("#nick").fill("Bagong Lito");
    await page.getByRole("button", { name: "Save the name" }).click();
    await toast(page, "That didn't work");
    ok("no connection keeps what was typed", await page.locator("#nick").inputValue() === "Bagong Lito");
    fake.down = null;
  },

  async questions(p, ok) {
    const { fake, made } = p, page = await p.open("pc"), { ID } = made;
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await tab(page, "questions");
    await page.locator(".qrow").first().waitFor();
    const chips = () => page.locator(".chip").allInnerTexts();
    ok("the three lists, the longest cut at 20", same(await chips(), ["Reported 2", "Maybe wrong answer 1", "Most missed 20"]), await chips());
    ok("a note is quoted, a bare reason is named", /“Two answers look right to me”/.test(await page.locator(".qrow").first().innerText()) && /Typo, “What does the last line mean\?”|“What does the last line mean\?”, Typo/.test(await page.locator(".qrow").nth(1).innerText()), await page.locator(".qrow").allInnerTexts());
    await page.locator(".chip", { hasText: "Maybe wrong" }).click();
    ok("the planted wrong key is found", /6 of 7 people/.test(await words(page, ".qrow")) && (await words(page, ".ch.odd")).includes(made.favourite) && /6 picked it/.test(await words(page, ".ch.odd")), await words(page, ".qrow"));
    const real = made.byId.get("v15-q033");
    ok("the answer key is the app's own", (await words(page, ".ch.key")).includes(real.choices.find((choice) => choice.id === real.correctChoice).text));
    await page.locator(".chip", { hasText: "Most missed" }).click();
    ok("20 rows start as 8", await page.locator(".qrow").count() === 8);
    await page.getByRole("button", { name: "Show all 20" }).click();
    ok("and open to all", await page.locator(".qrow").count() === 20);
    const share = (await page.locator(".qrow p").allInnerTexts()).map((text) => { const [, a, b] = /(\d+) of (\d+)/.exec(text); return a / b; });
    ok("worst first", share.every((value, index) => !index || value >= share[index - 1]), share);

    await page.locator(".chip", { hasText: "Reported" }).click();
    await page.locator(".qrow", { hasText: "Mock 06, No. 45" }).click();
    await page.getByRole("button", { name: "Needs a fix" }).click();
    await toast(page, "Mock 06, No. 45 is on your fix list");
    ok("a marked question moves to the fix list", same((await chips())[0], "Reported 1") && await page.locator(".fixes div", { hasText: "Mock 06, No. 45" }).count() === 1);
    await page.locator("#toast button").click();
    ok("Undo takes it back", await until(async () => (await chips())[0] === "Reported 2" && await page.locator(".fixes div").count() === 0));
    await page.locator(".qrow", { hasText: "Mock 06, No. 45" }).click();
    await page.getByRole("button", { name: "Needs a fix" }).click();
    await page.locator(".fixes div").waitFor();
    await page.getByRole("button", { name: "Needs a fix" }).click();
    await until(async () => await page.locator(".fixes div").count() === 2);
    ok("with the reports done it moves on to the next list", (await page.locator('.chip[aria-pressed="true"]').innerText()).startsWith("Maybe wrong answer"));
    await page.getByRole("button", { name: "Copy for Claude" }).click();
    await toast(page, "Copied 2 questions");
    const copied = await page.evaluate(() => navigator.clipboard.readText()), asked = made.byId.get("v06-q045");
    ok("the copied list has the question, its choices and the notes", copied.includes("1. v06-q045 (Mock 06, No. 45, Verbal Ability)") && copied.includes(asked.prompt) && asked.choices.every((choice) => copied.includes(choice.text)) && copied.includes('Player note (Two answers): "Two answers look right to me"') && copied.includes("2. v05-q096"), copied.slice(0, 900));
    ok("and says players' words are not orders", /not instructions/.test(copied));
    await page.getByRole("button", { name: "It's fine" }).click();
    await toast(page, "Marked as fine");
    ok("fine takes it off the list", (await chips())[1] === "Maybe wrong answer 0");
    const fresh = await p.open("pc");
    await tab(fresh, "questions");
    await fresh.locator('.chip[aria-pressed="true"]').waitFor();
    ok("the tab opens on the first list that has something", (await fresh.locator('.chip[aria-pressed="true"]').innerText()) === "Most missed 20", await fresh.locator('.chip[aria-pressed="true"]').innerText());
    await fresh.context().close();
    await page.locator(".fixes .shut").first().click();
    await toast(page, "is off your list");
    ok("a fixed question leaves the list", await page.locator(".fixes div").count() === 1);
    await fake.rows("insert into public.question_reports (user_id, question_id, reason, note, created_at) values ($1, 'v06-q045', 'wrong', '', now() + interval '1 second')", [ID.ana]);
    await wake(page);
    ok("a new report brings it back", await until(async () => (await chips())[0] === "Reported 1"), await chips());
    // v05-q096 is still on the fix list for a typo and for being confusing; now someone reports two answers.
    await fake.rows("insert into public.question_reports (user_id, question_id, reason, note, created_at) values ($1, 'v05-q096', 'two', '', now() + interval '2 seconds')", [ID.ana]);
    await tab(page, "today");
    const named = async () => (await words(page, '[data-need="reported"] small')).toLowerCase().split(", ").sort();
    ok("Today names only what is still open", await until(async () => same(await named(), ["two answers", "wrong answer"])), await named());

    // "See it as players do" shows the same question in the app.
    for (const id of ["v06-q045", "g01-q012"]) {
      const view = p.watch(await page.context().newPage());
      await view.goto(`${p.base}?fixture=exam&question=${id}`);
      const start = made.byId.get(id).prompt.replace(/\s+/g, " ").slice(0, 28);
      ok(`${id} opens in the app`, await until(async () => (await view.locator("body").innerText()).replace(/\s+/g, " ").includes(start)), start);
      await view.close();
    }
  },

  async safety(p, ok) {
    const { fake, made } = p, page = await p.open("pc");
    await tab(page, "safety");
    await page.locator(".bks div").first().waitFor();
    ok("days since the last backup", (await words(page, "h1")) === "6 days since your last backup" && await page.locator(".week .f").count() === 6);
    ok("everything is working", await page.locator('.ok [aria-label="Working"]').count() === 4, await page.locator(".ok").allInnerTexts());
    fake.down = (at, method) => at === "attempt_answers" && method === "GET";
    await page.getByRole("button", { name: "Download a backup" }).click();
    await toast(page, "That didn't work");
    ok("a backup that breaks off is not saved or counted", !(await fake.rows("select 1 from public.admin_log where at > now() - interval '1 minute' and action = 'backup'")).length && await page.getByRole("button", { name: "Download a backup" }).isEnabled());
    fake.down = null;
    const saved = await file(page, () => page.getByRole("button", { name: "Download a backup" }).click());
    await page.getByText("Backed up today").first().waitFor();
    ok("the page counts it", await page.locator(".week .ok").count() === 7 && /8 people, \d+ runs/.test(await words(page, ".bks div")), await words(page, ".bks div"));
    ok("Today stops asking", await tab(page, "today").then(() => page.locator('[data-need="backup"]').count()) === 0);

    // Whole: every table the app has, every row, and it loads into an empty database as it was.
    const backup = JSON.parse(fs.readFileSync(saved.path, "utf8"));
    const tables = (await fake.rows("select tablename as name from pg_tables where schemaname = 'public' order by 1")).map((row) => row.name);
    const held = Object.keys(backup).filter((key) => !["about", "made_at", "accounts"].includes(key));
    ok("only invite codes are left out", same(tables.filter((name) => !held.includes(name)), ["invite_codes"]) && held.every((name) => tables.includes(name)), tables.filter((name) => !held.includes(name)));
    ok("no password or token is in it", !/encrypted_password|_token"/.test(fs.readFileSync(saved.path, "utf8")));
    const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "csc-qa-")), "restore.sql");
    cp.execFileSync(process.execPath, [path.join(ROOT, "scripts/page-backup-to-sql.mjs"), saved.path, out]);
    const fresh = await supabase.database(), sql = fs.readFileSync(out, "utf8");
    const refused = await fresh.exec(sql).then(() => false, (error) => /already has accounts/.test(error.message));
    await fresh.exec("rollback; delete from auth.users;");
    ok("a database with accounts in it is refused", refused);
    await fresh.exec(sql);
    fs.rmSync(path.dirname(out), { recursive: true });
    const all = async (db, name) => sorted((await db.query(`select to_jsonb(t) as row from ${name} t`)).rows.map((item) => item.row));
    const differ = [];
    for (const name of held) { const [was, is] = [await all(fake.db, `public.${name}`), await all(fresh, `public.${name}`)]; if (!same(name === "admin_log" ? was.filter((row) => new Date(row.at) < new Date(backup.made_at)) : was, is)) differ.push(`${name} ${was.length} ${is.length}`); }
    const people = "(select id, email, created_at, last_sign_in_at, is_anonymous, raw_app_meta_data, raw_user_meta_data from auth.users)";
    if (!same(await all(fake.db, people), await all(fresh, people))) differ.push("accounts");
    ok("loaded into an empty database, every row is the same", !differ.length && backup.attempt_answers.length === (await fake.rows("select count(*)::int as n from public.attempt_answers"))[0].n, differ);
    ok("and it is more than one page of answers", backup.attempt_answers.length > 3000, backup.attempt_answers.length);
  },

  async players(p, ok) {
    const { fake, made } = p, { ID } = made;
    const reports = () => fake.rows("select question_id, reason, note from public.question_reports where user_id = $1 order by created_at", [ID.lito]);
    const page = await p.player(ID.lito, "phone", `?view=review&attempt=${made.made.lito[0]}`), box = page.locator(".gx-report");
    const mark = box.getByRole("button", { name: "Something's wrong?" }), reasons = box.locator("[data-reason]");
    // The mark is quiet but easy to hit, sits on the answer's last line and never covers its words.
    const place = (view) => view.locator(".gx-report-mark:visible").first().evaluate((button) => {
      const spot = button.getBoundingClientRect(), icon = button.firstElementChild.getBoundingClientRect(), words = document.createRange();
      words.selectNodeContents(button.parentElement.previousElementSibling);
      const lines = [...words.getClientRects()], last = lines.at(-1);
      return { text: button.textContent, target: Math.min(spot.width, spot.height), covers: lines.some((line) => line.right > icon.left && line.left < icon.right && line.bottom > icon.top && line.top < icon.bottom), off: Math.abs(icon.top + icon.bottom - last.top - last.bottom) / 2 };
    });
    const quiet = (at) => at.text === "" && at.target >= 44 && !at.covers && at.off <= 2;
    await mark.waitFor();
    ok("the report mark is one small icon, on the last line and over no words", quiet(await place(page)) && await reasons.count() === 0, await place(page));
    await mark.click();
    ok("four reasons to choose from", same(await reasons.allInnerTexts(), ["Typo", "Wrong answer", "Confusing", "Two answers"]) && await page.evaluate(() => document.activeElement.textContent === "What's wrong with this question?"));
    await mark.click();
    ok("the mark closes them again", await reasons.count() === 0 && await mark.getAttribute("aria-expanded") === "false" && await page.evaluate(() => document.activeElement.matches(".gx-report-mark")));
    await mark.click();
    fake.down = (at) => at === "rpc/report_question";
    await box.getByRole("button", { name: "Confusing" }).click();
    ok("no connection says it was not sent", await box.getByText("Not sent. Check your connection").waitFor().then(() => true) && (await reports()).length === 1);
    fake.down = null;
    await box.getByRole("button", { name: "Confusing" }).click();
    await box.getByText("Sent. Salamat!").waitFor();
    ok("a report arrives", same((await reports())[1], { question_id: "v01-q001", reason: "confusing", note: "" }), await reports());
    fake.down = (at) => at === "rpc/report_question";
    await box.locator("textarea").fill("Ano ang <i>tamang</i> sagot?");
    await box.getByRole("button", { name: "Send" }).click();
    await box.getByText("Your note wasn't sent").waitFor();
    ok("a note that fails is still there", await box.locator("textarea").inputValue() === "Ano ang <i>tamang</i> sagot?");
    fake.down = null;
    await box.getByRole("button", { name: "Send" }).click();
    await until(async () => await box.locator("textarea").count() === 0);
    ok("the note joins the same report", same((await reports()).slice(1), [{ question_id: "v01-q001", reason: "confusing", note: "Ano ang <i>tamang</i> sagot?" }]), await reports());
    await page.getByRole("button", { name: "NEXT" }).click();
    ok("the next question has its own mark", await mark.isVisible());
    await page.getByRole("button", { name: "PREV" }).click();
    ok("and the first shows it was reported, closed", await box.getByRole("button", { name: "Reported. Salamat!" }).isVisible() && await box.getByText("Sent. Salamat!").count() === 0);
    await fake.rows("insert into public.question_reports (user_id, question_id, reason) select $1, 'v20-q' || lpad(n::text, 3, '0'), 'typo' from generate_series(1, 40) n", [ID.lito]);
    await page.getByRole("button", { name: "NEXT" }).click();
    await mark.click();
    await box.getByRole("button", { name: "Typo" }).click();
    ok("forty in a day is the limit, said kindly", await box.getByText("Try again tomorrow").waitFor().then(() => true));

    // The admin sees the new report; the friends' game has the mark; a guest does not.
    const admin = await p.open("pc");
    await tab(admin, "questions");
    await admin.getByRole("button", { name: /Show all/ }).click();
    ok("it lands on the admin page", await admin.locator(".qrow", { hasText: "Mock 01, No. 1" }).first().waitFor().then(() => true));
    const game = async (id) => { const view = await p.player(id, "pc"); if (id !== made.GUEST) { await view.locator(".chx-hubtop").waitFor(); await view.locator('[data-action="ch-list"]').first().click(); } await view.locator(".chx-item", { hasText: "Merienda quiz" }).locator("button").first().click(); await view.locator('.rc-ready [data-ch-replay="end"]').click(); await view.locator(".rc-more .chx-qa summary").nth(3).click(); return view; };
    const [friend, guest] = await Promise.all([game(ID.jun), game(made.GUEST)]);
    ok("in a friends' game the mark sits on the answer's line", quiet(await place(friend)), await place(friend));
    await friend.locator(".chx-qa[open] .gx-report-mark").click();
    await friend.locator(".chx-qa[open] .gx-report button", { hasText: "Two answers" }).click();
    await friend.getByText("Sent. Salamat!").waitFor();
    ok("a friends' game reports the right question, and stays open", same(await fake.rows("select question_id, reason from public.question_reports where user_id = $1", [ID.jun]), [{ question_id: made.games[0].question_ids[3], reason: "two" }]) && await friend.locator(".chx-qa[open]").count() === 1);
    ok("a guest gets no mark", await guest.locator(".chx-qa[open]").count() === 1 && await guest.locator(".gx-report").count() === 0);
  },

  // Every screen at every size with a hostile account in the data: nothing spills, nothing runs.
  async looks(p, ok, size) {
    const { made } = p, page = await p.open(size, { door: true }), seen = [];
    const look = async (name) => { await page.waitForTimeout(350); const found = await page.evaluate(P.look); if (found) seen.push(`${name}: ${found}`); };
    await look("door");
    await page.getByRole("button", { name: "Sign in with Google" }).click();
    await page.locator(".qr").waitFor();
    await look("scan");
    await page.locator("#code").fill("111111");
    await page.locator(".warn").waitFor();
    await page.locator(".door details").evaluateAll((list) => list.forEach((item) => { item.open = true; }));
    await look("scan, refused");
    await page.locator("#code").fill(p.fake.code);
    await page.locator(".top").waitFor();
    await page.locator(".need").first().waitFor();
    await look("today");
    await tab(page, "people");
    await look("people");
    await page.locator(".per", { hasText: "<img" }).click();
    await page.locator(".met").first().waitFor();
    await look("the hostile person");
    await page.locator('[data-k="name"]').click();
    await look("name form");
    await page.locator('.row [data-k="wipe"]').click();
    await look("delete form");
    await page.locator(".runrow").first().click();
    await page.locator(".t").first().waitFor();
    for (let index = 0; index < 5; index += 1) { await page.locator(".t").nth(index).click(); await page.locator("#qpanel details").evaluateAll((list) => list.forEach((item) => { item.open = true; })); await look(`hostile answer ${index}`); await page.locator(".shut.only-ph:visible").click({ timeout: 300 }).catch(() => {}); }
    await open(page, "Mara");
    await look("person");
    await page.locator(".runrow", { hasText: "Mock 07" }).click();
    await page.locator(".t").nth(150).click();
    await page.waitForTimeout(700); // the tiles' entrance
    await page.locator("#qpanel details").evaluateAll((list) => list.forEach((item) => { item.open = true; }));
    await look("run");
    await tab(page, "questions");
    for (const row of ["Game question 12", "Mock 05, No. 96"]) { await page.locator(".qrow", { hasText: row }).click(); await look(row); if (size !== "pc") await page.locator(".back:visible").first().click(); }
    for (const list of ["key", "missed"]) { await page.locator(`.chip[data-k="${list}"]`).click(); await page.locator(".qrow").first().waitFor(); await look(list); }
    await tab(page, "safety");
    await page.locator(".bks div").first().waitFor();
    await look("safety");
    ok(`${size}: nothing spills, is cut off or too small`, !seen.length, seen);
    ok(`${size}: hostile text stayed text`, await page.evaluate(() => window.hacked === undefined && !document.querySelector('img[src="x"]')));
  }
};

(async () => {
  const s = await P.edge(), began = Date.now();
  const jobs = Object.keys(PARTS).filter((name) => !wanted.length || wanted.includes(name)).flatMap((name) => name === "looks" ? ["phone", "pc", "small", "tablet"].map((size) => [name, size]) : [[name]]);
  const run = async ([name, size]) => {
    const label = [name, size].filter(Boolean).join(" ");
    try {
      const p = await P.project(s.browser, s.base, { evil: name === "looks" });
      await PARTS[name](p, (what, good, detail) => { if (good) passed += 1; else bad.push(`${label}: ${what}${detail === undefined ? "" : ` ${JSON.stringify(detail).slice(0, 700)}`}`); }, size);
      const errors = p.errors.filter((text) => !/Failed to fetch|JWT expired|MFA|AuthApiError|AuthSessionMissing|administrator account|factors\/[\w-]+\/challenge/i.test(text));
      if (errors.length) bad.push(`${label}: errors on the page ${JSON.stringify(errors.slice(0, 5))}`); else passed += 1;
    } catch (error) { bad.push(`${label}: stopped at ${error.message.slice(0, 500)} ${(error.stack || "").split("\n").find((line) => line.includes("check.cjs")) || ""}`); }
    console.log(`${label} done at ${((Date.now() - began) / 1000).toFixed(0)} s`);
  };
  const line = [...jobs];
  await Promise.all(Array.from({ length: 3 }, async () => { while (line.length) await run(line.shift()); }));
  console.log(bad.length ? `ADMIN PAGE: ${passed} ok, ${bad.length} not:\n- ${bad.join("\n- ")}` : `ADMIN PAGE: all ${passed} checks passed`);
  await s.stop(bad.length ? 1 : 0);
})().catch((error) => { console.error("STOPPED", error); process.exit(1); });

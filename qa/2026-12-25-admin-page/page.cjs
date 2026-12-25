// Opens the real admin page and the real app in Edge, on the pretend Supabase with the made-up people. Shared by check.cjs.
const start = require("../../scripts/qa-edge.cjs"), supabase = require("../../scripts/qa-supabase.cjs"), seed = require("./seed.cjs");
const HOST = "nifkdqhlwrztigitttfh.supabase.co";
const SIZES = { phone: [390, 844], pc: [1366, 768], small: [320, 640], tablet: [820, 1180] };

exports.edge = () => start([`--host-resolver-rules=MAP ${HOST} 127.0.0.1:9`]); // nothing can reach the real project

// One pretend project with its own data. page(size) opens a new browser profile on it.
exports.project = async (browser, base, options) => {
  const fake = await supabase.start(), made = await seed(fake, options), errors = [];
  fake.google = made.ADMIN;
  const context = async (size = "pc") => {
    const [width, height] = SIZES[size], one = await browser.newContext({ viewport: { width, height }, acceptDownloads: true });
    await one.route(`https://${HOST}/**`, (route) => fake.handle(route).catch((error) => { if (!/closed|handled/.test(error.message)) errors.push(`server: ${error.message}`); }));
    await one.route(/challenges\.cloudflare\.com/, (route) => route.abort());
    await one.route(/admin\.html$|index\.html$/, async (route) => route.request().method() === "HEAD" ? route.fulfill({ status: 200, headers: { "last-modified": new Date(Date.now() - 7200000).toUTCString() } }) : route.fallback());
    await one.addInitScript(() => document.addEventListener("securitypolicyviolation", (event) => console.error(`CSP ${event.violatedDirective} ${event.blockedURI}`)));
    return one;
  };
  const watch = (page) => {
    page.setDefaultTimeout(20000);
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => message.type() === "error" && !/runtime\.lastError|status of 4|net::ERR/.test(message.text()) && errors.push(message.text()));
    page.on("response", (reply) => reply.status() === 404 && !/favicon|\.map$/.test(reply.url()) && errors.push(`missing ${reply.url()}`));
    return page;
  };
  const admin = base.replace("index.html", "admin.html");
  const open = async (size, options = {}) => {
    const page = watch(await (options.context || await context(size)).newPage());
    await page.goto(admin);
    if (options.door) return page;
    await page.getByRole("button", { name: "Sign in with Google" }).click();
    await page.locator("#code").fill(fake.code);
    await page.locator(".top").waitFor();
    return page;
  };
  // The app itself, already signed in as this person.
  const player = async (id, size, query = "") => {
    const one = await context(size), session = await fake.session(id);
    await one.addInitScript(([key, value]) => localStorage.getItem(key) || localStorage.setItem(key, value), [`sb-${HOST.split(".")[0]}-auth-token`, JSON.stringify(session)]);
    const page = watch(await one.newPage());
    await page.goto(base + query);
    return page;
  };
  return { fake, made, errors, context, open, player, watch, admin, base };
};

// Anything that spills out of its card, is cut off, too small to read or too small to press.
exports.look = () => {
  const box = (e) => { const r = e.getBoundingClientRect(); return r.width && r.height ? r : null; };
  const scrolled = (e) => { for (let up = e.parentElement; up; up = up.parentElement) if (/auto|scroll/.test(getComputedStyle(up).overflowX)) return true; return false; };
  const all = (selector) => [...document.querySelectorAll(selector)].filter(box);
  const spill = all(".card,.need,.ch,.btn,.per,.ev,.runrow,.chip,.del,.facts div,.top,.fixes div,.say,.warn,.qrow").flatMap((card) => { const o = box(card); return [...card.querySelectorAll("*")].filter((e) => { const r = box(e); return r && !e.closest("svg,.ch>i,.code,.sr,.tabs") && !scrolled(e) && (r.right > o.right + 1 || r.left < o.left - 1 || r.bottom > o.bottom + 1); }).slice(0, 1).map((e) => `${card.className.slice(0, 22)} <- ${(e.className.baseVal ?? e.className) || e.tagName}: ${e.textContent.slice(0, 24)}`); }).slice(0, 5);
  const cut = all(".btn,.chip,.tab,.t,b,h1,h2,small,em,strong,time").filter((e) => getComputedStyle(e).display !== "inline" && e.scrollWidth > e.clientWidth + 2).slice(0, 4).map((e) => e.textContent.slice(0, 30));
  const tiny = all("#app *").filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && !e.closest(".sr") && parseFloat(getComputedStyle(e).fontSize) * (e.closest("svg.line") ? e.closest("svg.line").getBoundingClientRect().width / 300 : 1) < 12.5).slice(0, 3).map((e) => e.textContent.slice(0, 20));
  // A map tile may be narrower when the next one starts at least 24 pixels further (WCAG 2.5.8).
  const small = all("#app button,#app a,#app summary,#app input").filter((e) => { const r = box(e), wide = e.matches(".t") ? r.width + 3 : r.width; return r.height < 24 || wide < 24; }).slice(0, 3).map((e) => `${e.className} ${e.textContent.slice(0, 12)}`);
  const wide = document.documentElement.scrollWidth - innerWidth;
  return Object.entries({ wide: wide > 0 && wide, spill, cut, tiny, small }).filter(([, value]) => value && value.length !== 0).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join(" ");
};

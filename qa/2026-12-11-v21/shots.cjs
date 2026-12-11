// Mock render check (default: version 21 samples; pass question ids to check others) in headless Edge at 1536x736: the four data sets, a passage, an error item with
// "No error", an antonym, and the mock list now holding 21 cards. Screenshots: qa/2026-12-11-v21/shots (not committed).
const path = require("path"), fs = require("fs"), http = require("http"), os = require("os"), cp = require("child_process");
const { chromium } = require(path.join(process.env.LOCALAPPDATA, "csc-reviewer/qa-deps/node_modules/playwright"));
const APP = path.join(__dirname, "../../app"), SHOTS = path.join(__dirname, "shots");
fs.mkdirSync(SHOTS, { recursive: true });
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".ttf": "font/ttf" };
const server = http.createServer((req, res) => {
  const file = path.join(APP, decodeURIComponent(req.url.split("?")[0]));
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
  res.end(fs.readFileSync(file));
}).listen(0);
const BASE = `http://127.0.0.1:${server.address().port}/index.html`;
const passed = [], failed = [];
const check = (name, ok, detail = "") => { (ok ? passed : failed).push(name); if (!ok) console.log("FAIL", name, detail); };
(async () => {
  const port = 9300 + Math.floor(Math.random() * 500), profile = fs.mkdtempSync(path.join(os.tmpdir(), "v21-"));
  const edge = cp.spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--mute-audio", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
  let browser;
  for (let i = 0; i < 60 && !browser; i += 1) { try { browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); } catch { await new Promise((r) => setTimeout(r, 250)); } }
  const page = browser.contexts()[0].pages()[0], errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1536, height: 736 });
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : ["v21-q021", "v21-q044", "v21-q069", "v21-q155", "v21-q159", "v21-q163", "v21-q167", "v21-q138"];
  for (const id of ids) {
    await page.goto(`${BASE}?fixture=exam&question=${id}`);
    await page.locator(".gx-main").waitFor({ timeout: 15000 });
    await page.waitForTimeout(1200);
    const text = await page.locator(".gx-main").innerText();
    check(`${id} shows its question`, text.length > 40, text.slice(0, 80));
    const overflow = await page.evaluate(() => [...document.querySelectorAll(".gx-main *")].filter((e) => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX === "visible" && e.clientWidth > 0).length);
    check(`${id} no sideways overflow`, overflow === 0, `${overflow} elements`);
    await page.screenshot({ path: path.join(SHOTS, `${id}.png`) });
  }
  await page.goto(`${BASE}?fixture=setup`);
  await page.waitForTimeout(1500);
  const cards = await page.evaluate(() => document.body.innerText.match(new RegExp(`Mock ${window.CSC_EXAM_VERSIONS.length}\\b`, "g"))?.length || 0);
  check("setup lists the newest mock", cards > 0);
  await page.screenshot({ path: path.join(SHOTS, "setup.png"), fullPage: true });
  check("no page errors", !errors.length, errors.slice(0, 3).join(" | "));
  console.log(`passed ${passed.length}, failed ${failed.length}`);
  edge.kill(); server.close();
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error("STOPPED", e.message.slice(0, 500)); process.exit(1); });

// Full UI/UX audit capture: every fixture at PC (1536x736) and phone (390x844), full page, in headless Edge (muted).
//   node qa/2026-12-11-audit/capture.cjs        screenshots: qa/2026-12-11-audit/shots (not committed)
const path = require("path"), fs = require("fs"), http = require("http"), os = require("os"), cp = require("child_process");
const { chromium } = require(path.join(process.env.LOCALAPPDATA, "csc-reviewer/qa-deps/node_modules/playwright"));
const APP = path.join(__dirname, "../../app");
const SHOTS = path.join(__dirname, "shots");
fs.mkdirSync(SHOTS, { recursive: true });
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".mp3": "audio/mpeg" };
const server = http.createServer((req, res) => {
  const file = path.join(APP, decodeURIComponent(req.url.split("?")[0]));
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
  res.end(fs.readFileSync(file));
}).listen(0);
const BASE = `http://127.0.0.1:${server.address().port}/index.html`;
const src = fs.readFileSync(path.join(APP, "app.js"), "utf8");
const block = src.slice(src.indexOf("const FIXTURE_STATES = new Set(["), src.indexOf("]);", src.indexOf("const FIXTURE_STATES")));
// node capture.cjs [fixture ...] captures only those; no names captures every fixture.
const ALL = [...block.matchAll(/"([a-z0-9-]+)"/g)].map((m) => m[1]);
const FIXTURES = process.argv.length > 2 ? process.argv.slice(2).filter((name) => ALL.includes(name)) : ALL;
const VIEWS = { d: { width: 1536, height: 736 }, m: { width: 390, height: 844 } };

(async () => {
  const port = 9400 + Math.floor(Math.random() * 400);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "csc-audit-"));
  cp.spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--mute-audio", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
  // The spawned msedge.exe hands off to another process and exits, so kill() leaves the browser running; kill by profile folder.
  const stopEdge = () => { try { cp.execFileSync("powershell", ["-NoProfile", "-Command", `Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like '*${path.basename(profile)}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`], { stdio: "ignore" }); } catch {} };
  process.on("exit", stopEdge);
  let browser;
  for (let i = 0; i < 60 && !browser; i += 1) { try { browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); } catch { await new Promise((r) => setTimeout(r, 250)); } }
  const report = [];
  try {
    for (const [tag, viewport] of Object.entries(VIEWS)) {
      const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: tag === "m", hasTouch: tag === "m", reducedMotion: "reduce" });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      for (const name of FIXTURES) {
        errors.length = 0;
        await page.goto(`${BASE}?fixture=${name}`, { waitUntil: "load" });
        await page.waitForTimeout(900);
        const info = await page.evaluate(() => ({
          sideways: document.documentElement.scrollWidth > innerWidth + 1,
          height: document.documentElement.scrollHeight,
          view: document.querySelector("#app")?.firstElementChild?.className || ""
        }));
        // A full-page shot can hang on endless animation; fall back to the viewport, then give up on that screen.
        let shot = "full";
        try { await page.screenshot({ path: path.join(SHOTS, `${tag}-${name}.png`), fullPage: true, timeout: 8000 }); }
        catch { shot = "viewport"; try { await page.screenshot({ path: path.join(SHOTS, `${tag}-${name}.png`), timeout: 8000 }); } catch { shot = "failed"; } }
        report.push({ tag, name, shot, ...info, errors: [...errors] });
      }
      await context.close();
    }
  } finally {
    // Closing over CDP shuts Edge itself; browser.close() on a CDP connection only disconnects.
    await browser.newBrowserCDPSession().then((session) => session.send("Browser.close")).catch(() => {});
    stopEdge();
    server.close();
  }
  fs.writeFileSync(path.join(SHOTS, "report.json"), JSON.stringify(report, null, 1));
  console.log(`captured ${report.length}; sideways: ${report.filter((r) => r.sideways).map((r) => r.tag + "-" + r.name).join(", ") || "none"}; errors: ${report.filter((r) => r.errors.length).map((r) => r.tag + "-" + r.name).join(", ") || "none"}`);
})();

// Serves app/ and starts headless Microsoft Edge over CDP (chromium.launch with the msedge channel no longer works here).
const path = require("path"), fs = require("fs"), http = require("http"), cp = require("child_process");
const { chromium } = require(path.join(process.env.LOCALAPPDATA, "csc-reviewer/qa-deps/node_modules/playwright"));
const APP = path.join(__dirname, "../app");
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png" };

module.exports = async function start(args = []) {
  const server = http.createServer((req, res) => {
    const file = path.join(APP, decodeURIComponent(req.url.split("?")[0]));
    if (!file.startsWith(APP) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": file.includes("question-bank") ? "max-age=600" : "no-store" });
    res.end(fs.readFileSync(file));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const profile = require("./qa-profile.cjs")();
  const edge = cp.spawn(EDGE, ["--headless=new", "--mute-audio", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", ...args, "about:blank"], { stdio: "ignore" });
  process.on("exit", () => edge.kill());
  // Edge hands over to a second process, so killing the first one leaves it running: ask the browser itself to close.
  const stop = async (code) => {
    if (browser) await browser.newBrowserCDPSession().then((cdp) => cdp.send("Browser.close")).catch(() => {});
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* the next run clears it */ }
    process.exit(code);
  };
  setTimeout(() => { console.error("QA run took longer than 110 seconds; stopped."); stop(1); }, 110000).unref();
  let browser;
  for (let i = 0; i < 60 && !browser; i += 1) {
    try {
      const port = fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n")[0];
      browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
    } catch { await new Promise((resolve) => setTimeout(resolve, 250)); }
  }
  if (!browser) throw new Error("Microsoft Edge did not start.");
  return { browser, base: `http://127.0.0.1:${server.address().port}/index.html`, stop };
};

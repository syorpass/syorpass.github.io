// The real admin page on made-up people, to try by hand: node qa/2026-12-25-admin-page/demo.cjs [port]
// Then http://127.0.0.1:4191/admin.html. "Google" signs you in at once and the phone code is always 246810.
const http = require("http"), fs = require("fs"), path = require("path");
const { start } = require("../../scripts/qa-supabase.cjs"), seed = require("./seed.cjs");
const APP = path.join(__dirname, "../../app"), PORT = Number(process.argv[2] || 4191);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png" };
(async () => {
  const fake = await start();
  await seed(fake, { evil: false });
  fake.google = seed.ids.ADMIN;
  http.createServer((req, res) => {
    const at = decodeURIComponent(req.url.split("?")[0]);
    if (/^\/(auth|rest)\/v1\//.test(at)) {
      const parts = [];
      req.on("data", (part) => parts.push(part)).on("end", () => fake.handle({
        request: () => ({ method: () => req.method, url: () => `http://${req.headers.host}${req.url}`, headers: () => req.headers, postData: () => Buffer.concat(parts).toString() }),
        fulfill: ({ status, headers, body }) => { res.writeHead(status, headers); res.end(body); }, abort: () => res.destroy()
      }).catch((error) => { console.error(error); res.destroy(); }));
      return;
    }
    if (at.endsWith("/supabase-config.js")) { res.writeHead(200, { "content-type": "text/javascript" }); return res.end("window.CSC_SUPABASE_CONFIG = { url: location.origin, publishableKey: 'demo' };"); }
    const file = path.join(APP, at === "/" ? "admin.html" : at);
    if (!file.startsWith(APP) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store", "last-modified": fs.statSync(file).mtime.toUTCString() });
    res.end(fs.readFileSync(file));
  }).listen(PORT, "127.0.0.1", () => console.log(`http://127.0.0.1:${PORT}/admin.html`));
})();

// node look.cjs <id> <t,t,…>  -> sheets/look.png, those moments large
const path = require("path"); const start = require("../../scripts/qa-edge.cjs");
(async () => {
  const [id, times] = process.argv.slice(2); const { browser, base, stop } = await start();
  const page = await (await browser.newContext({ viewport: { width: 1460, height: Math.ceil(times.split(",").length / 2) * 286 } })).newPage();
  await page.route(/blank\.html/, (route) => route.fulfill({ contentType: "text/html", body: "<body style='margin:0;background:#24324f'></body>" }));
  await page.goto(base.replace("index.html", "blank.html")); await page.addScriptTag({ url: "frames.js" });
  await page.evaluate(async ([id, times]) => { await CSC_FRAMES.ready(id); for (const t of times) { const c = document.createElement("canvas"); c.style.cssText = "width:720px;margin:0 5px 5px;vertical-align:top"; document.body.append(c); CSC_FRAMES.paint(c, 720, id, t); } }, [id, times.split(",").map(Number)]);
  await page.screenshot({ path: path.join(__dirname, "sheets/look.png") }); await stop(0);
})().catch((error) => { console.error(error); process.exit(1); });

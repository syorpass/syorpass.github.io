// node shoot.cjs stills          -> app/assets/locker/<art>.webp, the still picture of every live banner (540 x 208)
// node shoot.cjs sheet <ids|all> -> sheets/<id>.png, 24 moments of the loop; the ring shows what your avatar covers on the Me page
const fs = require("fs"), path = require("path");
const start = require("../../scripts/qa-edge.cjs");
const STILL = { "study-notes": .27, "kopi-break": .35, "tricycle-commute": .37, "rainy-day-review": .57, "summer-break": .215, "pasado-party": .8 };
const ART = { "study-notes": "banner-notes", "kopi-break": "banner-kopi", "tricycle-commute": "banner-tricycle", "rainy-day-review": "banner-rain", "summer-break": "banner-summer", "pasado-party": "banner-pasado" };

(async () => {
  const [mode, ids = "all"] = process.argv.slice(2);
  const { browser, base, stop } = await start();
  const page = await (await browser.newContext({ viewport: { width: 1480, height: 960 } })).newPage();
  page.on("pageerror", (error) => { console.error(error.message); stop(1); });
  await page.route(/blank\.html/, (route) => route.fulfill({ contentType: "text/html", body: "<body style='margin:0;background:#24324f'></body>" }));
  await page.goto(base.replace("index.html", "blank.html"));
  await page.addScriptTag({ url: "frames.js" });
  for (const id of ids === "all" ? await page.evaluate(() => Object.keys(CSC_FRAMES.BANNERS)) : ids.split(",")) {
    if (mode === "stills") {
      const data = await page.evaluate(async ([id, t]) => { await CSC_FRAMES.ready(id); const canvas = document.createElement("canvas"); CSC_FRAMES.paint(canvas, 540, id, t); return canvas.toDataURL("image/webp", .86); }, [id, STILL[id]]);
      fs.writeFileSync(path.join(__dirname, `../../app/assets/locker/${ART[id]}.webp`), Buffer.from(data.split(",")[1], "base64"));
    } else {
      await page.evaluate(async (id) => {
        await CSC_FRAMES.ready(id);
        document.body.innerHTML = `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px 6px">${Array.from({ length: 24 }, (_, i) => `<div style="position:relative;overflow:hidden;height:154px"><canvas style="width:100%"></canvas><b style="position:absolute;left:4px;top:2px;color:#fff;font:12px sans-serif">${(i / 24).toFixed(2)}</b><i style="position:absolute;left:36%;top:62%;width:28%;aspect-ratio:1;border-radius:50%;outline:20px solid rgba(20,30,50,.45);background:rgba(62,224,168,.5)"></i></div>`).join("")}</div>`;
        document.querySelectorAll("canvas").forEach((canvas, i) => CSC_FRAMES.paint(canvas, 480, id, i / 24));
      }, id);
      fs.mkdirSync(path.join(__dirname, "sheets"), { recursive: true });
      await page.screenshot({ path: path.join(__dirname, `sheets/${id}.png`) });
    }
  }
  await stop(0);
})().catch((error) => { console.error(error); process.exit(1); });

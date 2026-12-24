// node shoot.cjs stills          -> app/assets/frames/<id>.webp, the still picture of every border (480 px)
// node shoot.cjs sheet <ids|all> -> sheets/<id>.png, 24 moments of the loop over an avatar on navy
const fs = require("fs"), path = require("path");
const start = require("../../scripts/qa-edge.cjs");
const STILL = { "starter-ring": .36, "frost-ring": .5, breezy: .36, "spark-ring": .58, inferno: .3, tidal: .1, "time-bender": .42, "rainbow-road": .34, "perfect-100": .8 };
const FACE = { "starter-ring": "challenge/chick", "frost-ring": "challenge/hamster", breezy: "challenge/cat", "spark-ring": "locker/phoenix", inferno: "locker/brain", tidal: "challenge/fox", "time-bender": "locker/sloth", "rainbow-road": "locker/carabao", "perfect-100": "challenge/owl" };

(async () => {
  const [mode, ids = "all"] = process.argv.slice(2);
  const { browser, base, stop } = await start();
  const page = await (await browser.newContext({ viewport: { width: 1500, height: 1000 } })).newPage();
  page.on("pageerror", (error) => { console.error(error.message); stop(1); });
  await page.route(/blank\.html/, (route) => route.fulfill({ contentType: "text/html", body: "<body style='margin:0;background:#24324f'></body>" }));
  await page.goto(base.replace("index.html", "blank.html"));
  await page.addScriptTag({ url: "frames.js" });
  for (const id of ids === "all" ? Object.keys(STILL) : ids.split(",")) {
    if (mode === "stills") {
      const data = await page.evaluate(async ([id, t]) => {
        await CSC_FRAMES.ready(id);
        const big = document.createElement("canvas"), small = document.createElement("canvas"); small.width = small.height = 480;
        CSC_FRAMES.paint(big, 960, id, t);
        const c = small.getContext("2d"); c.imageSmoothingQuality = "high"; c.drawImage(big, 0, 0, 480, 480);
        return small.toDataURL("image/webp", .82);
      }, [id, STILL[id]]);
      fs.writeFileSync(path.join(__dirname, `../../app/assets/frames/${id}.webp`), Buffer.from(data.split(",")[1], "base64"));
    } else {
      await page.evaluate(async ([id, face]) => {
        await CSC_FRAMES.ready(id);
        document.body.innerHTML = `<div style="display:grid;grid-template-columns:repeat(6,1fr)">${Array.from({ length: 24 }, (_, i) => `<div style="position:relative;width:250px;height:250px;color:#9fb0d0;font:12px sans-serif">${(i / 24).toFixed(2)}<i style="position:absolute;left:28.4%;top:28.4%;width:43.2%;height:43.2%;border-radius:50%;background:#3ee0a8;overflow:hidden"><img src="assets/${face}.webp" style="position:absolute;left:-3%;bottom:-5%;width:106%"></i><canvas style="position:absolute;inset:0;width:250px;height:250px"></canvas></div>`).join("")}</div>`;
        document.querySelectorAll("canvas").forEach((canvas, i) => CSC_FRAMES.paint(canvas, 500, id, i / 24));
        await Promise.all([...document.images].map((image) => image.decode()));
      }, [id, FACE[id]]);
      fs.mkdirSync(path.join(__dirname, "sheets"), { recursive: true });
      await page.screenshot({ path: path.join(__dirname, `sheets/${id}.png`) });
    }
  }
  await stop(0);
})().catch((error) => { console.error(error); process.exit(1); });

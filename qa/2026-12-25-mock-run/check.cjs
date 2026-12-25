// The mock replay in the real app: node qa/2026-12-25-mock-run/check.cjs [folder for photos]
const start = require("../../scripts/qa-edge.cjs");
const out = process.argv[2];
(async () => {
  const s = await start();
  let bad = 0;
  const ok = (name, pass, more = "") => { if (!pass) bad += 1; console.log(`${pass ? "ok  " : "FAIL"} ${name} ${pass ? "" : more}`); };
  const open = async (label, width, height, fixture, options = {}) => {
    const context = await s.browser.newContext({ viewport: { width, height }, ...options });
    const page = await context.newPage();
    page.on("pageerror", (error) => ok(`${label}: no errors`, false, error.message));
    await page.goto(`${s.base}?fixture=${fixture}`);
    await page.waitForSelector(".gx-result-hero");
    return page;
  };
  const shot = (page, name, fullPage) => out && page.screenshot({ path: `${out}/${name}.png`, fullPage });
  const read = (page) => page.evaluate(() => ({ off: document.querySelectorAll(".mr-row .is-off").length, right: document.querySelector("[data-mr-right]").textContent, clock: document.querySelector("[data-mr-clock]").textContent, button: document.querySelector(".mr-play").textContent, waiting: document.querySelectorAll(".is-waiting").length, wide: document.documentElement.scrollWidth - innerWidth }));
  // How far the runner is from being hidden by the bottom bar or the screen's edge.
  const hidden = (page) => page.evaluate(() => { const me = document.querySelector(".mr-me").getBoundingClientRect(); const bar = [...document.querySelectorAll("nav")].map((nav) => nav.getBoundingClientRect()).filter((box) => box.top > innerHeight / 2 && box.height)[0]; return Math.round(me.bottom - (bar ? bar.top : innerHeight)); });
  const jobs = [["phone", 390, 844], ["small phone", 320, 640], ["pc", 1366, 768]].map(async ([label, width, height]) => {
    const page = await open(label, width, height, "results");
    const before = await read(page);
    ok(`${label}: finished run first, no autoplay on an old mock`, before.off === 0 && before.button === "Watch the run" && before.wide <= 0, JSON.stringify(before));
    await page.evaluate(() => { window.fresh = document.querySelector(".mr").outerHTML; });
    await page.click(".mr-play");
    await page.waitForTimeout(7000);
    const mid = await read(page);
    ok(`${label}: half way`, mid.off > 40 && mid.off < 130 && mid.waiting >= 3 && mid.button === "Skip", JSON.stringify(mid));
    await shot(page, `${label}-mid`);
    if (label === "pc") { // a redraw while it plays (a toast closing, say) must not stop it
      await page.click("[data-chx-sound]");
      await page.evaluate(() => { document.querySelector(".mr").outerHTML = window.fresh; });
      await page.waitForTimeout(600);
      const redrawn = await read(page);
      ok("pc: survives a redraw", redrawn.off < mid.off && redrawn.button === "Skip", JSON.stringify(redrawn));
    }
    await page.waitForTimeout(label === "pc" ? 5400 : 6000);
    if (label !== "pc") { const under = await hidden(page); ok(`${label}: the runner stays in view near the end`, under <= 0, String(under)); await shot(page, `${label}-late`); }
    await page.waitForFunction(() => document.querySelector(".mr-play").textContent === "Watch again", null, { timeout: 15000 });
    await page.waitForTimeout(2300);
    const end = await read(page);
    ok(`${label}: ends on the saved result`, end.off === 0 && end.waiting === 0 && end.right === before.right && end.clock === before.clock, JSON.stringify({ before, end }));
    await shot(page, `${label}-end`, true);
    await page.click(".mr-play");
    await page.waitForTimeout(1500);
    await page.click(".mr-play");
    const skipped = await read(page);
    ok(`${label}: skip shows it all`, skipped.off === 0 && skipped.waiting === 0 && skipped.right === before.right, JSON.stringify(skipped));
  });
  jobs.push((async () => {
    const page = await open("leave", 390, 844, "results");
    await page.setViewportSize({ width: 390, height: 2900 });
    await page.waitForTimeout(1500);
    await shot(page, "whole-phone");
    await page.setViewportSize({ width: 1366, height: 2000 });
    await page.waitForTimeout(400);
    await shot(page, "whole-pc");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click(".mr-play");
    await page.waitForTimeout(1500);
    await page.click('[data-action="review-answers"]');
    await page.waitForTimeout(1500);
    ok("leave: Review opens and the run stops", await page.evaluate(() => !document.querySelector(".mr") && !!document.querySelector(".gx-review-main")));
  })());
  jobs.push((async () => {
    const page = await open("practice", 390, 844, "results-practice");
    ok("practice sets have no run", !(await page.$(".mr")));
    const calm = await open("reduced motion", 390, 844, "results", { reducedMotion: "reduce" });
    await calm.click(".mr-play");
    await calm.waitForTimeout(1500);
    ok("reduced motion: tiles do not pop", await calm.evaluate(() => document.querySelector(".mr-row i:not(.is-off)") && document.getAnimations().filter((one) => /^mr-/.test(one.animationName)).length === 0));
    const fail = await open("fail", 390, 844, "results-fail");
    await shot(fail, "fail", true);
    ok("a failed mock has no cup", !(await fail.$(".mr-win.is-cup")));
  })());
  jobs.push((async () => { // what comes out of the speaker
    const page = await open("sound", 390, 844, "results");
    await page.evaluate(() => {
      const Band = window.CSC_CHALLENGE_FX.Band.prototype, wake = Band.wake, fx = Band.fx;
      window.heard = { peak: 0, quiet: 0, names: {} };
      Band.fx = function (name, n) { window.heard.names[name] = (window.heard.names[name] || 0) + 1; return fx.call(this, name, n); };
      Band.wake = function () {
        wake.call(this);
        if (window.band) return;
        window.band = this;
        const ear = this.ctx.createAnalyser(), wave = new Float32Array(ear.fftSize = 2048);
        this.out.connect(ear);
        setInterval(() => { ear.getFloatTimeDomainData(wave); window.now = Math.max(...wave.map(Math.abs)); window.heard.peak = Math.max(window.heard.peak, window.now); }, 30);
      };
    });
    await page.click(".mr-play");
    await page.waitForTimeout(8000);
    const during = await page.evaluate(() => ({ mood: window.band.mood, ...window.heard }));
    ok("sound: the run tune and the steps are heard, without distortion", during.mood === "run" && during.peak > .05 && during.peak < 1 && during.names.step > 50 && during.names.miss > 0, JSON.stringify(during));
    console.log(`     loudest moment ${during.peak.toFixed(2)} of 1`);
    await page.click("[data-chx-sound]");
    await page.waitForTimeout(1200);
    ok("sound: the sound button silences it", await page.evaluate(() => window.now < .002), String(await page.evaluate(() => window.now)));
    await page.click("[data-chx-sound]");
    await page.waitForFunction(() => document.querySelector(".mr-play").textContent === "Watch again", null, { timeout: 15000 });
    await page.waitForTimeout(500);
    const after = await page.evaluate(() => ({ mood: window.band.mood, ...window.heard }));
    ok("sound: the music stops at the finish and the ending plays", after.mood === null && (after.names.done || after.names.good) && after.peak < 1, JSON.stringify(after));
  })());
  jobs.push((async () => { // a mock handed in a minute ago plays by itself, once its road is on screen
    const context = await s.browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date("2026-07-04T08:55:00Z"));
    await page.goto(`${s.base}?fixture=results`);
    await page.waitForSelector(".mr-road");
    await page.waitForTimeout(2500);
    ok("fresh mock: waits until the road is on screen", (await read(page)).button === "Watch the run");
    await page.evaluate(() => document.querySelector(".mr-run").scrollIntoView());
    await page.waitForTimeout(2600);
    ok("fresh mock: then plays by itself", (await read(page)).button === "Skip");
  })());
  await Promise.all(jobs);
  await s.stop(bad ? 1 : 0);
})();

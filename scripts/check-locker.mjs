// Locker unlock rules (app/locker.js): every item has art that exists, and each feat unlocks only at its threshold.
import assert from "node:assert";
import fs from "node:fs";
import vm from "node:vm";

const context = vm.createContext({});
vm.runInContext(fs.readFileSync(new URL("../app/locker.js", import.meta.url), "utf8"), context);
const { ITEMS, STARTER, longestRun, unlocked, wearing } = context.CSC_LOCKER;

const empty = { quickDone: 0, practice90of20: false, bigWins: 0, right: 0, mocksDone: 0, bestRun: 0, answered: 0, mockBest: 0, passSpare: 0, comeback: false, practiceDone: 0, fastRun: 0, wins: 0, timeBender: false, rainbow: false, perfectQuick: 0, challengesDone: 0, fixes: 0, mocksPassed: 0 };
assert.equal(new Set(ITEMS.map((item) => item.id)).size, ITEMS.length, "ids are unique");
assert.deepEqual([...unlocked(empty)].sort(), Object.values(STARTER).sort(), "a new player has only the starters");
for (const item of ITEMS) if (item.art) assert.ok(fs.existsSync(new URL(`../app/assets/${item.art}.webp`, import.meta.url)), `${item.id} art ${item.art}`);
// Every border has its own live drawing, and every cut-out that drawing needs exists.
const page = vm.createContext({ window: {} });
vm.runInContext(fs.readFileSync(new URL("../app/frames.js", import.meta.url), "utf8"), page);
const { BORDERS, BANNERS } = page.window.CSC_FRAMES;
assert.deepEqual(Object.keys(BORDERS).sort(), [...ITEMS].filter((item) => item.kind === "border").map((item) => item.id).sort());
for (const id of Object.keys(BANNERS)) assert.equal(ITEMS.find((item) => item.id === id)?.kind, "banner", `${id} is a banner`);
for (const [id, border] of Object.entries({ ...BORDERS, ...BANNERS })) for (const part of border.parts) assert.ok(fs.existsSync(new URL(`../app/assets/frames/parts/${part}.webp`, import.meta.url)), `${id} part ${part}`);
// A drawing that uses a cut-out it never asked for cannot draw, and stops the ones after it.
for (const [id, { draw, parts }] of Object.entries({ ...BORDERS, ...BANNERS })) for (const [, part] of String(draw).matchAll(/\bP\.(\w+)/g)) assert.ok(parts.includes(part), `${id} draws ${part} without loading it`);
assert.equal(ITEMS.filter((item) => item.kind === "avatar").length, 12);
assert.equal(ITEMS.filter((item) => item.kind === "border").length, 9);
assert.equal(ITEMS.filter((item) => item.kind === "banner").length, 6);

const has = (stats, id) => unlocked({ ...empty, ...stats }).has(id);
assert.ok(!has({ quickDone: 14 }, "kopi-kat") && has({ quickDone: 15 }, "kopi-kat"));
assert.ok(!has({ right: 299 }, "cram-hamster") && has({ right: 300 }, "cram-hamster"));
assert.ok(has({ bestRun: 10 }, "frost-ring") && !has({ bestRun: 10 }, "inferno") && has({ bestRun: 20 }, "inferno"));
assert.ok(has({ passSpare: 1800 }, "mind-blown") && !has({ passSpare: 1799 }, "mind-blown"));
assert.ok(has({ mocksPassed: 1 }, "pasado-party"));

assert.equal(longestRun([true, true, false, true, true, true]), 3);
assert.equal(longestRun([]), 0);
// A saved item that is not unlocked falls back to the starter; an unlocked one is kept.
const open = unlocked({ ...empty, quickDone: 15 });
assert.deepEqual({ ...wearing({ avatar: "kopi-kat", border: "inferno", banner: "nope" }, open) }, { avatar: "kopi-kat", border: "starter-ring", banner: "study-notes" });
assert.deepEqual({ ...wearing(null, open) }, { ...STARTER });
console.log("locker: all checks passed");

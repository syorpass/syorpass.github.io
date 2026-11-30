// XP and level rules from docs/Redesign_Plan.md.
import assert from "node:assert";
import fs from "node:fs";
import vm from "node:vm";

const context = vm.createContext({});
vm.runInContext(fs.readFileSync(new URL("../app/progression.js", import.meta.url), "utf8"), context);
const { practice, fix, exam, challenge, cost, level } = context.CSC_XP;

assert.equal(practice([]), 0);
assert.equal(practice([true, false, true]), 20);
// The 5th right in a row and every one after it earn +5.
assert.equal(practice([true, true, true, true, true, true]), 60 + 10);
assert.equal(practice([true, true, true, true, false, true, true, true, true, true]), 90 + 5);
assert.equal(fix(7), 105);
assert.equal(fix(0), 0);
assert.equal(exam(170, true), 340 + 300 + 500);
assert.equal(exam(100, false), 200 + 300);
assert.equal(challenge(8, true), 80 + 50 + 100);
assert.equal(challenge(0, false), 50);

assert.equal(cost(1), 150);
assert.deepEqual({ ...level(0) }, { level: 1, title: "Rookie Reviewer", into: 0, need: 150 });
assert.equal(level(149).level, 1);
assert.equal(level(150).level, 2);
assert.equal(level(150).into, 0);
assert.equal(level(150 + 200).level, 3);
// Titles change at levels 5, 10, 15 and 20.
const xpFor = (target) => Array.from({ length: target - 1 }, (_, index) => cost(index + 1)).reduce((sum, value) => sum + value, 0);
assert.equal(level(xpFor(4)).title, "Rookie Reviewer");
assert.equal(level(xpFor(5)).title, "Steady Studier");
assert.equal(level(xpFor(10)).title, "Exam Ready");
assert.equal(level(xpFor(15)).title, "Section Slayer");
assert.equal(level(xpFor(20)).title, "Topnotcher");
assert.equal(level(xpFor(60)).title, "Topnotcher");
console.log("progression: all checks passed");

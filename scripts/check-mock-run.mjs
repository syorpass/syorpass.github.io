// The records behind a finished mock: right answers first, and a time only counts at 8 in 10 right (app/mock-run.js).
import assert from "node:assert";
import fs from "node:fs";
import vm from "node:vm";

const window = {};
vm.runInContext(fs.readFileSync(new URL("../app/mock-run.js", import.meta.url), "utf8"), vm.createContext({ window }));
const { study, html } = window.CSC_MOCK_RUN;
const plain = (value) => JSON.parse(JSON.stringify(value));

const SECTIONS = [["General Information", 20], ["Verbal Ability", 80], ["Numerical Ability", 120], ["Analytical Ability", 170]];
const run = (right, seconds = () => 60, label = "Mock 1") => {
  const answers = Array.from({ length: 170 }, (_, index) => ({ right: right(index), seconds: seconds(index), section: SECTIONS.find(([, end]) => index < end)[0] }));
  return { answers, elapsed: answers.reduce((sum, answer) => sum + answer.seconds, 0) || 9000, label, passed: answers.filter((answer) => answer.right).length >= 136 };
};
const find = (data, title) => plain([...data.records, ...data.speed].find((item) => item.title.startsWith(title)) || null);

// The first mock: everything is a first record, nothing is compared.
const first = study(run((index) => index < 140), []);
assert.equal(first.best, null);
assert.equal(first.pass, 136);
assert.ok([...first.records, ...first.speed].every((item) => item.state === "first"));
assert.match(html(first), /Your first mock is in!/);
assert.deepEqual([find(first, "Longest").value, find(first, "Longest").note], ["140", "Questions 1 to 140"]);

// A better score is a record even when it is slower; the time is not.
const better = study(run((index) => index < 150, () => 65), [run((index) => index < 140)]);
assert.deepEqual([find(better, "Best score").state, find(better, "Best score").best, find(better, "Fastest full").state], ["new", "140/170", ""]);
assert.match(html(better), /Best score yet!.*150 right, 10 more/s);
assert.equal(plain(better.sections)["Analytical Ability"], 10);

// Rushing with wrong answers sets no speed record, and a failed mock has no full-mock time.
const rushed = study(run((index) => index % 2 === 0, () => 5), [run(() => true)]);
assert.equal(rushed.speed.length, 0);
assert.match(html(rushed), /Your best still stands/);

// The fastest 10 need 8 right: the quicker stretch at 21-30 has 6, the one at 101-110 has 8.
const quick = study(run((index) => ![22, 23, 24, 25, 100, 101].includes(index), (index) => (index >= 20 && index < 30 ? 5 : index >= 100 && index < 110 ? 20 : 60)), []);
assert.equal(find(quick, "Fastest 10").note, "Questions 101 to 110");

// A paper mock saves no time per question: no row times and no fastest 10, but its total still counts.
const paper = study(run(() => true, () => 0), []);
assert.deepEqual([paper.timed, find(paper, "Fastest 10"), find(paper, "Fastest full").value], [false, null, "2:30:00"]);
assert.ok(html(paper).includes("saves only its total time"), "a paper mock says why it has no speed detail");

// The same score again is matched, not beaten; nothing right at all still draws.
assert.equal(find(study(run((index) => index < 140), [run((index) => index < 140)]), "Best score").state, "tie");
const none = study(run(() => false), []);
assert.equal(find(none, "Longest"), null);
assert.ok(!/NaN|undefined|null/.test(html(none)), "a mock with nothing right still draws");
assert.equal(study(run(() => true), Array.from({ length: 9 }, () => run(() => true))).trend.length, 6);
console.log("mock run: records, speed rule, paper and first mock ok");

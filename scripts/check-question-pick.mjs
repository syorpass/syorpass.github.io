// No repeated word or near-copy inside one challenge or practice set, drawn from the real question bank.
import assert from "node:assert";
import fs from "node:fs";
import vm from "node:vm";

const bank = new URL("../app/question-bank/", import.meta.url);
const window = { CSC_EXAM_VERSIONS: [] };
window.window = window;
const context = vm.createContext(window);
const files = ["manifest.js", ...fs.readdirSync(bank).filter((name) => /^version-/.test(name)).sort()];
for (const file of files) vm.runInContext(fs.readFileSync(new URL(file, bank), "utf8"), context);
vm.runInContext(fs.readFileSync(new URL("../app/question-pick.js", import.meta.url), "utf8"), context);
const { distinct, similar, word } = window.CSC_PICK;
const all = window.CSC_EXAM_VERSIONS.flatMap((version) => version.questions);
const byId = new Map(all.map((question) => [question.id, question]));
assert.equal(all.length, 3400);

const shuffle = (list) => list.map((item) => [Math.random(), item]).sort((a, b) => a[0] - b[0]).map((pair) => pair[1]);
const repeats = (list) => list.reduce((total, question, index) => total + list.slice(index + 1).filter((other) => similar(question, other)).length, 0);

// The case a player reported, in six mocks.
const obsolete = ["v01-q024", "v02-q024", "v07-q024", "v10-q023", "v13-q023", "v15-q022"].map((id) => byId.get(id));
for (const a of obsolete) for (const b of obsolete) assert.ok(similar(a, b), `${a.id} and ${b.id} ask the same word`);
// "The obsolete rule was ABROGATED" asks about another word.
assert.ok(!similar(byId.get("v04-q025"), byId.get("v01-q024")));
const words = all.filter((question) => question.cscSkill === "Word meaning");
assert.ok(words.every(word), `no word found in ${words.filter((question) => !word(question)).map((question) => question.id)}`);

const groups = {
  "word meaning, 15": [["Word meaning"], 15],
  "default challenge, 10": [["Word meaning", "Word analogy", "Number sequence"], 10],
  "General Information, 15": [["Philippine Constitution", "RA 6713 / Code of Conduct", "Environment management and protection", "Peace and human rights"], 15],
  "Verbal practice, 40": [["Word meaning", "Sentence completion", "Error recognition", "Sentence structure", "Paragraph organization", "Reading comprehension"], 40],
  "Numerical practice, 40": [["Basic operations", "Number sequence", "Word problems"], 40],
  "Analytical practice, 40": [["Word analogy", "Symbolic logic / abstract reasoning", "Identifying assumptions and drawing conclusions", "Data interpretation"], 40]
};
for (const [name, [skills, count]] of Object.entries(groups)) {
  const pool = all.filter((question) => skills.includes(question.cscSkill));
  let before = 0;
  for (let run = 0; run < 400; run += 1) {
    const order = shuffle(pool);
    before += repeats(order.slice(0, count)) > 0;
    const set = distinct(order, count);
    assert.equal(set.length, count);
    assert.equal(new Set(set.map((question) => question.id)).size, count);
    assert.equal(repeats(set), 0, `${name}: ${set.map((question) => question.id)}`);
  }
  console.log(`ok   ${name}: sets with a repeat before ${Math.round(before / 4)}%, now 0%`);
}
// Too few different questions: the set is still full, and order is kept.
assert.deepEqual(distinct(obsolete, 3).map((question) => question.id), ["v01-q024", "v02-q024", "v07-q024"]);
assert.equal(distinct([], 5).length, 0);

const inMock = window.CSC_EXAM_VERSIONS.map((version) => [version.id, version.questions.flatMap((a, index) => version.questions.slice(index + 1).filter((b) => word(a) && word(a) === word(b)).map((b) => `${a.id}+${b.id}`))]).filter((row) => row[1].length);
console.log("same word twice inside one mock:", inMock.length ? JSON.stringify(inMock) : "none");

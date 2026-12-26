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
assert.equal(all.length, window.CSC_EXAM_VERSIONS.length * 170);

const shuffle = (list) => list.map((item) => [Math.random(), item]).sort((a, b) => a[0] - b[0]).map((pair) => pair[1]);
const repeats = (list) => list.reduce((total, question, index) => total + list.slice(index + 1).filter((other) => similar(question, other)).length, 0);

// The case a player reported: "obsolete" asked in different wording (the bank itself no longer repeats it).
const base = byId.get("v01-q024");
const obsolete = [
  base,
  { ...base, id: "x1", prompt: "The office retired an OBSOLETE machine after parts were no longer made. OBSOLETE means ____." },
  { ...base, id: "x2", prompt: "The obsolete form was replaced. Obsolete means _____.", choices: base.choices.map((choice) => ({ ...choice, text: `${choice.text}!` })) }
];
for (const a of obsolete) for (const b of obsolete) assert.ok(similar(a, b), `${a.id} and ${b.id} ask the same word`);
// "The obsolete rule was ABROGATED" asks about another word.
assert.ok(!similar({ ...base, id: "x3", prompt: "The obsolete filing rule was ABROGATED when the new regulation took effect. ABROGATED means ____.", choices: [{ id: "A", text: "quietly copied" }, { id: "B", text: "partly explained" }, { id: "C", text: "formally abolished" }, { id: "D", text: "strictly enforced" }] }, base));
const words = all.filter((question) => question.cscSkill === "Word meaning");
assert.ok(words.every(word), `no word found in ${words.filter((question) => !word(question)).map((question) => question.id)}`);
assert.equal(new Set(words.map(word)).size, words.length, "every word-meaning item tests its own word");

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
assert.deepEqual(distinct(obsolete, 3).map((question) => question.id), ["v01-q024", "x1", "x2"]);
assert.equal(distinct([], 5).length, 0);

// The short game questions (games-01.js): Quick Play and friends' rounds draw them, topic practice never does. Runs app.js's own chDraw.
vm.runInContext(fs.readFileSync(new URL("games-01.js", bank), "utf8"), context);
const source = fs.readFileSync(new URL("../app/app.js", import.meta.url), "utf8");
const cut = (from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));
Object.assign(context, { all, shuffle });
vm.runInContext(`(() => {
  const toArray = (value) => Array.isArray(value) ? value : [], app = {}, chState = () => ({ list: [] }), seededShuffle = shuffle;
  const questionBank = [...all, ...window.CSC_GAME_QUESTIONS];
  ${cut("const CH_SKILLS = [", "const CH_SECTIONS")}
  ${cut("function chShort", "async function chCreate")}
  window.chDraw = chDraw;
})()`, context);
const general = groups["General Information, 15"][0], drawn = { game: 0, topic: 0 };
for (let run = 0; run < 100; run += 1) {
  const count = (short) => window.chDraw(general, 20, short).ids.filter((id) => id.startsWith("g")).length;
  drawn.game += count(true);
  drawn.topic += count(false);
}
assert.ok(drawn.game > 1000 && drawn.topic === 0, `game questions drawn: ${JSON.stringify(drawn)}`);
console.log(`ok   game questions: ${Math.round(drawn.game / 20)}% of a General game round, none in topic practice`);

// A row of tiles shows its gap once, whether the question ends in "8, ____." or "8, ____?". Runs app.js's own gxQuestionBody.
vm.runInContext(`(() => {
  const escapeHtml = String, escapeAttr = String, gxGlyphs = String, gxToneStyle = String, gxFigure = String, gxOrdering = () => null, toArray = (value) => value || [];
  ${cut("function gxQuestionBody", "// Figure-series questions")}
  window.gxQuestionBody = gxQuestionBody;
})()`, context);
const rows = [...all, ...window.CSC_GAME_QUESTIONS].map((question) => [question.id, window.gxQuestionBody({ ...question, csc_skill: question.cscSkill }).html]).filter(([, html]) => html.includes("gx-seqrow"));
const odd = rows.filter(([, html]) => html.split("is-blank").length !== 2 || /gx-tile">[^<]*__/.test(html)).map(([id]) => id);
assert.ok(rows.length > 100 && !odd.length, `${odd.length} of ${rows.length} rows do not show exactly one gap: ${odd}`);
console.log(`ok   ${rows.length} rows of tiles, one gap in each`);

// Paragraph order: the right answer names every sentence once, so the answer screen can put them in order.
vm.runInContext(`(() => { ${cut("function gxOrderingParts", "// The sentences of a paragraph-order question")} window.gxOrderingParts = gxOrderingParts; })()`, context);
const paragraphs = all.filter((question) => question.cscSkill === "Paragraph organization");
const unordered = paragraphs.filter((question) => {
  const labels = window.gxOrderingParts(question.prompt)?.statements.map((statement) => statement.label) || [];
  const steps = question.choices.find((choice) => choice.id === question.correctChoice).text.split(/[^A-Z0-9]+/).filter(Boolean);
  return !labels.length || [...labels].sort().join() !== [...steps].sort().join();
}).map((question) => question.id);
assert.ok(paragraphs.length > 100 && !unordered.length, `answers that do not order every sentence: ${unordered}`);
console.log(`ok   ${paragraphs.length} paragraph questions, every sentence in the answer`);

const inMock = window.CSC_EXAM_VERSIONS.map((version) => [version.id, version.questions.flatMap((a, index) => version.questions.slice(index + 1).filter((b) => word(a) && word(a) === word(b)).map((b) => `${a.id}+${b.id}`))]).filter((row) => row[1].length);
console.log("same word twice inside one mock:", inMock.length ? JSON.stringify(inMock) : "none");

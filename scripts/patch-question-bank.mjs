// Applies hand-written edits to single bank items. It never writes content itself.
//
//   node scripts/patch-question-bank.mjs edits.json [--dry-run]
//   node scripts/patch-question-bank.mjs --self-check
//
// edits.json: { "v02-q143": { ...fields } }. Fields, all optional:
//   wrong        new wrong choices: [3 texts] in letter order, or { "B": "text" } for single letters
//   correct      new text of the right choice
//   answer       new answer letter (the choices are re-ordered around it)
//   prompt, explanation, subtopic, difficulty
//   seconds      expected seconds (items with a difficulty-based default ignore it)
//   provenance   { kind, sourceId, locator } or { kind, basis }
//
// Every edit is checked by reloading the whole bank: the listed fields must read back exactly
// as written, and nothing else in any mock may differ. If a check fails, nothing is saved.
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const bankDir = path.join(import.meta.dirname, "..", "app", "question-bank");
const FIELDS = ["wrong", "correct", "answer", "prompt", "explanation", "subtopic", "difficulty", "seconds", "provenance"];
const quote = (value) => JSON.stringify(value);

// Split source text on commas that are outside strings and brackets.
function splitTop(text) {
  const parts = [];
  let depth = 0;
  let string = "";
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (string) {
      if (char === "\\") i += 1;
      else if (char === string) string = "";
    } else if ("\"'`".includes(char)) string = char;
    else if ("([{".includes(char)) depth += 1;
    else if (")]}".includes(char)) depth -= 1;
    else if (char === "," && depth === 0) { parts.push(text.slice(start, i)); start = i + 1; }
  }
  assert.ok(depth === 0 && !string, "unbalanced item source");
  return [...parts, text.slice(start)];
}

function editLine(line, next, provenanceChanged) {
  const right = next.choices.find((choice) => choice.id === next.correctChoice).text;
  const wrong = next.choices.filter((choice) => choice.id !== next.correctChoice).map((choice) => choice.text);
  const object = line.match(/^(\s*\{)(id:.*)(\},?\s*)$/);
  if (object) {
    const values = { prompt: next.prompt, choices: null, correctChoice: next.correctChoice, explanation: next.explanation, subtopic: next.subtopic, difficulty: next.difficulty, expectedSeconds: next.expectedSeconds, provenance: null };
    const parts = splitTop(object[2]).map((part) => {
      const key = part.slice(0, part.indexOf(":")).trim();
      if (!(key in values)) return part;
      if (key === "choices") return `choices:[${next.choices.map((choice) => `{id:${quote(choice.id)},text:${quote(choice.text)}}`).join(",")}]`;
      if (key === "provenance") return provenanceChanged ? `provenance:${quote(next.provenance)}` : part;
      return `${key}:${quote(values[key])}`;
    });
    return object[1] + parts.join(",") + object[3];
  }
  const call = line.match(/^(\s*[\w.]+\()(.*)(\),?\s*)$/);
  assert.ok(call, "unknown item format");
  const args = splitTop(call[2]);
  const compactForm = /^\s*"[A-Z]{1,2}"$/.test(args[1]);
  // Q14(n, code, subtopic, prompt, ...) or I12(version, n, section, subtopic, skill, prompt, ...)
  const at = compactForm ? { subtopic: 2, prompt: 3 } : { subtopic: 3, prompt: 5 };
  const list = at.prompt + 1;
  if (args[list].trim().startsWith("[")) args[list] = quote(next.choices.map((choice) => choice.text));
  const shift = args[list].trim().startsWith("[") ? 1 : 2;
  if (shift === 2) { args[list] = quote(right); args[list + 1] = quote(wrong); }
  args[at.subtopic] = quote(next.subtopic);
  args[at.prompt] = quote(next.prompt);
  args[list + shift] = quote(next.correctChoice);
  args[list + shift + 1] = quote(next.explanation);
  args[list + shift + 2] = quote(next.difficulty);
  if (!compactForm) args[list + shift + 3] = quote(next.expectedSeconds);
  if (provenanceChanged) args[list + shift + (compactForm ? 3 : 4)] = quote(next.provenance);
  return call[1] + args.join(",") + call[3];
}

export function wanted(question, edit) {
  for (const key of Object.keys(edit)) assert.ok(FIELDS.includes(key), `${question.id}: unknown field ${key}`);
  const next = structuredClone(question);
  for (const key of ["prompt", "explanation", "subtopic", "difficulty", "provenance"]) if (key in edit) next[key] = edit[key];
  if ("seconds" in edit) next.expectedSeconds = edit.seconds;
  const letter = question.correctChoice;
  let right = question.choices.find((choice) => choice.id === letter).text;
  const wrong = question.choices.filter((choice) => choice.id !== letter);
  if (Array.isArray(edit.wrong)) {
    assert.equal(edit.wrong.length, 3, `${question.id}: needs 3 wrong choices`);
    wrong.forEach((choice, index) => { choice.text = edit.wrong[index]; });
  } else for (const [id, text] of Object.entries(edit.wrong || {})) {
    const choice = wrong.find((item) => item.id === id);
    assert.ok(choice, `${question.id}: ${id} is the right answer, not a wrong choice`);
    choice.text = text;
  }
  if ("correct" in edit) right = edit.correct;
  next.correctChoice = edit.answer || letter;
  const texts = wrong.map((choice) => choice.text);
  texts.splice("ABCD".indexOf(next.correctChoice), 0, right);
  next.choices = texts.map((text, index) => ({ id: "ABCD"[index], text }));
  assert.equal(new Set(texts.map((text) => text.trim().toLowerCase())).size, 4, `${question.id}: repeated choice`);
  return next;
}

const plain = (value) => JSON.parse(JSON.stringify(value));
function load(sources) {
  const context = vm.createContext({ window: {} });
  for (const [file, text] of sources) vm.runInContext(text, context, { filename: file });
  return plain(context.window.CSC_EXAM_VERSIONS);
}

export function patch(sources, edits) {
  const before = load(sources);
  const after = new Map(sources);
  const questions = new Map(before.flatMap((version) => version.questions).map((question) => [question.id, question]));
  const expected = structuredClone(before);
  for (const [id, edit] of Object.entries(edits)) {
    const question = questions.get(id);
    assert.ok(question, `${id}: no such item`);
    const next = wanted(question, edit);
    const file = `version-${id.slice(1, 3)}.js`;
    const lines = after.get(file).split("\n");
    const number = question.itemNumber;
    const hits = lines.flatMap((line, index) => (line.trimStart().startsWith(`{id:"${id}"`) || new RegExp(`^\\s*[A-Z]\\d+\\((${question.version},)?${number},"`).test(line)) ? [index] : []);
    assert.equal(hits.length, 1, `${id}: found on ${hits.length} lines`);
    try { lines[hits[0]] = editLine(lines[hits[0]], next, "provenance" in edit); } catch (error) { throw new Error(`${id}: ${error.message}`); }
    after.set(file, lines.join("\n"));
    const version = expected.find((item) => item.questions.some((candidate) => candidate.id === id));
    const slot = version.questions.findIndex((item) => item.id === id);
    if ("difficulty" in edit && !("seconds" in edit)) next.expectedSeconds = null;
    version.questions[slot] = next;
  }
  const result = load([...after]);
  expected.forEach((version, v) => version.questions.forEach((question, q) => {
    if (question.expectedSeconds === null) question.expectedSeconds = result[v].questions[q].expectedSeconds;
    assert.deepStrictEqual(result[v].questions[q], question, `${question.id} did not read back as written`);
  }));
  assert.deepStrictEqual(result, expected, "something outside the edited items changed");
  return after;
}

export function readSources() {
  const files = fs.readdirSync(bankDir).filter((name) => /^version-\d+\.js$/.test(name)).sort();
  return ["manifest.js", ...files].map((file) => [file, fs.readFileSync(path.join(bankDir, file), "utf8")]);
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const sources = readSources();
  if (process.argv.includes("--self-check")) {
    // Rewrite every item of every mock with awkward text, in memory: all formats must survive.
    const edits = {};
    for (const version of load(sources)) for (const question of version.questions) {
      edits[question.id] = { prompt: `${question.prompt} "a, b" (c] \\ ñ`, wrong: ["x, (1", "y \"2\"", "z\n3"], correct: question.stimulus?.options ? "ok" : "ok }", answer: "ABCD"[question.itemNumber % 4], explanation: "why, [so]", difficulty: "hard", provenance: { kind: "original_authored", basis: "b, c" } };
    }
    patch(sources, edits);
    assert.throws(() => patch(sources, { "v01-q001": { wrong: ["a", "a", "b"] } }), /repeated choice/);
    assert.throws(() => patch(sources, { "v99-q001": {} }), /no such item/);
    console.log(`ok   ${Object.keys(edits).length} items in every line format can be patched safely`);
  } else {
    const file = process.argv.slice(2).find((arg) => !arg.startsWith("--"));
    const edits = JSON.parse(fs.readFileSync(file, "utf8"));
    const after = patch(sources, edits);
    const changed = sources.filter(([name, text]) => after.get(name) !== text).map(([name]) => name);
    if (!process.argv.includes("--dry-run")) for (const name of changed) fs.writeFileSync(path.join(bankDir, name), after.get(name));
    console.log(`${Object.keys(edits).length} items checked; ${changed.length} files ${process.argv.includes("--dry-run") ? "would change" : "changed"}: ${changed.join(", ")}`);
  }
}

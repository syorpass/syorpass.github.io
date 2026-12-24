// Is the line of law behind every game question really in that law? proof.json holds one line for each question.
// node qa/2026-12-25-game-questions/check.mjs <folder with each law as plain text, named <sourceId>.txt>
import fs from "node:fs";
import vm from "node:vm";

const bank = new URL("../../app/question-bank/", import.meta.url);
const window = {};
window.window = window;
const context = vm.createContext(window);
for (const file of ["manifest.js", "games-01.js"]) vm.runInContext(fs.readFileSync(new URL(file, bank), "utf8"), context);
const proof = JSON.parse(fs.readFileSync(new URL("proof.json", import.meta.url), "utf8"));
const flat = (text) => text.replace(/\u00ad/g, "").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, "-").replace(/\s+/g, " ").toLowerCase();
const laws = {};
const missing = window.CSC_GAME_QUESTIONS.filter(({ id, provenance: { sourceId } }) => {
  laws[sourceId] ??= flat(fs.readFileSync(`${process.argv[2]}/${sourceId}.txt`, "utf8"));
  return !proof[id] || !laws[sourceId].includes(flat(proof[id]));
});
missing.forEach((question) => console.log("not found:", question.id, question.prompt));
console.log(`${window.CSC_GAME_QUESTIONS.length - missing.length} of ${window.CSC_GAME_QUESTIONS.length} proof lines found in the law texts`);
process.exitCode = missing.length ? 1 : 0;

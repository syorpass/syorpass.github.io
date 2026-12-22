// Download size of the app's opening read for an account with 10 finished mocks: every column against the short list.
//   node qa/2026-12-22-lean-open/measure.mjs
import fs from "node:fs";
import vm from "node:vm";
import zlib from "node:zlib";
import select from "../../scripts/pgrst-select.cjs";

const app = new URL("../../app/", import.meta.url);
const w = { CSC_EXAM_VERSIONS: [] };
w.window = w;
vm.createContext(w);
const load = (name) => vm.runInContext(fs.readFileSync(new URL(`question-bank/${name}`, app), "utf8"), w);
load("manifest.js");
for (let n = 1; n <= 10; n += 1) load(`version-${String(n).padStart(2, "0")}.js`);

const at = (seconds) => new Date(Date.UTC(2026, 10, 1) + seconds * 1000).toISOString();
let seed = 7;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const uuid = () => "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => Math.floor(random() * 16).toString(16));
const user = uuid();
// One pick and one move per question, as the exam records them (the app keeps the last 200 events).
const runs = w.CSC_EXAM_VERSIONS.slice(0, 10).map((version, run) => {
  const id = uuid();
  const start = run * 86400 + random() * 9999;
  const answers = version.questions.map((q, position) => {
    const seen = at(start + position * 60 + random() * 9);
    const picked = at(start + position * 60 + 20 + random() * 30);
    const choice = random() < 0.7 ? q.correctChoice : "ABCD"[Math.floor(random() * 4)];
    return { attempt_id: id, user_id: user, question_id: q.id, position, display_number: position + 1, original_item_number: q.itemNumber, section: q.section, subtopic: q.subtopic, csc_skill: q.cscSkill, prompt: q.prompt, choices: q.choices, correct_choice: q.correctChoice, original_correct_choice: q.correctChoice, explanation: q.explanation, stimulus: q.stimulus || null, difficulty: q.difficulty, selected_choice: choice, skipped: false, flagged: random() < 0.05, time_spent_seconds: Math.round(20 + random() * 60), visit_count: 1, first_seen_at: seen, last_seen_at: picked, first_answered_at: picked, last_answered_at: picked, answer_changes: 0, changed_wrong_to_correct: 0, changed_correct_to_wrong: 0, answer_history: [{ action: "select", choice, at: picked }], created_at: at(start), updated_at: at(start + 11000) };
  });
  const events = answers.flatMap((a) => [{ type: "select-answer", at: a.last_answered_at, questionId: a.question_id }, { type: "next-question", at: a.last_seen_at, questionId: a.question_id }]).slice(-200);
  const right = answers.filter((a) => a.selected_choice === a.correct_choice).length;
  return { id, user_id: user, mode: "full", title: version.title, practice_category: null, exam_version_id: version.id, status: "submitted", started_at: at(start), submitted_at: at(start + 11000), paused_at: null, elapsed_seconds: 11000, current_question_index: 169, total_questions: 170, total_time_seconds: 11400, score: right, percent: (right / 170) * 100, timed_out: false, options: { versionId: version.id, showTimer: true, enablePause: true, shuffleQuestions: false, shuffleAnswers: false, paperMode: false, paperPhase: "answering", timerClock: { version: 1, elapsedAtAnchor: 11000, anchoredAt: null }, telemetry: { version: 1, eventCount: 340, actionCounts: { "select-answer": 170, "next-question": 170 }, visibility: { hiddenSeconds: 0, interruptions: 0 }, events } }, question_order: answers.map((a) => a.question_id), created_at: at(start), updated_at: at(start + 11000), attempt_answers: answers };
});

// The column lists come from app.js, so this measures what the app really asks for.
const source = fs.readFileSync(new URL("app.js", app), "utf8");
const columns = (name) => source.match(new RegExp(`const ${name} = "([^"]+)"`))[1];
const lean = select(runs, `${columns("RUN_COLUMNS")},attempt_answers(${columns("ANSWER_COLUMNS")})`);

const size = (label, value) => {
  const raw = Buffer.from(JSON.stringify(value));
  return { "": label, "raw KB": Math.round(raw.length / 1024), "gzip KB": Math.round(zlib.gzipSync(raw).length / 1024) };
};
console.table([size("before: opening the app, 10 mocks", runs), size("after: opening the app, 10 mocks", lean), size("after: opening one run in Review", [runs[0]])]);

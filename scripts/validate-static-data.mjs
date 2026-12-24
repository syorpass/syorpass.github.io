import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const root = process.cwd();
const bankDir = path.join(root, "app", "question-bank");
const problems = [];
const VERSION_COUNT = 23;
let gameQuestions = [];

const expectedSections = {
  "General Information": 20,
  "Verbal Ability": 60,
  "Numerical Ability": 40,
  "Analytical Ability": 50,
};

const expectedSkills = {
  "Philippine Constitution": 6,
  "RA 6713 / Code of Conduct": 6,
  "Peace and human rights": 4,
  "Environment management and protection": 4,
  "Word meaning": 10,
  "Sentence completion": 10,
  "Error recognition": 10,
  "Sentence structure": 10,
  "Paragraph organization": 8,
  "Reading comprehension": 12,
  "Basic operations": 10,
  "Number sequence": 8,
  "Word problems": 22,
  "Word analogy": 10,
  "Symbolic logic / abstract reasoning": 10,
  "Identifying assumptions and drawing conclusions": 14,
  "Data interpretation": 16,
};

function compact(value) {
  return String(value ?? "").normalize("NFKC").replace(/\s+/g, " ").trim();
}

function loadAuthoredBank() {
  if (!fs.existsSync(bankDir)) {
    problems.push("Missing app/question-bank directory.");
    return [];
  }
  const files = fs.readdirSync(bankDir).filter((name) => name.endsWith(".js")).sort((a, b) => {
    if (a === "manifest.js") return -1;
    if (b === "manifest.js") return 1;
    return a.localeCompare(b);
  });
  if (!files.includes("manifest.js")) problems.push("Missing question-bank manifest.js.");
  const expectedFiles = Array.from({ length: VERSION_COUNT }, (_, index) => `version-${String(index + 1).padStart(2, "0")}.js`);
  for (const file of expectedFiles) if (!files.includes(file)) problems.push(`Missing authored bank file ${file}.`);
  const context = { window: {} };
  vm.createContext(context);
  for (const file of files) {
    try {
      vm.runInContext(fs.readFileSync(path.join(bankDir, file), "utf8"), context, { filename: file });
    } catch (error) {
      problems.push(`${file} failed to load: ${error.message}`);
    }
  }
  gameQuestions = context.window.CSC_GAME_QUESTIONS || [];
  return context.window.CSC_EXAM_VERSIONS || [];
}

// The scanned booklet and its answer key belong to another publisher and were removed on 2026-12-22.
function validateNoThirdPartyBooklet() {
  const banned = ["app/question-data.js", "app/images", "data/answer_key_set_h_v3_2026.json", "data/source_question_index.csv"];
  banned.filter((file) => fs.existsSync(path.join(root, file))).forEach((file) => problems.push(`${file} is third-party material and must not be in the repo.`));
  fs.readdirSync(root).filter((file) => /^image_\d+\.(jpe?g|png)$/i.test(file)).forEach((file) => problems.push(`${file} looks like a scanned booklet page and must not be in the repo.`));
}

// Short questions for Quick Play and friends' games: same reading limit as CH_GAME_RULES in app.js, and each one names its law.
function validateGameQuestions(allIds, allPrompts) {
  const skills = ["Philippine Constitution", "RA 6713 / Code of Conduct", "Peace and human rights", "Environment management and protection"];
  const letters = { A: 0, B: 0, C: 0, D: 0 };
  let longest = 0;
  if (!gameQuestions.length) problems.push("Missing game questions (games-01.js).");
  for (const { id, prompt, choices, correctChoice, cscSkill, explanation, game, provenance } of gameQuestions) {
    const texts = choices.map((choice) => compact(choice.text));
    const lengths = texts.map((text) => text.length);
    const key = compact(prompt).toLocaleLowerCase("en-US");
    if (!/^g\d\d-q\d{3}$/.test(id) || allIds.has(id)) problems.push(`Bad or duplicate game question ID ${id}.`);
    if (allPrompts.has(key)) problems.push(`${id} repeats a prompt: ${prompt}`);
    if (texts.length !== 4 || texts.some((text) => !text) || new Set(texts.map((text) => text.toLowerCase())).size !== 4) problems.push(`${id} needs four different choices.`);
    if (prompt.length + lengths.reduce((sum, length) => sum + length, 0) > 240 || Math.max(...lengths) > 40) problems.push(`${id} is too long for a game.`);
    if (!game || !skills.includes(cscSkill) || compact(explanation).length < 20) problems.push(`${id} is missing its game mark, topic or explanation.`);
    if (!provenance?.locator || !/^https:/.test(provenance.checkedAgainst)) problems.push(`${id} does not name the law it was checked against.`);
    letters[correctChoice] += 1;
    const right = lengths["ABCD".indexOf(correctChoice)];
    if (lengths.every((length, index) => index === "ABCD".indexOf(correctChoice) || length < right)) longest += 1;
    allIds.add(id);
    allPrompts.add(key);
  }
  if (Object.values(letters).some((count) => Math.abs(count - gameQuestions.length / 4) > gameQuestions.length / 20)) problems.push(`Game answers lean on some letters: ${JSON.stringify(letters)}.`);
  if (longest > gameQuestions.length * 0.35) problems.push(`The right answer is the longest choice in ${longest} of ${gameQuestions.length} game questions.`);
}

function validateVersion(version, allIds, allPrompts) {
  if (version.totalTimeSeconds !== 11400) problems.push(`${version.id} must use a 3:10:00 timer.`);
  if (!compact(version.title) || !compact(version.source) || !version.coverageMatrix) problems.push(`${version.id} is missing title, source, or coverage metadata.`);
  if (!Array.isArray(version.questions) || version.questions.length !== 170) {
    problems.push(`${version.id} expected 170 questions, found ${version.questions?.length ?? 0}.`);
    return;
  }

  const sections = {};
  const skills = {};
  const difficulties = { easy: 0, medium: 0, hard: 0 };
  const answers = { A: 0, B: 0, C: 0, D: 0 };
  const itemNumbers = new Set();
  const stimulusGroups = new Map();
  let previousAnswer = "";
  let answerRun = 0;
  let longestAnswerRun = 0;

  for (const question of version.questions) {
    sections[question.section] = (sections[question.section] || 0) + 1;
    skills[question.cscSkill] = (skills[question.cscSkill] || 0) + 1;
    if (Object.hasOwn(difficulties, question.difficulty)) difficulties[question.difficulty] += 1;
    else problems.push(`${question.id} has invalid difficulty ${question.difficulty}.`);
    if (Object.hasOwn(answers, question.correctChoice)) answers[question.correctChoice] += 1;
    else problems.push(`${question.id} has invalid correct choice ${question.correctChoice}.`);
    if (question.correctChoice === previousAnswer) answerRun += 1;
    else {
      previousAnswer = question.correctChoice;
      answerRun = 1;
    }
    longestAnswerRun = Math.max(longestAnswerRun, answerRun);

    if (!question.id || allIds.has(question.id)) problems.push(`Missing or duplicate question ID ${question.id}.`);
    allIds.add(question.id);
    if (!Number.isInteger(question.itemNumber) || question.itemNumber < 1 || question.itemNumber > 170 || itemNumbers.has(question.itemNumber)) problems.push(`${question.id} has an invalid or duplicate item number.`);
    itemNumbers.add(question.itemNumber);
    if (!compact(question.section) || !compact(question.subtopic) || !compact(question.cscSkill)) problems.push(`${question.id} is missing classification metadata.`);
    if (compact(question.prompt).length < 12) problems.push(`${question.id} prompt is too short.`);
    const normalizedPrompt = compact(question.prompt).toLocaleLowerCase("en-US");
    if (allPrompts.has(normalizedPrompt)) problems.push(`Duplicate authored prompt: ${question.prompt}`);
    allPrompts.add(normalizedPrompt);
    if (/practice set\s*\d+|item\s*#\s*\d+/i.test(question.prompt)) problems.push(`${question.id} contains prompt pollution.`);
    if (!Array.isArray(question.choices) || question.choices.length !== 4) problems.push(`${question.id} must have four choices.`);
    else {
      const choiceIds = question.choices.map((choice) => choice.id);
      const choiceTexts = question.choices.map((choice) => compact(choice.text).toLocaleLowerCase("en-US"));
      if (new Set(choiceIds).size !== 4 || choiceIds.some((id) => !"ABCD".includes(id))) problems.push(`${question.id} has invalid choice IDs.`);
      if (new Set(choiceTexts).size !== 4 || choiceTexts.some((text) => !text)) problems.push(`${question.id} has empty or duplicate choice text.`);
      if (!question.choices.some((choice) => choice.id === question.correctChoice)) problems.push(`${question.id} correct choice does not exist.`);
    }
    if (compact(question.explanation).length < 20) problems.push(`${question.id} explanation is too short.`);
    if (!Number.isInteger(question.expectedSeconds) || question.expectedSeconds < 30) problems.push(`${question.id} has invalid expectedSeconds.`);
    if (!compact(question.reviewStatus) || !compact(question.qualityStatus) || !question.provenance) problems.push(`${question.id} is missing review status or provenance.`);
    if (!["typed", "stimulus"].includes(question.mode)) problems.push(`${question.id} has invalid render mode ${question.mode}.`);
    if (question.mode === "stimulus" && !question.stimulus) problems.push(`${question.id} uses stimulus mode without a stimulus.`);

    if (question.stimulus) {
      const stimulus = question.stimulus;
      if (!compact(stimulus.id) || !compact(stimulus.label) || !compact(stimulus.title)) problems.push(`${question.id} stimulus is missing identity or labels.`);
      if (!compact(stimulus.alt || stimulus.altText || stimulus.description)) problems.push(`${question.id} stimulus lacks an accessible text alternative.`);
      if (!["passage", "table", "bar-table", "line-table", "pie-table", "logic-grid", "figures"].includes(stimulus.kind)) problems.push(`${question.id} stimulus kind is invalid: ${stimulus.kind}.`);
      if (stimulus.kind === "figures") {
        // A figure series belongs to one question: 3-6 drawn cells, and a drawing for every choice text.
        const cells = Array.isArray(stimulus.cells) ? stimulus.cells : [];
        if (cells.length < 3 || cells.length > 6 || cells.some((cell) => !compact(cell))) problems.push(`${question.id} figure series needs 3-6 non-empty cells.`);
        const options = stimulus.options && typeof stimulus.options === "object" ? stimulus.options : {};
        if (!Array.isArray(question.choices) || question.choices.some((choice) => !compact(options[choice.text]))) problems.push(`${question.id} figure series is missing a drawing for a choice.`);
        if (new Set(Object.values(options).map(compact)).size !== Object.keys(options).length) problems.push(`${question.id} figure series has two identical choice drawings.`);
        continue;
      }
      const group = stimulusGroups.get(stimulus.id) || { stimulus, items: [] };
      group.items.push(question.itemNumber);
      stimulusGroups.set(stimulus.id, group);
    }
  }

  for (const [section, expected] of Object.entries(expectedSections)) if (sections[section] !== expected) problems.push(`${version.id} ${section} expected ${expected}, found ${sections[section] || 0}.`);
  for (const [skill, expected] of Object.entries(expectedSkills)) if (skills[skill] !== expected) problems.push(`${version.id} ${skill} expected ${expected}, found ${skills[skill] || 0}.`);
  if (difficulties.easy !== 50 || difficulties.medium !== 90 || difficulties.hard !== 30) problems.push(`${version.id} difficulty split must be 50/90/30.`);
  for (const [letter, count] of Object.entries(answers)) if (count < 25 || count > 60) problems.push(`${version.id} answer ${letter} count is predictably imbalanced at ${count}.`);
  if (longestAnswerRun > 6) problems.push(`${version.id} has ${longestAnswerRun} consecutive answers in one position.`);

  const groups = Array.from(stimulusGroups.values());
  const dataGroups = groups.filter(({ stimulus }) => stimulus.kind !== "passage");
  if (dataGroups.length !== 4) problems.push(`${version.id} must contain four linked data-interpretation stimuli, found ${dataGroups.length}.`);
  if (dataGroups.filter(({ stimulus }) => stimulus.kind === "table").length < 2) problems.push(`${version.id} must contain at least two plain-table data sets.`);
  for (const { stimulus, items } of groups) {
    if (items.length < 3 || items.length > 5) problems.push(`${version.id} stimulus ${stimulus.id} must link 3-5 questions, found ${items.length}.`);
  }
}

validateNoThirdPartyBooklet();
const versions = loadAuthoredBank();
if (versions.length !== VERSION_COUNT) problems.push(`Expected ${VERSION_COUNT} authored versions, found ${versions.length}.`);
const versionIds = new Set();
const allIds = new Set();
const allPrompts = new Set();
for (const version of versions) {
  if (!version.id || versionIds.has(version.id)) problems.push(`Missing or duplicate version ID ${version.id}.`);
  versionIds.add(version.id);
  validateVersion(version, allIds, allPrompts);
}
if (allIds.size !== VERSION_COUNT * 170) problems.push(`Expected ${VERSION_COUNT * 170} unique authored IDs, found ${allIds.size}.`);
validateGameQuestions(allIds, allPrompts);

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`Static data validation passed for ${VERSION_COUNT} authored versions and ${VERSION_COUNT * 170} questions, plus ${gameQuestions.length} game questions.`);

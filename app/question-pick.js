// The 20 mocks reuse some ideas (six word-meaning items test "obsolete"). Within one challenge or practice set, a question
// that repeats another is used only when nothing else is left.
(function () {
  const clean = (text) => String(text || "").toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();

  function answer(question) {
    const choice = (question.choices || []).find((item) => item.id === question.correctChoice);
    return clean(choice?.text);
  }

  // The word being asked about, cut to its first six letters so "rectify" and "rectified" match.
  function word(question) {
    if (question.cscSkill !== "Word meaning") return "";
    const text = String(question.prompt || "").replace(/[“”"']/g, "");
    const match = text.match(/\bwhat does (?:the word )?([\p{L}-]+)/iu)
      || text.match(/([\p{L}-]+)\s+(?:most nearly |most closely |nearly )?means?\b/iu)
      || text.match(/(?:ibig sabihin|kahulugan) ng (?:salitang )?([\p{L}-]+)/iu)
      || text.match(/\bAn(?:o|g) (?:ang )?(?:walang )?([\p{L}-]+)(?: ay\b|\?)/u)
      || text.match(/\b(\p{Lu}{4,})\b/u);
    return match ? match[1].toLowerCase().slice(0, 6) : "";
  }

  function tokens(question) {
    return new Set(`${clean(question.prompt)} ${answer(question)}`.split(" ").filter((part) => part.length > 3 || /\d/.test(part)));
  }

  function similar(a, b) {
    if (a.cscSkill !== b.cscSkill || a.stimulus || b.stimulus) return false;
    const [wordA, answerA] = [word(a), answer(a)];
    if (wordA && wordA === word(b)) return true;
    if (/\p{L}{3}/u.test(answerA) && answerA === answer(b)) return true;
    const [setA, setB] = [tokens(a), tokens(b)];
    const shared = [...setA].filter((part) => setB.has(part)).length;
    return shared >= 3 && shared / (setA.size + setB.size - shared) >= 0.5;
  }

  // Keeps the given order, so unseen questions still come first.
  function distinct(questions, count) {
    const picked = [], spare = [];
    for (const question of questions) {
      if (picked.length === count) break;
      (picked.some((other) => similar(other, question)) ? spare : picked).push(question);
    }
    return [...picked, ...spare].slice(0, count);
  }

  window.CSC_PICK = { distinct, similar, word };
})();

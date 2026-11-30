// XP and levels (approved 2026-11-29, docs/Redesign_Plan.md). Nothing is stored: the app recomputes XP from saved
// attempts and challenges, so it can never drift from the history it comes from.
(function (scope) {
  const TITLES = ["Rookie Reviewer", "Steady Studier", "Exam Ready", "Section Slayer", "Topnotcher"];
  const DAY_BONUS = 50;

  // Quick Play, Topic and Study: 10 per right answer, +5 for each right answer while on a streak of 5 or more.
  function practice(rightInOrder) {
    let xp = 0;
    let streak = 0;
    for (const right of rightInOrder) {
      if (!right) {
        streak = 0;
        continue;
      }
      streak += 1;
      xp += 10 + (streak >= 5 ? 5 : 0);
    }
    return xp;
  }

  // Fix my mistakes: 15 for each earlier mistake now answered right.
  function fix(right) {
    return 15 * right;
  }

  // Real Exam: 2 per answered item, +300 for finishing, +500 for passing.
  function exam(answered, passed) {
    return 2 * answered + 300 + (passed ? 500 : 0);
  }

  // Friends' challenge: 10 per right answer, +50 for finishing, +100 for 1st place.
  function challenge(right, first) {
    return 10 * right + 50 + (first ? 100 : 0);
  }

  // Level n to n + 1 costs 100 + 50n. A new title every 5 levels.
  function cost(level) {
    return 100 + 50 * level;
  }

  function level(xp) {
    let current = 1;
    let floor = 0;
    while (xp >= floor + cost(current)) {
      floor += cost(current);
      current += 1;
    }
    return { level: current, title: TITLES[Math.min(TITLES.length - 1, Math.floor(current / 5))], into: xp - floor, need: cost(current) };
  }

  scope.CSC_XP = { practice, fix, exam, challenge, cost, level, DAY_BONUS, TITLES };
})(typeof window !== "undefined" ? window : globalThis);

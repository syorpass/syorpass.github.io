// The locker (redesign step 6, from the approved Main board): avatars, borders and banners unlocked by feats. Like XP,
// nothing is stored but what you wear: unlocks are recomputed from saved history (see gxFeatStats in app.js).
(function (scope) {
  const ITEMS = [
    // Avatars
    { id: "hatchling", kind: "avatar", name: "Hatchling", tier: "Starter", art: "challenge/chick", rule: "Yours from the start", test: () => true },
    { id: "kopi-kat", kind: "avatar", name: "Kopi Kat", tier: "Rare", art: "challenge/cat", rule: "Finish 15 Quick Plays", test: (s) => s.quickDone >= 15 },
    { id: "lola-owl", kind: "avatar", name: "Lola Owl", tier: "Rare", art: "challenge/owl", rule: "Score 90% on a 20-question practice set", test: (s) => s.practice90of20 },
    { id: "sly-fox", kind: "avatar", name: "Sly Fox", tier: "Rare", art: "challenge/fox", rule: "Win a friend challenge with 3+ players", test: (s) => s.bigWins >= 1 },
    { id: "cram-hamster", kind: "avatar", name: "Cram Hamster", tier: "Rare", art: "challenge/hamster", rule: "Get 300 answers right", test: (s) => s.right >= 300 },
    { id: "big-brain", kind: "avatar", name: "Big Brain", tier: "Epic", art: "locker/brain", rule: "Get 1,000 answers right", test: (s) => s.right >= 1000 },
    { id: "puyat-ghost", kind: "avatar", name: "Puyat", tier: "Epic", art: "locker/ghost", rule: "Finish a full Real Exam mock", test: (s) => s.mocksDone >= 1 },
    { id: "slow-pero-sure", kind: "avatar", name: "Slow Pero Sure", tier: "Epic", art: "locker/sloth", rule: "Get 30 right in a row", test: (s) => s.bestRun >= 30 },
    { id: "kalabaw-grind", kind: "avatar", name: "Kalabaw Grind", tier: "Epic", art: "locker/carabao", rule: "Answer 2,500 questions", test: (s) => s.answered >= 2500 },
    { id: "topnotcher", kind: "avatar", name: "The Topnotcher", tier: "Legend", art: "locker/topnotcher", rule: "Score 90% on a Real Exam mock", test: (s) => s.mockBest >= 90 },
    { id: "mind-blown", kind: "avatar", name: "Mind Blown", tier: "Legend", art: "locker/mindblown", rule: "Pass a Real Exam mock with 30+ min left", test: (s) => s.passSpare >= 1800 },
    { id: "comeback-phoenix", kind: "avatar", name: "Comeback Phoenix", tier: "Legend", art: "locker/phoenix", rule: "Pass a Real Exam mock you failed before", test: (s) => s.comeback },
    // Borders (art is the frame drawn around the avatar; -a is its loop)
    { id: "starter-ring", kind: "border", name: "Starter Ring", art: "frames/starter-ring", tier: "Starter", rule: "Yours from the start", test: () => true },
    { id: "frost-ring", kind: "border", name: "Frost Ring", art: "frames/frost-ring", tier: "Rare", rule: "Get 10 right in a row", test: (s) => s.bestRun >= 10 },
    { id: "breezy", kind: "border", name: "Breezy", art: "frames/breezy", tier: "Rare", rule: "Finish 5 practice sets", test: (s) => s.practiceDone >= 5 },
    { id: "spark-ring", kind: "border", name: "Spark Ring", art: "frames/spark-ring", tier: "Rare", rule: "5 right in a row, each under 3 s", test: (s) => s.fastRun >= 5 },
    // The exam's fire combo is not saved, so Inferno asks for the long streak it stands for.
    { id: "inferno", kind: "border", name: "Inferno", art: "frames/inferno", tier: "Epic", rule: "Get 20 right in a row", test: (s) => s.bestRun >= 20 },
    { id: "tidal", kind: "border", name: "Tidal", art: "frames/tidal", tier: "Epic", rule: "Win 5 friend challenges", test: (s) => s.wins >= 5 },
    { id: "time-bender", kind: "border", name: "Time Bender", art: "frames/time-bender", tier: "Epic", rule: "Finish a Real Exam mock with 60+ min left and 70%+", test: (s) => s.timeBender },
    { id: "rainbow-road", kind: "border", name: "Rainbow Road", art: "frames/rainbow-road", tier: "Legend", rule: "Score 85% in all 4 sections of one Real Exam mock", test: (s) => s.rainbow },
    { id: "perfect-100", kind: "border", name: "Perfect 100", art: "frames/perfect-100", tier: "Legend", rule: "Get a perfect 10/10 Quick Play 10 times", test: (s) => s.perfectQuick >= 10 },
    // Banners
    { id: "study-notes", kind: "banner", name: "Study Notes", tier: "Starter", art: "locker/banner-notes", rule: "Yours from the start", test: () => true },
    { id: "kopi-break", kind: "banner", name: "Kopi Break", tier: "Rare", art: "locker/banner-kopi", rule: "Finish 25 Quick Plays", test: (s) => s.quickDone >= 25 },
    { id: "tricycle-commute", kind: "banner", name: "Tricycle Commute", tier: "Rare", art: "locker/banner-tricycle", rule: "Play 10 friend challenges", test: (s) => s.challengesDone >= 10 },
    { id: "rainy-day-review", kind: "banner", name: "Rainy Day Review", tier: "Epic", art: "locker/banner-rain", rule: "Re-answer 100 past mistakes correctly", test: (s) => s.fixes >= 100 },
    { id: "summer-break", kind: "banner", name: "Summer Break", tier: "Epic", art: "locker/banner-summer", rule: "Finish 3 Real Exam mocks", test: (s) => s.mocksDone >= 3 },
    { id: "pasado-party", kind: "banner", name: "Pasado Party", tier: "Legend", art: "locker/banner-pasado", rule: "Pass a Real Exam mock", test: (s) => s.mocksPassed >= 1 }
  ];
  const STARTER = { avatar: "hatchling", border: "starter-ring", banner: "study-notes" };

  // Longest run of trues in order.
  function longestRun(flags) {
    let best = 0;
    let run = 0;
    for (const flag of flags) {
      run = flag ? run + 1 : 0;
      best = Math.max(best, run);
    }
    return best;
  }

  function unlocked(stats) {
    return new Set(ITEMS.filter((item) => item.test(stats)).map((item) => item.id));
  }

  // What you wear, falling back to the starter item when a saved choice is unknown or not (or no longer) unlocked.
  function wearing(saved, open) {
    const out = {};
    for (const kind of Object.keys(STARTER)) {
      const id = saved?.[kind];
      out[kind] = ITEMS.some((item) => item.id === id && item.kind === kind) && open.has(id) ? id : STARTER[kind];
    }
    return out;
  }

  function item(id) {
    return ITEMS.find((entry) => entry.id === id);
  }

  scope.CSC_LOCKER = { ITEMS, STARTER, longestRun, unlocked, wearing, item };
})(typeof window !== "undefined" ? window : globalThis);

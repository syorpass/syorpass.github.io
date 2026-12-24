// The race replay's plan: how a finished game becomes stretches of road and slow moments (app/race.js).
import assert from "node:assert";
import fs from "node:fs";
import vm from "node:vm";

const window = {};
vm.runInContext(fs.readFileSync(new URL("../app/race.js", import.meta.url), "utf8"), vm.createContext({ window }));
const { plan } = window.CSC_RACE;

// points[question][player]: a number (0 is a wrong answer) or null (no answer)
function game(points) {
  const ids = points[0].map((_, n) => `p${n}`), totals = Object.fromEntries(ids.map((id) => [id, 0]));
  let was = ids.slice();
  const rounds = points.map((row, index) => {
    ids.forEach((id, n) => { totals[id] += row[n] || 0; });
    const rank = was.slice().sort((a, b) => totals[b] - totals[a]);
    const round = { prompt: `Question ${index + 1}`, answer: "A", picks: Object.fromEntries(ids.map((id, n) => [id, row[n] === null ? null : { correct: row[n] > 0, ms: 4000 + n }])), gains: Object.fromEntries(ids.map((id, n) => [id, row[n] || 0])), totals: { ...totals }, rank, was };
    was = rank;
    return round;
  });
  return plan(rounds, ids.map((id, n) => ({ id, name: ["Chi", "Mara", "Jun"][n] || id })), "p0");
}
const calls = (made) => [...made.moments.values()].sort((a, b) => a.k - b.k).map((moment) => moment.call);

for (const questions of [1, 5, 10, 18, 19, 60, 200]) {
  const made = game(Array.from({ length: questions }, (_, q) => [0, 1, 2, 3].map((n) => ((n * 7 + q * 5) % 4 ? 900 - n * 50 : 0))));
  assert(made.legs.length <= 18, `${questions} questions: at most 18 hops`);
  assert.equal(made.legs.reduce((sum, leg) => sum + leg.part.length, 0), questions, "no question is lost");
  assert(made.moments.size <= 4 && made.moments.has(made.legs.length - 1), "a few slow moments, the finish always one of them");
  const seconds = made.end + [...made.moments.values()].reduce((sum, moment) => sum + moment.hold, 0) + 5;
  assert(seconds < 65, `${questions} questions take ${Math.round(seconds)} s`);
}
assert.deepEqual(calls(game([[900, 800], [900, 800], [900, 800]])), ["You take it!"]);
assert.equal(calls(game([[900, 0], [0, 850], [0, 0], [0, 850]])).at(-1), "Mara steals it at the end!");
assert.equal(calls(game([[900, 900], [800, 800]])).at(-1), "You and Mara tied!");
assert.equal(calls(game([[0, 0], [0, 0]])).at(-1), "Nobody scored!");
assert.equal(calls(game([[900], [0]])).at(-1), "You made it!");
assert(calls(game([[900, 800, 700], [0, 0, 0], [900, 800, 700], [900, 800, 700]])).includes("Nobody got this one!"));
assert(calls(game([[900, 800, 700], [900, 800, 700], [0, 0, 300], [900, 800, 700], [900, 800, 700]])).includes("Only Jun got it!"));
assert.equal(game([[900, null], [900, 800]]).legs[0].acts.p1, null, "no answer: no hop and no trip");
console.log("race: the plan holds for 1 to 200 questions");

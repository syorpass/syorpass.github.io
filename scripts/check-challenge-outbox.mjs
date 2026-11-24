// Challenge answers must survive a failed save: queued on the device, retried in order, never dropped silently, and a
// challenge is only finished once nothing is waiting.   Run: npm run check:outbox
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync("app/challenge-outbox.js", "utf8");

function makeStorage() {
  const data = new Map();
  return { getItem: (key) => (data.has(key) ? data.get(key) : null), setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), data };
}

function load({ storage = makeStorage(), send, userId = () => "me" }) {
  const window = {};
  vm.runInNewContext(source, { window, setTimeout: () => 0, clearTimeout: () => {}, console });
  const rejected = [];
  const outbox = window.CSC_CHALLENGE_OUTBOX.create({ storage, send, userId, onRejected: (row, error) => rejected.push([row, error.message]), onChange: () => {} });
  return { outbox, storage, rejected };
}

const row = (index, extra = {}) => ({ challenge_id: "c1", question_index: index, choice: "A", answer_ms: 1000, correct: true, points: 900, ...extra });
const offline = () => Promise.reject(Object.assign(new Error("Failed to fetch"), { code: "" }));
const tests = {
  async "a saved answer leaves the outbox"() {
    const sent = [];
    const { outbox } = load({ send: async (r) => sent.push(r.question_index) });
    outbox.add(row(0));
    await outbox.flush();
    assert.deepEqual(sent, [0]);
    assert.equal(outbox.pending("c1").length, 0);
  },
  async "a failed last answer stays queued and blocks finishing"() {
    const { outbox } = load({ send: offline });
    outbox.add(row(4));
    assert.equal(await outbox.flush(), false);
    assert.equal(outbox.pending("c1").length, 1);
    assert.equal(outbox.failing(), true);
  },
  async "it survives a refresh and then saves"() {
    const storage = makeStorage();
    const first = load({ storage, send: offline });
    first.outbox.add(row(4));
    await first.outbox.flush();
    const sent = [];
    const second = load({ storage, send: async (r) => sent.push(r.question_index) });
    assert.equal(second.outbox.pending("c1").length, 1);
    assert.equal(await second.outbox.flush(), true);
    assert.deepEqual(sent, [4]);
    assert.equal(second.outbox.failing(), false);
  },
  async "answers are sent in order, one at a time, and a failure stops the line"() {
    const sent = [];
    let active = 0;
    let fail = true;
    const { outbox } = load({ send: async (r) => { active += 1; assert.equal(active, 1); await null; active -= 1; if (r.question_index === 1 && fail) return offline(); sent.push(r.question_index); } });
    [0, 1, 2].forEach((index) => outbox.add(row(index)));
    await Promise.all([outbox.flush(), outbox.flush()]);
    assert.deepEqual(sent, [0]);
    fail = false;
    await outbox.flush();
    assert.deepEqual(sent, [0, 1, 2]);
  },
  async "an answer added while saving is saved too"() {
    const sent = [];
    const box = load({ send: async (r) => { if (r.question_index === 0) box.outbox.add(row(1)); await null; sent.push(r.question_index); } });
    box.outbox.add(row(0));
    assert.equal(await box.outbox.flush(), true);
    assert.deepEqual(sent, [0, 1]);
  },
  async "the first answer to a question wins"() {
    const { outbox } = load({ send: offline });
    outbox.add(row(2, { choice: "A" }));
    outbox.add(row(2, { choice: "B" }));
    assert.equal(outbox.pending("c1").length, 1);
    assert.equal(outbox.pending("c1")[0].choice, "A");
  },
  async "a definite refusal is reported, not retried forever"() {
    const { outbox, rejected } = load({ send: () => Promise.reject(Object.assign(new Error("This challenge has ended."), { code: "55000" })) });
    outbox.add(row(3));
    assert.equal(await outbox.flush(), true);
    assert.equal(rejected.length, 1);
    assert.match(rejected[0][1], /ended/);
  },
  async "an expired sign-in and a server error are retried"() {
    for (const error of [{ code: "PGRST301", message: "JWT expired" }, { code: "", message: "502 Bad Gateway" }, { code: "57014", message: "statement timeout" }, { code: "40001", message: "serialization failure" }]) {
      const { outbox, rejected } = load({ send: () => Promise.reject(Object.assign(new Error(error.message), error)) });
      outbox.add(row(0));
      assert.equal(await outbox.flush(), false);
      assert.equal(outbox.pending("c1").length, 1);
      assert.equal(rejected.length, 0);
    }
  },
  async "another account on the same device never sends or sees them"() {
    const storage = makeStorage();
    load({ storage, send: offline, userId: () => "me" }).outbox.add(row(0));
    const sent = [];
    const other = load({ storage, send: async (r) => sent.push(r), userId: () => "other" });
    assert.equal(other.outbox.pending("c1").length, 0);
    assert.equal(await other.outbox.flush(), true);
    assert.equal(sent.length, 0);
    assert.equal(load({ storage, send: offline, userId: () => "me" }).outbox.pending("c1").length, 1);
  },
  async "blocked or corrupt storage falls back to memory"() {
    const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    const { outbox } = load({ storage: broken, send: offline });
    outbox.add(row(0));
    await outbox.flush();
    assert.equal(outbox.pending("c1").length, 1);
    const corrupt = makeStorage();
    corrupt.setItem("csc-challenge-outbox", "{not json");
    assert.equal(load({ storage: corrupt, send: offline }).outbox.pending("c1").length, 0);
  }
};
let failed = 0;
for (const [name, test] of Object.entries(tests)) {
  try { await test(); console.log(`ok   ${name}`); } catch (error) { failed += 1; console.log(`FAIL ${name}\n     ${error.message}`); }
}

// The app has to use it: no finish call while answers are waiting.
const app = fs.readFileSync("app/app.js", "utf8");
const finish = app.slice(app.indexOf("async function chFinish("), app.indexOf("async function chEnd("));
const guard = finish.indexOf("outbox.flush()");
if (guard < 0 || guard > finish.indexOf('"finish_challenge"') || !/if \(!\(?await .*outbox\.flush\(\)/.test(finish)) { failed += 1; console.log("FAIL chFinish() must stop when the outbox cannot be flushed"); }
console.log(failed ? `${failed} failed` : `${Object.keys(tests).length + 1} checks passed`);
process.exit(failed ? 1 : 0);

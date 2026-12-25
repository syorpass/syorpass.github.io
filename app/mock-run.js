// The run behind a finished mock: every question as a tile on a road, the records it set, and the show that plays it back.
// CSC_MOCK_RUN.study(run, earlier) works everything out; html(study) draws it finished; show(...) plays it.
// a run: { answers: [{ right, seconds, section }] in question order, elapsed, label, passed }
// Right answers come first: a time only counts when at least 8 in 10 of its questions are right.
(() => {
const ROW = 10, LONG = 50, PASS = .8, SECONDS = 15; // SECONDS: as long as the "run" tune in challenge-fx.js
const TONES = { "General Information": "general", "Verbal Ability": "verbal", "Numerical Ability": "numerical", "Analytical Ability": "analytical" };
const count = (list) => list.reduce((sum, answer) => sum + (answer.right ? 1 : 0), 0);
const time = (list) => list.reduce((sum, answer) => sum + answer.seconds, 0);
const clock = (seconds) => { const s = Math.round(seconds), pad = (n) => String(n).padStart(2, "0"); return s >= 3600 ? `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : `${Math.floor(s / 60)}:${pad(s % 60)}`; };
const between = (from, size) => size === 1 ? `Question ${from + 1}` : `Questions ${from + 1} to ${from + size}`;

function streak({ answers }) {
  let best = { value: 0, from: 0, size: 0 }, length = 0;
  answers.forEach((answer, index) => {
    length = answer.right ? length + 1 : 0;
    if (length > best.value) best = { value: length, from: index - length + 1, size: length };
  });
  return best.value ? best : null;
}

function stretches({ answers }, size) {
  return Array.from({ length: Math.max(0, answers.length - size + 1) }, (_, from) => ({ from, size, list: answers.slice(from, from + size) }));
}

const steady = (run) => stretches(run, LONG).map((part) => ({ ...part, value: count(part.list) })).reduce((best, part) => (!best || part.value > best.value ? part : best), null);
const quick = (run) => stretches(run, ROW).filter((part) => count(part.list) >= ROW * PASS && part.list.every((answer) => answer.seconds > 0))
  .map((part) => ({ ...part, value: time(part.list) })).reduce((best, part) => (!best || part.value < best.value ? part : best), null);
const whole = (run) => (run.passed && run.elapsed > 0 ? { value: run.elapsed } : null);

// One line of the record list: this run's value against the best of every earlier mock.
function record(title, measure, run, earlier, { say = String, note, lower = false }) {
  const now = measure(run);
  if (!now) return null;
  const past = earlier.map(measure).filter(Boolean).map((item) => item.value);
  const best = past.length ? Math[lower ? "min" : "max"](...past) : null;
  const beats = best === null || (lower ? now.value < best : now.value > best);
  return { title, value: say(now.value), note: note(now), best: best === null ? null : say(best), state: best === null ? "first" : beats ? "new" : now.value === best ? "tie" : "" };
}

function study(run, earlier) {
  const total = run.answers.length, right = count(run.answers);
  const score = (one) => ({ value: count(one.answers) });
  const top = earlier.reduce((best, one) => (!best || count(one.answers) > count(best.answers) ? one : best), null);
  const timed = time(run.answers) > 0;
  const records = [
    record("Best score", score, run, earlier, { say: (value) => `${value}/${total}`, note: () => `${Math.round(right / total * 100)}% right` }),
    record("Longest streak of right answers", streak, run, earlier, { note: (now) => between(now.from, now.size) }),
    record(`Best ${LONG} in a row`, steady, run, earlier, { say: (value) => `${value}/${LONG}`, note: (now) => between(now.from, now.size) })
  ].filter(Boolean);
  const speed = [
    record("Fastest full mock", whole, run, earlier, { say: clock, lower: true, note: () => "Passed, so it counts" }),
    record(`Fastest ${ROW} questions`, quick, run, earlier, { say: clock, lower: true, note: (now) => between(now.from, now.size) })
  ].filter(Boolean);
  const sections = Object.fromEntries(Object.keys(TONES).map((section) => {
    const mine = (one) => count(one.answers.filter((answer) => answer.section === section));
    return [section, top ? mine(run) - mine(top) : null];
  }));
  const rows = Array.from({ length: Math.ceil(total / ROW) }, (_, index) => {
    const list = run.answers.slice(index * ROW, index * ROW + ROW);
    return { list, right: count(list), seconds: time(list), perfect: list.length === ROW && count(list) === ROW };
  });
  return { run, total, right, timed, rows, records, speed, sections, top, best: top ? count(top.answers) : null, pass: Math.ceil(total * PASS),
    fresh: [...records, ...speed].filter((item) => item.state === "new").length,
    trend: [...earlier.slice(-5), run].map((one) => ({ label: one.label, percent: Math.round(count(one.answers) / one.answers.length * 100) })) };
}

function headline({ right, total, pass, best, fresh, records }) {
  if (best === null) return ["Your first mock is in!", `These are your first records. The next mock tries to beat them.`, true];
  if (records[0].state === "new") return ["Best score yet!", `${right} right, ${right - best} more than your best mock.`, true];
  if (fresh) return [fresh === 1 ? "1 new record!" : `${fresh} new records!`, `${right} right. Your best mock is still ${best}.`, true];
  if (right === best) return ["You matched your best!", `${right} right, the same as your best mock.`, true];
  return [right >= pass ? "Another pass" : "Your best still stands", `${best - right} more right would have matched your best mock, ${best} of ${total}.`, false];
}

const list = (items) => items.map((item) => `<div class="mr-rec ${item.state === "new" || item.state === "first" ? "is-new" : ""}"><span>${item.title}</span><b>${item.value}</b>
  <small>${item.note}${item.state === "new" ? `. Before: ${item.best}` : ""}</small><em>${{ new: "New record", first: "First record", tie: "Matched" }[item.state] || `Best: ${item.best}`}</em></div>`).join("");

function html(data) {
  const { rows, total, right, timed, best, pass, run } = data;
  const [title, text, cup] = headline(data);
  const each = Math.round(run.elapsed / total);
  const says = `${right} of ${total} right. ${rows.map((row, index) => `${between(index * ROW, row.list.length)}: ${row.right} right${timed ? ` in ${clock(row.seconds)}` : ""}`).join(". ")}.`;
  return `<section class="gx-card mr-run" data-mr>
      <div class="gx-card-head"><h2>Your run</h2><button class="gx-btn is-primary mr-play" data-action="mock-run" type="button">Watch the run</button></div>
      <div class="mr-hud">
        <div><b data-mr-right>${right}</b><span>right</span></div>
        <div class="${best !== null && right < best ? "is-behind" : "is-ahead"}" data-mr-gapbox><b data-mr-gap>${best === null ? "First" : gap(right - best)}</b><span>${best === null ? "mock" : "vs your best"}</span></div>
        <div class="is-time"><b data-mr-clock>${clock(run.elapsed)}</b><span data-mr-pace>${each}s each</span></div>
      </div>
      <div class="mr-climb" aria-hidden="true"><i data-mr-fill style="width:${right / total * 100}%"></i>${best === null ? "" : `<u class="is-best ${best < pass ? "is-left" : ""} ${right > best ? "is-past" : ""}" style="left:${best / total * 100}%" data-mr-best><span>best</span></u>`}<u class="${best !== null && best < pass ? "" : "is-left"} ${right >= pass ? "is-past" : ""}" style="left:${pass / total * 100}%" data-mr-pass><span>pass</span></u></div>
      <div class="mr-road" role="img" aria-label="${says}">${rows.map((row, index) => `<div class="mr-row">${Array.from({ length: ROW }, (_, c) => {
        const answer = row.list[index % 2 ? ROW - 1 - c : c];
        return answer ? `<i data-mr-tile="${index * ROW + (index % 2 ? ROW - 1 - c : c)}" class="${answer.right ? "is-right" : "is-miss"}" style="--c:var(--${TONES[answer.section] || "general"})"></i>` : "<i class=\"is-none\"></i>";
      }).join("")}<span class="is-in ${row.perfect ? "is-perfect" : ""}">${row.right}/${row.list.length}${timed ? `<small>${clock(row.seconds)}</small>` : ""}</span></div>`).join("")}<div class="mr-me" data-mr-me hidden></div></div>
      <p class="gx-muted">Each row is 10 questions. Coloured tiles are right, dark ones are missed or blank. Gold means all 10 right.</p>
    </section>
    <div class="mr-side">
      <section class="gx-card mr-win mr-live" aria-hidden="true" hidden data-mr-live><b>0</b><div><h2>right in a row</h2><p></p></div></section>
      <section class="gx-card mr-win ${cup ? "is-cup" : ""}" data-mr-card>${cup ? `<img src="assets/challenge/trophy.webp" alt="" width="84" height="84" />` : ""}<div><h2>${title}</h2><p>${text}</p></div></section>
      <section class="gx-card" data-mr-card><h2>Your records</h2><div class="mr-recs">${list(data.records)}</div></section>
      <section class="gx-card" data-mr-card><h2>Speed</h2>${data.speed.length ? `<div class="mr-recs is-small">${list(data.speed)}</div>` : ""}<p class="gx-muted">${timed ? "" : "A paper mock saves only its total time. "}Speed only counts when at least 8 in 10 are right.</p></section>
    </div>
    ${data.trend.length > 1 ? `<section class="gx-card mr-trendcard" data-mr-card><h2>Your last ${data.trend.length} mocks</h2><div class="mr-trend">${data.trend.map((one, index) => `<div class="${index === data.trend.length - 1 ? "is-now" : ""}"><b>${one.percent}%</b><i style="height:${Math.max(6, one.percent * 1.05)}px"></i><span>${one.label}</span></div>`).join("")}</div></section>` : ""}`;
}

const gap = (more) => (more ? `${Math.abs(more)} ${more > 0 ? "more" : "fewer"}` : "Level");

// Plays the run from the start. The page can be redrawn while it plays: find() always gives the part of the page on screen now.
// sound(name, n) and end(finished) belong to the app; face is the player's picture.
function show({ data, find, face, sound, end }) {
  const { run, rows, total, best, pass, timed } = data;
  const weights = run.answers.map((answer) => (timed ? Math.max(answer.seconds, .001) : 1)), all = weights.reduce((a, b) => a + b, 0);
  let sum = 0;
  const reach = weights.map((weight) => (sum += weight) / all); // how far into the show each question ends
  const rightAt = [0], bestAt = [0];
  run.answers.forEach((answer, index) => {
    rightAt.push(rightAt[index] + (answer.right ? 1 : 0));
    bestAt.push(bestAt[index] + (data.top?.answers[index]?.right ? 1 : 0));
  });
  let host = null, parts = null, points = [], width = 0, done = 0, spent = -.6, last = 0, frame = 0, live = true, chain = 0, follow = true;
  const letGo = () => { follow = false; }; // the reader scrolled: stop following the runner
  ["wheel", "touchmove"].forEach((name) => addEventListener(name, letGo, { once: true, passive: true }));

  function bind(next) {
    host = next;
    const one = (name) => host.querySelector(`[data-mr-${name}]`);
    parts = { right: one("right"), gap: one("gap"), gapbox: one("gapbox"), clock: one("clock"), pace: one("pace"), fill: one("fill"), best: one("best"), pass: one("pass"), me: one("me"), road: host.querySelector(".mr-road"), tiles: [], says: [...host.querySelectorAll(".mr-row > span")], live: host.parentElement.querySelector("[data-mr-live]"), button: host.querySelector(".mr-play") };
    host.querySelectorAll("[data-mr-tile]").forEach((tile) => { parts.tiles[tile.dataset.mrTile] = tile; });
    host.classList.add("is-playing");
    host.parentElement.querySelectorAll("[data-mr-card]").forEach((card) => card.classList.add("is-waiting"));
    parts.tiles.forEach((tile, index) => tile.classList.toggle("is-off", index >= done));
    parts.says.forEach((say, index) => say.classList.toggle("is-in", (index + 1) * ROW <= done));
    parts.live.hidden = false;
    parts.me.innerHTML = face;
    parts.me.hidden = false;
    parts.button.textContent = "Skip";
    width = 0;
  }

  function measure() {
    if (width === parts.road.clientWidth) return;
    width = parts.road.clientWidth;
    points = parts.tiles.map((tile) => [tile.offsetLeft + tile.offsetWidth / 2, tile.offsetTop + tile.offsetHeight / 2]);
  }

  function paint(at) {
    while (done < total && reach[done] <= at + 1e-9) {
      const right = run.answers[done].right;
      parts.tiles[done].classList.remove("is-off");
      chain = right ? chain + 1 : 0;
      sound(right ? "step" : "miss", chain);
      done += 1;
      const row = Math.floor((done - 1) / ROW);
      if (done % ROW === 0 || done === total) {
        parts.says[row].classList.add("is-in");
        if (rows[row].perfect) sound("good");
        if (follow && live && done < total) parts.says[row + 1].parentElement.scrollIntoView({ block: "nearest" });
      }
      if (right && rightAt[done] === pass) sound("go");
      if (right && best !== null && rightAt[done] === best + 1) sound("streak");
    }
    const from = done ? reach[done - 1] : 0, next = Math.min(total - 1, done), share = done < total ? Math.max(0, at - from) / (reach[done] - from) : 1;
    const a = points[Math.max(0, done - 1)], b = points[next];
    parts.me.style.transform = `translate(${a[0] + (b[0] - a[0]) * share}px,${a[1] + (b[1] - a[1]) * share}px)`;
    const right = rightAt[done], more = right - bestAt[done];
    parts.right.textContent = right;
    parts.live.querySelector("b").textContent = chain;
    parts.live.classList.toggle("is-hot", chain >= 5);
    parts.live.querySelector("p").textContent = `${run.answers[next].section}, question ${next + 1}`;
    parts.fill.style.width = `${right / total * 100}%`;
    parts.pass.classList.toggle("is-past", right >= pass);
    parts.best?.classList.toggle("is-past", right > best);
    if (best !== null) {
      parts.gap.textContent = done ? gap(more) : "Go!";
      parts.gapbox.className = more < 0 ? "is-behind" : "is-ahead";
    }
    parts.clock.textContent = clock(run.elapsed * Math.max(0, at));
    parts.pace.textContent = `${done ? Math.round(run.elapsed * reach[done - 1] / done) : 0}s each`;
  }

  function finish(played) {
    if (!live) return;
    live = false;
    cancelAnimationFrame(frame);
    if (!host?.isConnected) return end(false);
    done = Math.max(done, 0);
    parts.tiles.forEach((tile) => tile.classList.remove("is-off"));
    parts.says.forEach((say) => say.classList.add("is-in"));
    measure();
    sound = () => {};
    paint(1);
    host.classList.remove("is-playing");
    parts.live.hidden = true;
    parts.button.textContent = "Watch again";
    host.parentElement.querySelectorAll("[data-mr-card]").forEach((card, index) => {
      card.style.setProperty("--wait", played ? `${.25 + index * .4}s` : "0s");
      card.classList.replace("is-waiting", "is-landing");
    });
    end(played);
  }

  function step(now) {
    if (!live) return;
    const seen = find();
    if (!seen) return finish(false);
    if (seen !== host) bind(seen);
    measure();
    spent += Math.min(.1, (now - (last || now)) / 1000); // a paused tab carries on where it stopped
    last = now;
    paint(Math.min(1, Math.max(0, spent / SECONDS)));
    if (spent >= SECONDS) return finish(true);
    frame = requestAnimationFrame(step);
  }
  frame = requestAnimationFrame(step);
  return { skip: () => finish(false), stop: () => { live = false; cancelAnimationFrame(frame); } };
}

window.CSC_MOCK_RUN = { study, html, show };
})();

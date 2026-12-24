// The race replay: a finished friends' game played back as one non-stop sack race toward the camera, drawn on a canvas.
// CSC_RACE.load(casts) brings the drawings; CSC_RACE.start(host, game) draws the starting line and waits for play().
// game: { players: [{ id, name, cast, face }], rounds, me, art, calm, sound(name), onEnd() }
// a round: { prompt, answer (html), picks: { id: { correct, ms } or null }, gains, totals, rank: [ids], was: [ids] }
// The parts are cut from ChatGPT sheets by qa/2026-12-24-replay/cutparts.py. The app side is chReplayPage() in app.js.
(() => {
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, x) => a + (b - a) * x, span = (t, a, b) => clamp((t - a) / (b - a)), bump = (x) => Math.sin(clamp(x) * Math.PI);
const ease = (x) => x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2, out = (x) => 1 - (1 - x) ** 3;
const noise = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const ordinal = (n) => ["1st", "2nd", "3rd"][n] || `${n + 1}th`;
const INTRO = 2.9, HOP = .46, AFTER = 4.6, MAX_LEGS = 18; // seconds, and the most hops a race is cut into

// ---- The plan: which questions make each stretch of road, and which moments are worth slowing down for ----
// A long game is cut into legs of several questions, so a race takes about 45 seconds however long the game was.
function plan(rounds, players, me) {
  const ids = players.map((p) => p.id), size = Math.max(1, Math.ceil(rounds.length / MAX_LEGS)), legs = [];
  for (let from = 0; from < rounds.length; from += size) {
    const part = rounds.slice(from, from + size), last = part.at(-1), acts = {}, gains = {};
    for (const id of ids) {
      const given = part.map((r) => r.picks[id]).filter(Boolean), right = given.filter((pick) => pick.correct).length;
      gains[id] = part.reduce((sum, r) => sum + r.gains[id], 0);
      acts[id] = given.length ? { ok: right * 2 >= given.length, ms: given.reduce((sum, pick) => sum + pick.ms, 0) / given.length } : null; // no answer: no hop and no trip
    }
    legs.push({ from, to: from + part.length - 1, part, gains, acts, totals: last.totals, rank: last.rank, was: part[0].was });
  }
  const step = clamp(27 / Math.max(1, legs.length), 1.5, 2.7), n = ids.length, top = Math.max(1, ...Object.values(rounds.at(-1)?.totals || {}));
  const who = (id) => id === me ? "You" : players.find((p) => p.id === id).name, does = (id, they, you) => `${who(id)} ${id === me ? you : they}`;
  const right = (r) => ids.filter((id) => r.picks[id]?.correct), found = [];
  legs.forEach((leg, k) => {
    const [lead, second] = leg.rank, final = k === legs.length - 1, gap = n > 1 ? leg.totals[lead] - leg.totals[second] : top;
    const passed = k > 0 && leg.was[0] !== lead && leg.totals[lead] > 0, turn = passed && leg.part.find((r) => r.was[0] !== lead && r.rank[0] === lead);
    if (final) {
      const call = n === 1 ? "You made it!" : !leg.totals[lead] ? "Nobody scored!" : !gap ? `${who(lead)} and ${second === me ? "you" : who(second)} tied!` : passed ? `${does(lead, "steals", "steal")} it at the end!` : gap < top * .065 ? `${does(lead, "just holds", "just hold")} on!` : `${does(lead, "takes", "take")} it!`;
      return found.push({ k, worth: 99, round: turn || leg.part.at(-1), call });
    }
    if (passed) return found.push({ k, worth: 5 + k / legs.length, round: turn, call: `${does(lead, "takes", "take")} the lead!` });
    if (n < 3) return;
    const nobody = size === 1 && !right(leg.part[0]).length, lone = leg.part.find((r) => right(r).length === 1);
    if (nobody) return found.push({ k, worth: 4.5, fell: true, round: leg.part[0], call: "Nobody got this one!" });
    if (lone) return found.push({ k, worth: 4, round: lone, call: `Only ${right(lone)[0] === me ? "you" : who(right(lone)[0])} got it!` });
    const [climber, up] = leg.rank.map((id) => [id, leg.was.indexOf(id) - leg.rank.indexOf(id)]).sort((a, b) => b[1] - a[1])[0];
    if (k && up >= 2) found.push({ k, worth: 3, round: leg.part.at(-1), call: `${does(climber, "jumps", "jump")} to ${ordinal(leg.rank.indexOf(climber))}!` });
  });
  const moments = new Map();
  for (const m of found.sort((a, b) => b.worth - a.worth)) if (moments.size < 4 && ![...moments.keys()].some((k) => Math.abs(k - m.k) < 2)) moments.set(m.k, { ...m, hold: clamp(2.4 + String(m.round.prompt).length / 40, 3.2, 6) });
  return { legs, step, moments, top, end: INTRO + legs.length * step + .5 };
}

// ---- The drawings ----
const PARTS = { sky: "race/sky", "house-a": "race/house-a", "house-b": "race/house-b", palm: "race/palm", lamp: "race/lamp", flags: "race/flags", podium: "race/podium", puff: "frames/parts/puff", star: "frames/parts/star", joy: "frames/parts/joy", lola: "frames/parts/lola", kid: "frames/parts/kid", laugh: "frames/parts/laugh" };
const cache = new Map();
const picture = (path) => { if (!cache.has(path)) { const img = new Image(); img.src = `assets/${path}.webp`; cache.set(path, img.decode().then(() => img, (error) => { cache.delete(path); throw error; })); } return cache.get(path); };
async function load(casts) {
  const names = [...Object.entries(PARTS), ...[...new Set(casts)].flatMap((cast) => ["run", "trip", "win"].map((pose) => [`${cast}.${pose}`, `race/${cast}-${pose}`]))];
  const art = Object.fromEntries(await Promise.all(names.map(async ([name, path]) => [name, await picture(path)])));
  await document.fonts?.load('700 20px "Fredoka Local"').catch(() => {});
  art.crowd = [art.joy, art.lola, art.kid, art.laugh];
  return art;
}

function start(host, game) {
  const { players, rounds, me, calm } = game, art = game.art, ids = players.map((p) => p.id), who = new Map(players.map((p) => [p.id, { ...p, art: { run: art[`${p.cast}.run`], trip: art[`${p.cast}.trip`], win: art[`${p.cast}.win`] } }])), names = new Map(players.map((p) => [p.id, p.id === me ? "You" : p.name]));
  const { legs, step, moments, top, end: END } = plan(rounds, players, me), LEAP = Math.min(.95, step * .8), FALL = Math.min(1.35, step * .6);
  const scored = Object.values(legs.at(-1)?.totals || {}).some(Boolean), canvas = host.querySelector("canvas"), c = canvas.getContext("2d"), $ = (q) => host.querySelector(q);
  let W = 0, H = 0, DPR = 1, V = null, pan = 0, lift = 0, zoom = 1, bits = [], state;
  // When each answer lands: the fastest player first. When nobody got it, they all trip together.
  const acts = new Map(ids.map((id) => [id, legs.flatMap((leg, k) => {
    const act = leg.acts[id], given = ids.filter((x) => leg.acts[x]).sort((a, b) => leg.acts[a].ms - leg.acts[b].ms); if (!act) return [];
    return [{ at: INTRO + k * step + step * (moments.get(k)?.fell ? .3 : .12 + .3 * given.indexOf(id) / Math.max(1, ids.length - 1)), gain: leg.gains[id], ok: act.ok }];
  })]));
  const scoreAt = (id, t) => acts.get(id).reduce((sum, a) => sum + a.gain * ease(span(t, a.at, a.at + LEAP)), 0);
  const standing = (t) => { const now = new Map(ids.map((id) => [id, scoreAt(id, t)])); return { now, rank: ids.slice().sort((a, b) => Math.round(now.get(b) - now.get(a)) || ids.indexOf(a) - ids.indexOf(b)) }; };
  // A full room has 20 players: the race shows the first few places, and always you.
  const onScreen = (rank) => { const list = rank.slice(0, W > 640 ? 6 : 5); if (me && !list.includes(me) && ids.includes(me)) list[list.length - 1] = me; return list; };
  const label = (name, room) => name.length * .56 <= room * 1.35 ? name : name.split(" ")[0].length * .56 <= room * 1.35 ? name.split(" ")[0] : `${name.slice(0, Math.floor(room * 2))}…`;

  const wide = () => W > H * 1.1;
  const slots = () => wide() ? [0, -.86, .86, -1.62, 1.62, -.42] : [0, -.64, .64, -.98, .98, -.3];
  // Road x (0 is the middle), height above the ground and distance from the camera, to the screen. The leader runs at distance 1.
  const view = () => { const tall = !wide(); return { U: tall ? Math.min(W * .52, H * .28) : Math.min(W * .3, H * .48), hy: H * (tall ? .36 : .37), feet: H * (tall ? .87 : .93), wide: tall ? .92 : .76, R: tall ? 1.5 : 2.35, cx: W * (tall ? .5 : .555) }; };
  const at = (x, h, z) => [V.cx + (x - pan) * V.U / z, V.hy + (V.feet - V.hy) / z - h * V.U / z];

  function sprite(img, x, h, z, w, { rot = 0, sx = 1, sy = 1, flip = 1, alpha = 1, ax = .5, ay = 1 } = {}) {
    if (!img || z < .2) return; const [px, py] = at(x, h, z), k = w * V.U / z, tall = k * img.height / img.width;
    if (px + k < 0 || px - k > W || alpha <= 0) return;
    c.save(); c.globalAlpha = alpha; c.translate(px, py); c.rotate(rot); c.scale(sx * flip, sy); c.drawImage(img, -k * ax, -tall * ay, k, tall); c.restore();
  }
  function shade(x, z, w, alpha) { const [px, py] = at(x, 0, z), r = w * V.U / z / 2; c.save(); c.globalAlpha = alpha; c.fillStyle = "#4a2410"; c.beginPath(); c.ellipse(px, py - r * .06, r, r * .2, 0, 0, 7); c.fill(); c.restore(); }

  const SPEED = 1.55, FAR = 15, END_Z = 70; // the road runs away from the camera
  function road(run) {
    const sky = art.sky, hy = V.hy, k = Math.max((wide() ? 1.12 : 1) * W / sky.width, hy * 1.06 / (sky.height * .485)), sw = sky.width * k, sh = sky.height * k;
    c.drawImage(sky, V.cx - sw / 2 - pan * 14, hy - sh * .485 + 2, sw, sh);
    const edge = (x, z) => at(x, 0, z), quad = (x0, x1, z0, z1, color) => { const a = edge(x0, z0), b = edge(x1, z0), d = edge(x1, z1), e = edge(x0, z1); c.fillStyle = color; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.lineTo(...d); c.lineTo(...e); c.fill(); };
    const ground = c.createLinearGradient(0, hy, 0, H); ground.addColorStop(0, "#8fbf57"); ground.addColorStop(.25, "#6fae45"); ground.addColorStop(1, "#4d8c33"); c.fillStyle = ground; c.fillRect(0, hy, W, H - hy);
    const near = .32, R = V.R;
    quad(-R - .14, R + .14, END_Z, near, "#d9c39a"); // the curb
    const dirt = c.createLinearGradient(0, hy, 0, H); dirt.addColorStop(0, "#dba673"); dirt.addColorStop(.3, "#c98a55"); dirt.addColorStop(1, "#a9663a"); quad(-R, R, END_Z, near, dirt);
    for (let i = 0; i < 9; i++) { // soft lighter bands
      const z = near + ((i * 1.96 + run) % 17.6), far = Math.min(FAR, z + 1.1); if (z > FAR) continue; const y0 = edge(0, z)[1], y1 = edge(0, far)[1], g = c.createLinearGradient(0, y1, 0, y0), light = .2 * (1 - z / FAR);
      g.addColorStop(0, "rgba(255, 222, 170, 0)"); g.addColorStop(.5, `rgba(255, 222, 170, ${light})`); g.addColorStop(1, "rgba(255, 222, 170, 0)"); quad(-R, R, far, z, g);
    }
    c.globalAlpha = .55; for (const x of [-.34, .34]) for (let i = 0; i < 12; i++) { const z = near + ((i * 1.2 + run) % 14.4); if (z < FAR) quad(x * R - .02, x * R + .02, z + .6, z, "#fff3dd"); } c.globalAlpha = 1; // chalk lanes
    for (let i = 0; i < 46; i++) { // stones and darker patches, so the speed shows
      const z = near + ((noise(i) * 14 + run) % 14), x = (noise(i + 90) * 2 - 1) * R * .96, [px, py] = edge(x, z), r = (.012 + .03 * noise(i + 40)) * V.U / z; if (py > H + 20) continue;
      c.fillStyle = i % 3 ? "rgba(110, 62, 32, .35)" : "#cfb596"; c.beginPath(); c.ellipse(px, py, r * (i % 3 ? 2.6 : 1), r * (i % 3 ? .5 : .6), 0, 0, 7); c.fill();
    }
    return R;
  }

  // Everything beside the road, coming in from behind the camera on both sides.
  const SIDE = [["house-a", 1.95], ["lamp", .85], ["house-b", 1.95], ["crowd", 0], ["palm", 1.55], ["house-a", 1.95], ["crowd", 1], ["house-b", 1.95], ["lamp", .85], ["crowd", 2], ["palm", 1.55], ["crowd", 3]];
  function beside(run, R, t) {
    const gap = 1.02, all = SIDE.length * gap, list = [];
    for (const side of [-1, 1]) SIDE.forEach(([kind, size], i) => {
      const z = .3 + ((i * gap + (side > 0 ? gap * 5.5 : 0) + run) % all); if (z > FAR) return;
      const alpha = 1 - span(z, all - 2, all);
      if (kind === "crowd") { const pal = art.crowd[(size + (side > 0 ? 2 : 0)) % art.crowd.length], hop = Math.abs(Math.sin(t * 7 + i * 2 + side)); list.push([z, () => { shade(side * (R + .3), z, .4, .3 * alpha); sprite(pal, side * (R + .3), .09 * hop, z, pal.width / pal.height * .8, { alpha, flip: side, sy: 1 - .05 * (1 - hop) }); }]); }
      else list.push([z, () => sprite(art[kind], side * (R + (kind.startsWith("house") ? 1.05 : .5)), 0, z, size, { alpha, flip: side < 0 ? 1 : -1, rot: kind === "palm" ? .015 * Math.sin(t * 1.4 + i) : 0 })]);
    });
    for (let i = 0; i < 4; i++) { const z = .3 + ((i * 3.4 + run) % 13.6); list.push([z + .01, () => sprite(art.flags, 0, wide() ? 2.35 : 2.75, z, (R + .9) * 2, { ay: 0, alpha: Math.min(span(z, .75, 1.15), 1 - span(z, 11, 13.6)), rot: .006 * Math.sin(t * 2 + i) })]); }
    return list;
  }

  function racer(r, t, rank) {
    const fade = r.show; if (fade < .02) return;
    const p = who.get(r.id), size = V.wide * p.art.run.width / 250, head = size * p.art.run.height / p.art.run.width, list = acts.get(r.id), k = list.findLastIndex((a) => t >= a.at), act = list[k], since = act ? t - act.at : 9, done = t > END + .1;
    const leap = act?.ok ? bump(span(since, 0, LEAP * .8)) : 0, fall = act && !act.ok && !done ? span(since, 0, FALL) : 1;
    const start = span(t, INTRO, INTRO + .4), beat = ((t + r.phase * HOP) / HOP) % 1, up = Math.sin(beat * Math.PI), low = 1 - Math.min(1, up * 3.2);
    let h = start * (.13 * up + .42 * leap), sy = 1 - start * .11 * low + .1 * leap, sx = 1 + start * .07 * low - .05 * leap, rot = start * .05 * Math.sin((t + r.phase * HOP) / HOP * Math.PI), img = p.art.run, side = 1;
    if (!start) { sy = 1 + .025 * Math.sin(t * 9 + r.phase * 9) - .12 * bump(span(t, INTRO - .5, INTRO)); }
    if (fall < 1) { // catches the sack with a foot, lands on the face, lies there, gets up
      img = p.art.trip; side = r.x > -.1 ? -1 : 1; const hop = h, down = span(fall, 0, .3), rest = span(fall, .3, .74), rise = span(fall, .74, 1);
      h = .2 * bump(down) + (rise ? .12 * bump(rise) : 0) + hop * (1 - span(fall, 0, .15) + span(rise, .6, 1)); rot = -side * .3 * out(down) * (1 - rise); sy = 1 - .26 * bump(span(fall, .24, .42)) - .1 * (rest && !rise ? 1 : 0); sx = 1 + .2 * bump(span(fall, .24, .42));
      if (rise > .55) { img = p.art.run; side = 1; }
      if (down === 1 && !state.dusty.has(act)) { state.dusty.add(act); for (let i = 0; i < 6; i++) bits.push({ img: art.puff, x: r.x + (i - 2.5) * .15, h: .03, z: r.z - .02, vx: (i - 2.5) * .35, vy: .22, size: .2 + .1 * noise(i + t), born: t, life: .8 }); }
    }
    if (done && rank === 0 && scored) { img = p.art.win; h = .34 * Math.abs(Math.sin((t - END) * 4.2)); sy = 1 + .06 * Math.sin((t - END) * 8.4); sx = 1; rot = 0; }
    shade(r.x, r.z, V.wide * .8 * (1 - .4 * clamp(h)), .34 * fade);
    sprite(img, r.x, h, r.z, size * img.width / p.art.run.width, { rot, sx, sy, alpha: fade, flip: side, ax: img === p.art.trip ? .63 : .5 });
    if (fall < .8 && fall > .3) for (let i = 0; i < 3; i++) { const a = t * 5 + i * 2.1; sprite(art.star, r.x + .34 * V.wide * Math.cos(a) - side * .12, head * .92 + .06 * Math.sin(a), r.z, .15 * V.wide, { ay: .5, alpha: fade }); }
    const k0 = V.U / r.z, bib = (fall < 1 && img === p.art.trip) ? 0 : 1; // the name is a cloth number on the sack, so no face is ever covered
    if (bib && r.z < 5) {
      const [px, py] = at(r.x, h + head * .22 * sy, r.z), room = V.wide * .74 * k0; let fs = V.wide * .15 * k0;
      c.save(); c.globalAlpha = fade; c.translate(px, py); c.rotate(rot); const font = () => { c.font = `700 ${fs}px "Fredoka Local", sans-serif`; };
      font(); const text = label(names.get(r.id), room / fs); fs *= Math.min(1, room / c.measureText(text).width); font(); const w = Math.max(fs * 2.6, c.measureText(text).width + fs * .9);
      c.fillStyle = r.id === me ? "#ffc93c" : "#fff4dc"; c.beginPath(); c.roundRect(-w / 2, -fs * .8, w, fs * 1.6, fs * .28); c.fill(); c.fillStyle = "#2b2a3a"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, 0, fs * .06); c.restore();
    }
    const show = act ? bump(span(since, 0, 1.25)) : 0; // right or wrong, beside the head
    if (show > .02 && t < END) { const [px, py] = at(r.x + size * .5, h + head * .98 * (fall < 1 ? .85 : 1), r.z), q = V.wide * .13 * k0 * Math.min(1, show * 2.4); c.save(); c.globalAlpha = fade; c.translate(px, py); c.fillStyle = act.ok ? "#1fae7c" : "#e2493b"; c.beginPath(); c.arc(0, 0, q, 0, 7); c.fill(); c.strokeStyle = "#fff"; c.lineWidth = q * .3; c.lineCap = c.lineJoin = "round"; c.beginPath(); if (act.ok) { c.moveTo(-q * .45, 0); c.lineTo(-q * .1, q * .36); c.lineTo(q * .48, -q * .36); } else { c.moveTo(-q * .36, -q * .36); c.lineTo(q * .36, q * .36); c.moveTo(q * .36, -q * .36); c.lineTo(-q * .36, q * .36); } c.stroke(); c.restore(); }
  }

  function ribbon(t) { // it comes in from behind the camera, stretches across the road, and the winner breaks it
    const z = lerp(.34, .93, span(t, END - 1.7, END)), broke = span(t, END, END + 1.3); if (t < END - 1.7 || broke === 1) return;
    const R = V.R, h = .56, half = (side) => {
      const n = 14, pts = []; for (let i = 0; i <= n; i++) { const u = i / n, free = broke * u, x = side * R * (1 - u * (1 - broke * .75)); pts.push(at(x, h - .1 * Math.sin(u * 1.57) - free * .75 * broke + .09 * free * Math.sin(u * 9 - t * 16), z)); }
      const thick = .14 * V.U / z; c.beginPath(); pts.forEach(([x, y], i) => c[i ? "lineTo" : "moveTo"](x, y)); pts.slice().reverse().forEach(([x, y]) => c.lineTo(x, y + thick)); c.closePath(); const g = c.createLinearGradient(0, pts[0][1], 0, pts[n][1] + thick); g.addColorStop(0, "#f0463a"); g.addColorStop(1, "#c4241c"); c.fillStyle = g; c.globalAlpha = 1 - span(broke, .7, 1); c.fill(); c.globalAlpha = 1; };
    half(-1); half(1);
  }

  function draw() {
    V = view(); const t = state.t, run = state.roll;
    c.setTransform(DPR, 0, 0, DPR, 0, 0); c.imageSmoothingQuality = "high"; c.clearRect(0, 0, W, H);
    c.save(); c.translate(W / 2, H * .55); c.scale(zoom, zoom); c.translate(-W / 2, -H * .55 - lift * H);
    const R = road(run), list = beside(run, R, t);
    if (!state.over) { const { rank } = standing(t); for (const r of state.racers.values()) list.push([r.z, () => racer(r, t, rank.indexOf(r.id))]); }
    for (const b of bits) list.push([b.z, () => { const a = (t - b.born) / b.life; sprite(b.img, b.x + b.vx * a, b.h + b.vy * a, b.z, b.size * (.5 + a * .7), { alpha: .9 * (1 - a), ay: .5 }); }]);
    if (t > END - 1.7 && !state.over) list.push([lerp(.34, .93, span(t, END - 1.7, END)), () => ribbon(t)]);
    list.sort((a, b) => b[0] - a[0]).forEach(([, paint]) => paint());
    c.restore(); if (!calm) confetti(t);
  }
  const COLORS = ["#ffc93c", "#3ddba7", "#ff7a68", "#5aa9ff", "#fff1d0"];
  function confetti(t) {
    const a = t - state.party; if (a < 0 || a > AFTER || !scored) return;
    for (let i = 0; i < 130; i++) {
      const fall = a - noise(i + 7) * .25, x = W * (.5 + (noise(i) - .5) * (.3 + 1.6 * out(clamp(a / 1.1)))), y = H * (.6 - (.3 + .32 * noise(i + 50)) * out(clamp(fall / .7)) + .13 * Math.max(0, fall - .4) ** 1.4); if (fall < 0 || y > H + 20) continue;
      const s = 5 + 7 * noise(i + 20), turn = t * (3 + 5 * noise(i + 60)) + i; c.save(); c.translate(x + 14 * Math.sin(turn), y); c.rotate(turn); c.scale(1, Math.cos(turn * 1.7)); c.fillStyle = COLORS[i % 5]; c.fillRect(-s / 2, -s / 3, s, s * .66); c.restore();
    }
  }

  // ---- Time ----
  function reset() {
    state = { t: 0, hold: 0, seen: new Set(), playing: false, over: false, roll: 0, heard: -1, party: END, cheered: false, dusty: new Set(), racers: new Map(ids.map((id, i) => [id, { id, z: 0, slot: 0, x: 0, vz: 0, vs: 0, show: 0, phase: noise(i + 3) }])) };
    bits = []; pan = lift = 0; zoom = 1; shown = ""; card(null); advance(0);
  }
  const pull = (now, to, v, stiff, dt) => { v += ((to - now) * stiff - v * 2 * Math.sqrt(stiff)) * dt; return [now + v * dt, v]; };
  function advance(real) { // seconds on the clock; the race itself slows down at the big moments
    const k = Math.floor((state.t - INTRO) / step), m = moments.get(k);
    if (m && !state.seen.has(k) && state.t >= INTRO + (k + (m.fell ? .3 + .72 / step : .84)) * step) { state.seen.add(k); state.hold = m.hold; card(m); game.sound?.("streak"); }
    const slow = state.hold > 0; if (slow) { state.hold -= real; if (state.hold <= 0) card(null); }
    const dt = real * (slow ? .07 : state.t > END && state.t < END + .5 ? .35 : 1); state.t += dt; V = view();
    const t = state.t; if (t >= INTRO) state.roll += dt * SPEED * (1 - span(t, END + .2, END + 1.6));
    const { now, rank } = standing(t), list = onScreen(rank), lead = now.get(rank[0]), place = slots(), warm = span(t, INTRO, INTRO + 1.4), line = onScreen(ids);
    let focus = 0;
    ids.forEach((id) => {
      const r = state.racers.get(id), n = list.indexOf(id), i = Math.max(0, line.indexOf(id)), z0 = wide() ? 1.45 : 1.3 + (i % 2) * .75;
      const zTo = lerp(z0, 1 + Math.max(0, n) * .045 + 2.5 * (1 - Math.exp((now.get(id) - lead) / (top * .4))), warm), slotTo = lerp((i - (line.length - 1) / 2) * (wide() ? Math.min(.8, 2.84 / (line.length - 1 || 1)) : Math.min(.4, 1.32 / (line.length - 1 || 1))), place[n < 0 ? place.length - 1 : n], warm);
      if (!r.z) { r.z = z0; r.slot = slotTo; r.show = n < 0 ? 0 : 1; }
      [r.z, r.vz] = pull(r.z, zTo, r.vz, t > END ? 5 : 22, dt); [r.slot, r.vs] = pull(r.slot, slotTo, r.vs, 13, dt); r.show = clamp(r.show + (n < 0 ? -3 : 3) * dt);
      r.x = clamp(r.slot * r.z ** .82, .42 - V.R, V.R - .42); if (!n) focus = r.x * .35 * warm;
    });
    pan += (focus - pan) * Math.min(1, dt * 3);
    zoom += ((slow && !wide() ? 1.04 : 1) - zoom) * Math.min(1, real * 5); lift += ((slow ? wide() ? .15 : .2 : 0) - lift) * Math.min(1, real * 5);
    bits = bits.filter((b) => t - b.born <= b.life);
    const mine = acts.get(me) || [], heard = mine.findLastIndex((a) => t >= a.at); if (heard > state.heard) { state.heard = heard; game.sound?.(mine[heard].ok ? "right" : "wrong"); }
    board(rank, list, t); if (t > END + AFTER) finish();
  }
  function finish() { // the street stays alive behind the podium
    if (state.over) return;
    Object.assign(state, { over: true, playing: false, party: state.t + 1.7 }); pan = lift = 0; zoom = 1; bits = []; card(null); draw(); game.onEnd?.(); if (!calm) kick();
  }
  // Reduced motion: no racing, just a still picture of each big moment and of the finish.
  let timer = 0;
  function slides() {
    state.hold = 0; card(null);
    for (let i = 0; i < 6000 && state.hold <= 0 && state.t < END + 1.2; i++) advance(1 / 60);
    if (state.hold > 0) lift = wide() ? .15 : .2;
    draw(); timer = setTimeout(state.t < END + 1.2 ? slides : finish, 1000 * (state.hold > 0 ? state.hold + 1 : 3));
  }
  let last = 0, asked = 0, alive = true;
  const kick = () => { if (!asked) { last = 0; asked = requestAnimationFrame(frame); } };
  function frame(clock) {
    asked = 0; if (!alive || !canvas.isConnected) return;
    const dt = last ? Math.min(.05, (clock - last) / 1000) : 0; last = clock;
    try {
      if (state.over) { state.t += dt; if (canvas.getBoundingClientRect().bottom > 0) draw(); } else if (state.playing) { advance(dt); if (!state.over) draw(); }
    } catch (error) { console.error("race", error); if (state.over) return; finish(); }
    if ((state.playing || state.over) && !asked) asked = requestAnimationFrame(frame);
  }

  // ---- The words on top: places, countdown, big moments ----
  const face = (id) => `<img src="${who.get(id).face}" alt="">`, people = (list, tag) => list.map((id) => `<li data-id="${ids.indexOf(id)}" class="${tag(id)}">${face(id)}<span></span></li>`).join("");
  const write = (box) => box.querySelectorAll("li").forEach((li) => { li.querySelector("span").textContent = names.get(ids[li.dataset.id]); });
  let shown = "";
  $(".rc-places").innerHTML = people(ids, (id) => id === me ? "is-me" : ""); write($(".rc-places")); $(".rc-places").querySelectorAll("li").forEach((li) => li.prepend(document.createElement("b")));
  function board(rank, list, t) {
    const key = `${rank} ${list} ${t < INTRO}`, count = $(".rc-count"), left = INTRO - t, leg = legs[clamp(Math.floor((t - INTRO) / step), 0, legs.length - 1)];
    if (key !== shown) { shown = key; $(".rc-places").style.setProperty("--of", list.length); $(".rc-places").classList.toggle("is-few", list.length < 4); $(".rc-places").querySelectorAll("li").forEach((li) => { const id = ids[li.dataset.id], n = list.indexOf(id); li.classList.toggle("is-out", n < 0); if (n >= 0) li.style.setProperty("--n", n); li.querySelector("b").textContent = t < INTRO ? "" : rank.indexOf(id) + 1; }); }
    const word = t < INTRO ? "On your marks" : t > END ? "Finish!" : `Question ${leg.to + 1} of ${rounds.length}`; if ($(".rc-step").textContent !== word) $(".rc-step").textContent = word;
    $(".rc-bar i").style.transform = `scaleX(${span(t, INTRO, END)})`;
    const big = left > .7 && left < 2.8 ? String(Math.ceil((left - .7) / .7)) : left > -.6 && left <= .7 ? "GO!" : "";
    if (count.dataset.word !== big) { count.dataset.word = big; count.textContent = big; count.classList.remove("is-in"); void count.offsetWidth; if (big) { count.classList.add("is-in"); game.sound?.(big === "GO!" ? "go" : "count"); } }
    if (t > END && !state.cheered && !state.over) { state.cheered = true; const total = legs.at(-1).totals, [a, b] = rank; say(ids.length === 1 ? "Finished!" : !scored ? "Nobody scored!" : total[a] === total[b] ? "It's a tie!" : `${names.get(a)} ${a === me ? "win" : "wins"} the race!`); }
  }
  function say(text) { const call = $(".rc-call"); call.classList.toggle("is-in", !!text); if (text) call.textContent = text; }
  function card(m) {
    const box = $(".rc-card"); $(".rc-talk").classList.toggle("is-in", !!m); say(m?.call); if (!m) return;
    const r = m.round, got = ids.filter((id) => r.picks[id]?.correct).length;
    box.innerHTML = `<small>Question ${rounds.indexOf(r) + 1}</small><p></p><strong>${r.answer}</strong>${ids.length > 6 ? `<em>${got} of ${ids.length} got it</em>` : `<ul>${people(r.rank, (id) => r.picks[id]?.correct ? "is-hit" : "is-miss")}</ul>`}`;
    box.querySelector("p").textContent = r.prompt; write(box);
  }

  function fit() { const box = canvas.getBoundingClientRect(); DPR = Math.min(window.devicePixelRatio || 1, 2); W = box.width || 1; H = box.height || 1; canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR); }
  fit(); reset(); draw();
  const watch = new ResizeObserver(() => { fit(); draw(); }); watch.observe(canvas);
  return {
    play() { if (state.over) reset(); state.playing = true; if (calm) slides(); else kick(); },
    toggle() { if (state.over) return false; state.playing = !state.playing; clearTimeout(timer); if (state.playing) { if (calm) slides(); else kick(); } return state.playing; },
    skip() { clearTimeout(timer); finish(); },
    stop() { alive = false; clearTimeout(timer); watch.disconnect(); },
    to(seconds) { for (let i = 0; i < seconds * 60 && !state.over; i++) advance(1 / 60); if (!state.over) draw(); } // for checks: run on by this much
  };
}
window.CSC_RACE = { plan, load, start };
})();

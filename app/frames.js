// The nine avatar borders, drawn live: each has its own movement, built from a few painted cut-outs (assets/frames/parts).
// A draw function gets the canvas and a moment t from 0 to 1. Everything is in fractions of the frame's width with the
// centre at 0,0; the avatar's opening is .21 in radius and the picture ends at .5.
(() => {
const TAU = Math.PI * 2, UP = -Math.PI / 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const span = (t, a, b) => clamp((t - a) / (b - a));
const ease = (x) => x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;
const out = (x) => 1 - (1 - x) ** 3;
const back = (x) => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2;
const bump = (x) => Math.sin(clamp(x) * Math.PI);
const P = {}; // the cut-out parts
let PX = 480; // the size being drawn, in pixels
const at = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];
function put(c, img, x, y, w, rot = 0, o = {}) { // o: ax, ay anchor; sx, sy squash; alpha
  const h = w * img.height / img.width;
  c.save(); c.globalAlpha *= o.alpha ?? 1; c.translate(x, y); c.rotate(rot); c.scale(o.sx ?? 1, o.sy ?? 1);
  c.drawImage(img, -w * (o.ax ?? .5), -h * (o.ay ?? .5), w, h); c.restore();
}
function tube(c, r, w, base, light, dark) { // a smooth clay ring
  const g = c.createRadialGradient(0, 0, r - w / 2, 0, 0, r + w / 2);
  g.addColorStop(0, dark); g.addColorStop(.38, base); g.addColorStop(.62, light); g.addColorStop(.8, base); g.addColorStop(1, dark);
  c.beginPath(); c.arc(0, 0, r, 0, TAU); c.lineWidth = w; c.strokeStyle = g; c.stroke();
}
// Bend a straight picture along a path: path(u) gives x, y; width(u) scales the thickness. Thin slices, slightly overlapped.
function bend(c, img, path, thick, u0 = 0, u1 = 1, flip = 1, n = 150) {
  n = Math.min(n, Math.ceil(PX / 2.5)); const e = 1 / n; // fewer slices when it is drawn small
  for (let i = 0; i < n; i++) {
    const a = u0 + (u1 - u0) * i * e, b = u0 + (u1 - u0) * (i + 1) * e;
    const [x0, y0] = path(a), [x1, y1] = path(b), len = Math.hypot(x1 - x0, y1 - y0), h = thick((a + b) / 2);
    c.save(); c.translate(x0, y0); c.rotate(Math.atan2(y1 - y0, x1 - x0)); c.scale(1, flip);
    const sw = Math.max(1, (b - a) * img.width + 1.5); c.drawImage(img, Math.min(a * img.width, img.width - sw), 0, sw, img.height, 0, -h / 2, len * 1.35, h); c.restore();
  }
}

// Rainbow Road: a jeepney laps a ring of toy blocks, which sink and spring up under it, then it takes off and flips.
const HUES = ["#ff6b57", "#ff9a3c", "#ffd23f", "#5fd068", "#2cc7b5", "#5aa9ff"], tint = new Map();
function tinted(img, color) {
  const key = img.src + color; // borders share colours, not pictures
  if (!tint.has(key)) {
    const k = document.createElement("canvas"); k.width = img.width; k.height = img.height; const x = k.getContext("2d");
    x.drawImage(img, 0, 0); x.globalCompositeOperation = "multiply"; x.fillStyle = color; x.fillRect(0, 0, k.width, k.height);
    x.globalCompositeOperation = "destination-in"; x.drawImage(img, 0, 0); tint.set(key, k);
  }
  return tint.get(key);
}
function rainbow(c, t) {
  const N = 18, IN = .206, H = .076, JW = .246;
  const jump0 = .7, land = .87, fly = span(t, jump0, land), after = (t - land + 1) % 1;
  // The lap: quick start, a short roll-up to the ramp at the top, then the jump carries it over the top.
  const lap = t < jump0 ? .06 + .86 * (t / jump0) : t < land ? .92 + .1 * fly : 1.02 + .04 * span(t, land, 1) ** 3;
  const theta = UP + TAU * lap;
  const air = t >= jump0 && t < land;
  tube(c, IN + .006, .022, "#24324f", "#3a4d78", "#17213a");
  for (let i = 0; i < N; i++) {
    const a = UP + TAU * i / N; let d = Math.atan2(Math.sin(a - theta), Math.cos(a - theta)); // + is ahead of the jeepney
    let lift = 0, glow = 0;
    if (!air) { const near = Math.exp(-((d / .2) ** 2)); lift -= .012 * near; }
    if (!air && d < 0) { const past = -d / .28; lift += .02 * Math.exp(-past * .9) * Math.sin(Math.min(past, 6) * 1.9); glow = Math.exp(-past * .55); }
    // Landing: a ripple runs down both sides from the top.
    const far = Math.abs(Math.atan2(Math.sin(a - UP - .5), Math.cos(a - UP - .5))) / Math.PI, wave = span(after, 0, .3) * 1.35 - far;
    if (after < .3 && wave > 0 && wave < .5) { lift += .03 * bump(wave / .5); glow = Math.max(glow, bump(wave / .5)); }
    const [x, y] = at(IN + lift, a), img = tinted(P.block, HUES[i % 6]), w = TAU * (IN + H * .62) / N * .97;
    c.save(); c.translate(x, y); c.rotate(a - UP); c.drawImage(img, -w / 2, -H, w, H); c.restore();
    if (glow > .02) { c.save(); c.globalAlpha = .55 * glow; c.globalCompositeOperation = "screen"; c.translate(x, y); c.rotate(a - UP); c.drawImage(img, -w / 2, -H, w, H); c.restore(); }
  }
  const R = IN + H;
  if (!air) for (let k = 0; k < 3; k++) { // exhaust
    const q = (t * 14 + k / 3) % 1, a = theta - .4 - q * .24, [x, y] = at(R + .03 + q * .028, a);
    put(c, P.puff, x, y, .07 * bump(.12 + q * .88), a - UP);
  }
  const hop = air ? .012 * bump(fly) : 0, bounce = air ? 0 : .004 * Math.abs(Math.sin((theta - UP) * N / 2)), tilt = air ? -TAU * ease(fly) : .035 * Math.sin((theta - UP) * N / 2);
  const squash = after < .07 ? .2 * bump(after / .07) : 0, jh = JW * P.jeep.height / P.jeep.width;
  const [x, y] = at(R + jh / 2 + hop + bounce - .006 - squash * jh * .5, theta);
  put(c, P.jeep, x, y, JW * (1 - .06 * bump(fly)), theta - UP + tilt, { sx: 1 + squash * .6, sy: 1 - squash });
  const pop = span(t, .76, .95); // stars thrown out of the jump
  if (pop > 0 && pop < 1) for (let k = 0; k < 7; k++) {
    const a = UP + (k - 3) * .36, [sx, sy] = at(.3 + .16 * out(pop) - .02 * pop, a);
    put(c, P.star, sx, sy, (.05 + .018 * (k % 2)) * bump(Math.min(1, pop * 1.05)) , pop * 5 * (k % 2 ? 1 : -1));
  }
}

// Tidal: an octopus hugs the avatar. It squeezes, pops with ink, throws its arms wide, then wraps them back one by one.
function tidal(c, t) {
  const sq = bump(span(t, .36, .56)) ** .7 * (t < .5 ? 1 : 1 - span(t, .5, .53)), openAt = (k) => out(span(t, .5, .57)) * (1 - ease(span(t, .66 + k * .1, .84 + k * .1)));
  const sway = (k) => Math.sin(TAU * (t * 2 + k));
  tube(c, .219, .026, "#0f6f86", "#2aa7b4", "#0a4a63");
  // Short arms behind, waving in the water.
  [[-1, .62, 0], [1, .62, .5], [-1, 1.12, .3], [1, 1.12, .8]].forEach(([s, a0, ph]) => {
    const lift = Math.max(openAt(0), openAt(1)), amp = .16 + .1 * lift, L = .2 + .02 * lift;
    const path = (u) => { const a = UP + s * (a0 + u * (.42 + amp * Math.sin(TAU * (t * 2 + ph) - u * 2.4))), r = .245 + L * u - .06 * u * u; return at(r, a); };
    bend(c, P.stub, path, () => .078, 0, 1, -s, 70);
  });
  // The hugging arms.
  [-1, 1].forEach((s, k) => {
    const o = openAt(k), reach = 3.7 - 1.3 * o - .1 * sq + .05 * sway(k * .5), r0 = .258 - .016 * sq;
    const path = (u) => {
      const tip = Math.max(0, u - .76) / .24, a = UP + s * (.1 + u * reach - (1 - o) * .5 * tip * tip);
      return at(r0 + o * (.17 * u * u + .02 * Math.sin(u * 7 - t * 60) * u) + (1 - o) * .125 * tip ** 1.7 * (1 + .15 * sway(k * .5 + .2)), a);
    };
    bend(c, P.arm, path, (u) => (.1 + .012 * sq) * (1 + .45 * u), 0, 1, s > 0 ? 1 : -1);
  });
  // Ink from the squeeze.
  const ink = span(t, .5, .7);
  if (ink > 0 && ink < 1) { const g = out(Math.min(1, ink * 2.2)), [x, y] = at(.33 + .05 * g, Math.PI / 2); put(c, P.ink, x, y, .29 * g * (1 - ease(span(ink, .6, 1))) + .001, .5 * ink); }
  const o = Math.max(openAt(0), openAt(1)), shut = t > .37 && t < .505, head = shut ? P.shut : P.head;
  const w = .27, jump = .012 * bump(span(t, .5, .64));
  put(c, head, 0, -.217 - jump, w, .05 * Math.sin(TAU * t) * (1 - sq) , { ay: 1, sx: 1 + .12 * sq - .05 * bump(span(t, .5, .62)), sy: 1 - .13 * sq + .06 * bump(span(t, .5, .62)) });
}

// Starter Ring: a pencil draws the ring, flips over, and rubs it out again.
function starter(c, t) {
  const drawn = ease(span(t, .02, .38)), rub = ease(span(t, .64, .92)), turn = ease(span(t, .5, .61)) - ease(span(t, .93, 1));
  const end = drawn - rub, R = .25, W = .068;
  tube(c, .216, .02, "#f3dfb4", "#fff6df", "#cfae76");
  const pop = 1 + .035 * bump(span(t, .38, .46));
  if (end > .004) { c.save(); c.scale(pop, pop); bend(c, P.line, (u) => at(R, UP + TAU * u * 1.02), (u) => W * (1 + .035 * Math.sin(u * 47)), 0, end, 1, Math.max(4, Math.round(170 * end))); c.restore(); }
  const busy = (t > .02 && t < .38) || (t > .64 && t < .92), a = UP + TAU * end, scrib = busy ? Math.sin(t * TAU * 26) : 0;
  const lean = .42 * (1 - 2 * clamp(turn)), hop = .03 * (bump(span(t, .5, .61)) + bump(span(t, .93, 1)));
  const L = .23, w = L * P.pencil.width / P.pencil.height, [x, y] = at(R + .012 * scrib * (t > .5 ? 1.5 : .6) + hop, a);
  // Turn end over end about the middle, with the working end kept on the line.
  const dir = a + lean, mid = at(L / 2, dir); put(c, P.pencil, x + mid[0], y + mid[1], w, dir - UP + Math.PI * turn + .05 * scrib);
}
const lerp = (a, b, x) => a + (b - a) * x, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), frac = (x) => x - Math.floor(x);
// A plain clay strip to bend into a cord or a rim: dark edge, light on the outer side.
function strip(base, light, dark) {
  const k = document.createElement("canvas"); k.width = 64; k.height = 64; const x = k.getContext("2d"), g = x.createLinearGradient(0, 0, 0, 64);
  [[0, base], [.24, light], [.55, base], [1, dark]].forEach(([p, c]) => g.addColorStop(p, c)); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return k;
}
const strips = {}, clay = (k, ...c) => strips[k] ??= strip(...c);
function ball(c, x, y, r, base, light, dark) {
  const g = c.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r); g.addColorStop(0, light); g.addColorStop(.55, base); g.addColorStop(1, dark);
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = g; c.fill();
}

// Frost Ring: ice grows up both sides toward a shivering penguin, whose sneeze blows it all away.
function frost(c, t) {
  const PA = UP - .62, N = 15, SN = .7;
  tube(c, .222, .034, "#a9dcec", "#effbff", "#6aa9c8");
  for (let i = 0; i < N; i++) {
    const a = PA + TAU * (i + 1) / (N + 1), near = 1 - Math.abs(wrap(a - PA)) / Math.PI; // 1 beside the penguin
    const g = back(span(t, near * .5, .1 + near * .5)), blow = span(t, SN + .01 + (1 - near) * .09, SN + .2 + (1 - near) * .09);
    if (g <= 0 || blow >= 1) continue;
    const big = i % 2 === 0, img = big ? P.ice : P.ices, h = (big ? .155 : .1) * (1 + .12 * Math.sin(i * 2.7)), w = h * img.width / img.height;
    const shake = t < SN ? .035 * span(t, .58, SN) * Math.sin(t * TAU * 40 + i) : 0, [x, y] = at(.226 + .16 * out(blow), a);
    put(c, img, x, y + .12 * blow * blow, w * (1 - ease(blow)), a - UP + shake + (i % 2 ? 1 : -1) * blow * 2.2, { ay: 1, sy: Math.max(.01, g), sx: .6 + .4 * g });
  }
  const cold = t < SN ? span(t, .05, .5) : 0, inhale = ease(span(t, .6, SN - .01)) * (t < SN ? 1 : 0), boom = t >= SN ? 1 - out(span(t, SN, .88)) : 0;
  const img = t >= SN && t < .86 ? P.sneeze : P.penguin, H = .24, [x, y] = at(.232, PA);
  put(c, img, x + .0035 * cold * Math.sin(t * TAU * 44) * (t < .6 ? 1 : 0), y, H * img.width / P.penguin.height, PA - UP + .16 * inhale - .3 * boom, { ay: 1, sy: 1 + .1 * inhale - .12 * boom, sx: 1 - .05 * inhale + .1 * boom });
  if (t > SN && t < .83) for (let k = 0; k < 6; k++) { const q = span(t, SN, .83), [sx, sy] = at(.34 + .13 * out(q), PA + (k < 3 ? -.42 - k * .2 : .42 + (k - 3) * .2) * (.7 + .5 * q)); put(c, P.cloud, sx, sy, .07 * bump(.25 + q * .75), 0); }
}

// Breezy: the wind takes a paper pinwheel for a spin. The gecko on it ends up flying like a flag, then very dizzy.
function breezy(c, t) {
  const GO = .1, FULL = .36, EASE = .6, STOP = .76, TURNS = 4, area = (FULL - GO) / 2 + (EASE - FULL) + (STOP - EASE) / 2;
  const up = span(t, GO, FULL), down = span(t, EASE, STOP), v = t < EASE ? up : 1 - down; // v is the speed, 0 to 1
  const gone = up * up / 2 * (FULL - GO) + clamp(t - FULL, 0, EASE - FULL) + (down - down * down / 2) * (STOP - EASE);
  const swing = t > STOP ? .13 * Math.sin((t - STOP) * 52) * (1 - span(t, STOP, .97)) : -.07 * bump(span(t, .06, GO + .05)), turn = TAU * TURNS * gone / area + swing;
  for (let j = Math.round(3 * v); j >= 0; j--) put(c, P.wheel, 0, 0, .78, turn - j * .13, { sx: -1, alpha: j ? .32 - .07 * j : 1 }); // fainter copies trail behind it at speed
  const a = UP + turn, S = .185, flying = v > .42, dizzy = !flying && t > EASE && t < .95;
  if (flying) put(c, P.flag, ...at(.32, a), .26 * (1 + .08 * v), a - Math.PI / 2 + .14 + .08 * v + .09 * Math.sin(t * TAU * 34), { ax: .05, sy: -1 + .06 * Math.sin(t * TAU * 50) });
  else {
    const img = dizzy ? P.dizzy : P.gecko, wake = bump(span(t, .95, 1)), sway = dizzy ? .16 * Math.sin((t - .7) * 60) * (1 - span(t, .86, .95) * .6) : .03 * Math.sin(TAU * t * 5) * (1 - v) - .6 * v;
    put(c, img, ...at(.302, a), S * img.width / img.height, a - UP + sway, { ay: 1, sy: 1 + .1 * wake - .04 * v, sx: 1 - .06 * wake });
    if (dizzy && t > STOP - .04) for (let k = 0; k < 3; k++) { const q = TAU * (t * 9 + k / 3), [x, y] = at(.476, a + sway * .4); put(c, P.star, x + .09 * Math.cos(q), y + .012 * Math.sin(q), .036 * bump(span(t, STOP - .04, .96)) ** .5, q); }
  }
}

// Spark Ring: birds land on the electric wire beside a sleeping one. The fifth in a row is one too many: all of them are zapped.
function spark(c, t) {
  const ZAP = .5, CALM = .74, R = .245, H = .2, hit = t >= ZAP && t < CALM, buzz = hit ? 1 - span(t, .66, CALM) : 0;
  const LAND = [.13, .22, .3, .37], SPOT = [-.68, .68, -1.34, 1.34], FROM = [[-.2, -.47], [.2, -.47], [-.47, -.3], [.47, -.3]];
  const shock = (d, k) => d > 0 && d < .12 ? k * Math.exp(-d * 34) * Math.sin(d * 105) : 0; // how the wire answers a landing
  const dip = LAND.reduce((sum, l) => sum + shock(t - l, .03), shock(t - ZAP, -.03));
  c.save(); c.translate(.004 * buzz * Math.sin(t * TAU * 55), dip);
  tube(c, R, .046, "#3f86ee", "#86bcff", "#1f4fa8"); tube(c, .214, .014, "#24324f", "#3f5486", "#17213a");
  const glow = hit ? 1 - ease(span(t, ZAP + .03, CALM)) : 0; // the whole wire lights up at once
  if (glow) { c.save(); c.globalAlpha = glow; tube(c, R, .046, "#ffce3a", "#fff3b0", "#f0a01e"); c.restore(); }
  const bird = (img, a, up, rot, k, o) => put(c, img, ...at(R + .012 + up, UP + a), H * k * img.width / P.bird.height, a * .85 + rot, { ay: 1, ...o });
  const puffed = (a, k, i) => bird(P.zap, a, 0, .08 * buzz * Math.sin(t * TAU * 60 + i), k * (.86 + .16 * back(span(t, ZAP, ZAP + .05))));
  SPOT.forEach((a, i) => {
    const k = i < 2 ? .92 : .84, near = span(t, LAND[i] - .11, LAND[i]), off = .765 + i * .02, away = span(t, off, off + .11);
    if (near <= 0 || away >= 1) return;
    if (hit) return puffed(a, k, i);
    if (near < 1 || t >= CALM) { // flying in small from far away, or back out again
      const q = near < 1 ? out(near) : 1 - away * away, [x, y] = at(R + .012, UP + a), arc = near < 1 ? .03 * bump(near) : .05 * bump(away);
      return put(c, P.hop, lerp(FROM[i][0], x, q), lerp(FROM[i][1], y, q) - arc, H * k * lerp(.12, 1, q) * P.hop.width / P.bird.height, a * .85 * q + .12 * Math.sin(t * TAU * 30 + i), { ay: 1, sx: 1 - .16 * Math.abs(Math.sin(t * TAU * 24 + i)) });
    }
    const land = 1 - span(t, LAND[i], LAND[i] + .06), hop = LAND.reduce((sum, l) => sum + (l > LAND[i] ? bump(span(t, l, l + .06)) : 0), 0); // the others are bounced up by each new one
    bird(hop > .3 ? P.hop : P.bird, a, .024 * hop, .03 * Math.sin(TAU * (t * 4 + i * .3)), k, { sy: 1 - .2 * bump(land), sx: 1 + .14 * bump(land) });
  });
  if (hit) puffed(0, 1.05, 5);
  else { const br = Math.sin(TAU * t * 3), hop = LAND.reduce((sum, l) => sum + bump(span(t, l, l + .06)), 0), sink = bump(span(t, CALM, CALM + .08)); bird(P.nap, 0, .02 * hop, .03 * br, 1.08, { sy: 1 + .025 * br - .14 * sink, sx: 1 - .015 * br + .1 * sink }); }
  // The charge at the bottom: it grows with every bird, then lets go.
  const load = LAND.reduce((sum, l) => sum + back(span(t, l, l + .05)) / 4, 0) * (1 - ease(span(t, ZAP + .02, ZAP + .16))), shake = span(t, .4, ZAP) * (t < ZAP ? 1 : 0);
  if (hit) put(c, P.burst, 0, R, .3 * bump(.25 + .75 * span(t, ZAP, ZAP + .16)), t * 6);
  put(c, P.bolt, .006 * shake * Math.sin(t * TAU * 50), R + .012, .085 + .05 * load, .12 + .2 * shake * Math.sin(t * TAU * 38), { ay: .28 }); // hangs below the opening
  c.restore();
  if (hit) [-1.02, -.34, .34, 1.02, -1.9, 1.9].forEach((a, k) => { const q = frac((t - ZAP) * 8 + k * .4); put(c, P.bolt, ...at(.32 + .14 * q, UP + a), .075 * bump(.15 + q * .8) * buzz + .0001, a + .25); });
  if (t > .7 && t < .94) for (let k = 0; k < 3; k++) { const q = span(t, .72 + k * .03, .87 + k * .03); if (q > 0 && q < 1) put(c, P.puff, (k - 1) * .06, -.43 - .045 * q, .06 * bump(.1 + q * .9), 0); }
}

// Inferno: a little fire dragon runs round after its own tail, finally bites it, and sets the whole ring alight.
function inferno(c, t) {
  const BITE = .56, FREE = .76, bit = t >= BITE && t < FREE, hurt = bit ? span(t, BITE, BITE + .05) : 0;
  const lap = t < BITE ? .72 * (t / BITE) : t < FREE ? .72 + .02 * span(t, BITE, FREE) : .74 + .26 * (.5 * span(t, FREE, 1) + .5 * span(t, FREE, 1) ** 2), th = UP + TAU * lap + (bit ? .018 * Math.sin(t * TAU * 50) * (1 - span(t, .7, FREE)) : 0);
  let gap = .86 + .16 * Math.sin(t / BITE * TAU * 2 - 1.4); if (t > .47) gap = lerp(gap, .12, ease(span(t, .47, BITE))); if (t >= FREE) gap = lerp(.12, .86 + .16 * Math.sin(-1.4), out(span(t, FREE, .9)));
  tube(c, .216, .024, "#8f2a22", "#c9472f", "#571613");
  const heat = bit ? bump(span(t, BITE + .02, FREE)) : 0;
  for (let i = 0; i < 16; i++) { // the fire
    const a = th + TAU * i / 16, d = i / 16, f = bit ? bump(span(t, BITE + .02 + .06 * d, FREE - .05 + .05 * d)) : 0; if (f > .02) put(c, P.flame, ...at(.27, a), (.105 + .025 * (i % 2)) * f, a - UP + .12 * Math.sin(t * TAU * 12 + i), { ay: 1, sy: 1 + .15 * Math.sin(t * TAU * 16 + i * 2) });
  }
  const L = TAU - gap - .2, wave = (u) => .009 * Math.sin(u * 22 + t * TAU * 10) * (bit ? .4 : 1) * (.25 + u), R = .262, path = (u) => at(R + wave(u) + .012 * heat, th - .1 - (1 - u) * L);
  const w0 = .108, tail = path(0), t2 = path(.012), flick = .5 * Math.sin(t * TAU * 6) * (bit ? .2 : 1);
  put(c, P.tail, ...tail, .21, Math.atan2(t2[1] - tail[1], t2[0] - tail[0]) + flick * .35, { ax: .93 });
  bend(c, P.body, path, (u) => w0 * (.62 + .38 * Math.min(1, u * 3.5)) * (1 + .1 * heat), 0, 1, 1, 170);
  const chomp = !bit && t < BITE ? Math.max(0, Math.sin(t / BITE * TAU * 4)) : 0, [x, y] = at(R + .012, th - .04);
  put(c, bit ? P.gulp : P.dragon, x, y, .215 * (bit ? P.gulp.width / P.dragon.width : 1) * (1 + .1 * hurt), th - UP + .1 * chomp - .06, { sx: 1 + .06 * chomp, ax: .42, ay: .56 });
}

// Time Bender: the hand sweeps round, the alarm goes off, time freezes, then everything rewinds.
function time(c, t) {
  const RING = .36, FREEZE = .6, REW = .7, still = Math.min(t, FREEZE), ringing = t >= RING && t < REW, rew = ease(span(t, REW, .97));
  const run = span(t, 0, RING), turn = t < RING ? .35 * run + .65 * run * run : 1 - rew;
  c.save();
  if (ringing) { const s = still * TAU * 34; c.translate(.007 * Math.sin(s), -.01 * Math.abs(Math.sin(s * .5))); c.rotate(.035 * Math.sin(s * .5 + 1)); }
  put(c, P.hammer, ...at(.315, UP), .16 * P.hammer.width / P.hammer.height, ringing ? .5 * Math.sin(still * TAU * 26) : 0, { ay: 1 });
  [-1, 1].forEach((s, k) => { const j = ringing ? .14 * Math.sin(still * TAU * 28 + k * 2) : 0, z = ringing ? P.awake : P.asleep, [x, y] = at(.322, UP + s * .5), b = ringing ? 1.06 : 1 + .025 * Math.sin(TAU * t * 3 + k); put(c, z, x, y, .175 * z.width / P.asleep.width, s * .5 + j, { ay: .95, sx: b, sy: b }); });
  put(c, P.clock, 0, 0, .67, 0, { ay: .47 }); // the middle of its dial
  c.beginPath(); c.arc(0, 0, .5, 0, TAU); c.arc(0, 0, .206, 0, TAU, true); c.clip(); // the hand comes out from behind the avatar
  const dark = tinted(P.hour, "#8a80b8");
  for (let k = t > REW && rew < 1 ? 4 : 0; k >= 0; k--) { const a = TAU * turn + k * .15; put(c, dark, 0, 0, .08, a, { ay: 1, sy: 1.14, alpha: k ? .42 - k * .08 : 1 }); }
  c.restore();
  const cold = t >= FREEZE && t < .78 ? 1 - span(t, REW, .78) : 0;
  if (cold) { c.save(); c.globalCompositeOperation = "source-atop"; c.globalAlpha = .64 * cold; c.fillStyle = "#8ecbff"; c.fillRect(-.5, -.5, 1, 1); c.restore(); }
}

// Perfect 100: a parol lights up point by point, runs through its patterns like the real ones, then bursts with a 100.
function parol(c, t) {
  const C = ["#ff5f52", "#ffc933", "#35c98a", "#3fb4ff", "#ff8f3c"], DIM = .12, BOOM = .7, show = t >= BOOM && t < .95, boom = span(t, BOOM, .86), off = ease(span(t, .94, 1));
  const beat = Math.floor((t - .44) / .0325), pattern = t >= .44 && t < BOOM;
  const shade = (hex, k) => "#" + [1, 3, 5].map((i) => Math.round(clamp(k <= 1 ? lerp([0, 108, 0, 118, 0, 150][i], parseInt(hex.slice(i, i + 2), 16), k) : lerp(parseInt(hex.slice(i, i + 2), 16), 255, k - 1), 0, 255)).toString(16).padStart(2, "0")).join("");
  const glow = (k) => { // how bright point k is, and which colour it shows
    const on = span(t, .04 + k * .08, .07 + k * .08); let col = C[k], v = lerp(DIM, 1, on), flash = on < 1 && on > 0 ? .3 : 0;
    if (pattern) { if (beat < 4) { col = C[(k + beat) % 5]; } else { v = (k * 2 + beat) % 5 < 3 ? 1 : .42; col = C[(k + beat) % 5]; } }
    if (show) { col = C[(k + Math.floor(boom * 8)) % 5]; flash = .55 * (1 - boom); }
    return [col, lerp(v + flash, DIM, off)];
  };
  const step = 8, tone = (v) => Math.round(v * step) / step;
  const open = show ? .1 * bump(span(t, BOOM, .8)) : 0;
  for (let k = 0; k < 5; k++) {
    const a = UP + TAU * k / 5, [col, v] = glow(k), pop = 1 + .14 * bump(span(t, .04 + k * .08, .13 + k * .08)) + open;
    put(c, tinted(P.point, shade(col, tone(v))), ...at(.236, a), .262, a - UP, { ay: 1, sy: .82 * pop, sx: pop });
  }
  [2, 3].forEach((k, i) => { const a = UP + TAU * k / 5, [x, y] = at(.425 + .3 * open, a); put(c, P.tassel, x, y - .012, .068, .16 * Math.sin(TAU * t * 2 + i * .9) + (i ? .3 : -.3) * bump(span(t, BOOM, .84)), { ay: 0 }); });
  bend(c, clay("gold", "#f6b93b", "#ffe9a3", "#c07a1b"), (u) => at(.244, UP + TAU * u), () => .06, 0, 1, 1, 180);
  tube(c, .212, .012, "#b86a1a", "#e09a34", "#7c420d");
  for (let i = 0; i < 15; i++) { const a = UP + TAU * (i + .5) / 15 - TAU / 10 + TAU / 15, k = ((Math.round((a - UP) / TAU * 5) % 5) + 5) % 5, [col, v] = glow(k), run = pattern && (i + beat) % 3 === 0 ? 1.45 : 1, [x, y] = at(.246, a), h = shade(col, v < .7 ? v : 1.25), l = shade(col, v < .7 ? v + .15 : 1.8); ball(c, x, y, .0135 * run, h, l, shade(col, v * .8)); }
  if (boom > 0 && boom < 1) for (let k = 0; k < 10; k++) { const a = UP + TAU * (k + .5) / 10; put(c, P.star, ...at(.29 + .18 * out(boom), a), (k % 2 ? .075 : .05) * bump(.12 + boom * .88), boom * 4 * (k % 2 ? 1 : -1)); }
  const n = t >= BOOM ? back(span(t, BOOM, .79)) * (1 - ease(span(t, .93, .985))) : 0;
  if (n > .01) put(c, P.hundred, 0, .335, .27 * n, .07 * Math.sin(span(t, .79, .93) * TAU * 2) * (1 - span(t, .79, .93)));
}

// ---- Banners: the same idea on a wide strip. x runs 0 to 1 and y 0 to .385 from the top left corner. ----
// On the Me page your avatar covers the middle (x .2 to .8) from y .17 down, so the story plays over the top and at the sides.
const TALL = 208 / 540, scene = (c, img) => c.drawImage(img, 0, 0, 1, TALL);

// Kopi Break: a nervous pandesal jumps out of its paper bag, right over your avatar, into the coffee. Then it never wants to leave.
function kopi(c, t) {
  const JUMP = .27, HIT = .43, MX = .135, BX = .868, BASE = .362, MW = .21, BW = .185, S = .125, MH = MW * P.mug.height / P.mug.width, BH = BW * P.bag.height / P.bag.width;
  const kick = t >= HIT ? Math.exp(-(t - HIT) * 26) * Math.sin((t - HIT) * 120) : 0, wet = t >= HIT && t < .6, brim = BASE - MH * .86;
  scene(c, P.kopi);
  // the next diver climbs up behind the pile, hops on top of it, and has second thoughts
  const seat = BASE - BH * .95, climb = span(t, .74, .81), drop = span(t, .81, .85), down = bump(span(t, .2, JUMP + .02)), fear = t > .87 || t < .19 ? 1 : 0;
  const diver = (y, o) => put(c, P.brave, BX + .0022 * fear * Math.sin(t * TAU * 70), y, S * P.brave.width / P.fly.width, 0, { ay: 1, ...o });
  if (climb > 0 && climb < 1) diver(lerp(seat + .11, seat - .045, ease(climb)));
  const cheer = t > HIT && t < .7, hop = cheer ? .012 * Math.abs(Math.sin(t * TAU * 9)) : 0, sink = .05 * down + .05 * bump(span(t, .85, .89));
  put(c, cheer ? P.bagyay : P.bag, BX, BASE - hop, BW, cheer ? .025 * Math.sin(t * TAU * 9) : 0, { ay: 1, sy: 1 - sink + .06 * bump(span(t, JUMP, JUMP + .06)) });
  if (t < JUMP || climb === 1) diver(seat - .045 * (climb === 1 ? 1 - drop * drop : 0) + BH * sink, { sy: 1 - .2 * down, sx: 1 + .1 * down });
  const jumpUp = wet ? .018 * bump(span(t, HIT, HIT + .07)) : 0;
  put(c, wet ? P.ouch : P.mug, MX, BASE - jumpUp, MW, .05 * kick, { ay: 1, sx: 1 + .06 * kick, sy: 1 - .08 * kick + .008 * Math.sin(TAU * t * 3) });
  const up = back(span(t, .56, .64)) * (1 - ease(span(t, .93, .99))), rock = Math.sin(TAU * t * 5);
  if (up > .01) { c.save(); c.beginPath(); c.rect(0, 0, 1, brim + .006); c.clip(); put(c, P.bliss, MX + .021, brim + .006 + S * .8 * (1 - up) + .002 * rock, S * 1.2, .03 * rock, { ay: 1 }); c.restore(); }
  if (t >= JUMP && t < HIT) {
    const q = span(t, JUMP, HIT), x = lerp(BX, MX + .01, q), y = lerp(seat - S * .3, brim, q) - .14 * 4 * q * (1 - q), tuck = q > .66;
    put(c, tuck ? P.tuck : P.fly, x, Math.max(y, .055), S * (tuck ? P.tuck.width / P.fly.width : 1), tuck ? -TAU * 1.5 * span(q, .66, 1) : -.25 * Math.sin(q * 9) - .1, tuck ? {} : { sy: 1 + .07 * Math.sin(t * TAU * 40) });
  }
  const s = span(t, HIT, .56);
  if (s > 0 && s < 1) {
    put(c, P.splash, MX + .005, brim + .02, .25 * bump(.2 + .8 * s), 0, { ay: 1, sy: 1.15 - .5 * s });
    for (let k = 0; k < 7; k++) { const vx = (k - 2.4) * .075, x = MX + vx * s * 1.5, y = brim - (.34 + .05 * (k % 3)) * s + .62 * s * s; ball(c, x, y, .0085 * (1 - .4 * s) * (1 + (k % 2) * .4), "#8a4a21", "#c98448", "#4f260e"); }
  }
  if (t < .26 || t > .66) for (let k = 0; k < 2; k++) { const q = frac(t * 4 + k / 2); put(c, P.puff, MX + (k - .5) * .05 + .008 * Math.sin(q * 7), brim - .02 - .07 * q, .035 * bump(.1 + q * .9), 0, { alpha: .5 }); }
}

// Study Notes: the wind takes your yellow pad, the goat eats it sheet by sheet, and then it sees the rest in your backpack.
function goat(c, t) {
  const G = .351, K = .001125, HOME = .955, SNAP = [.17, .25, .33, .5], JUMP = .36, LAND = .46, SEE = .66;
  const who = (img, x, y, rot = 0, o) => put(c, img, x, y, K * img.width, rot, { ay: 1, ...o }), step = (rate) => Math.floor(t * rate) % 2, pace = (rate) => Math.abs(Math.sin(t * rate * Math.PI));
  scene(c, P.field);
  for (const [x, y, w, k] of [[.2, .05, .15, 1], [.62, .075, .11, 2]]) put(c, P.cloud2, x + .012 * Math.sin(TAU * (t + k * .3)), y, w);
  // the student: runs after the notes, dives, misses, lies there, and then has to run the other way
  const flee = span(t, .7, .9), dust = (x, q) => { for (let k = -1; k < 2; k++) put(c, P.puff, x + k * .05 * (.4 + q), G - .012 - .02 * q, .06 * bump(.15 + q * .85), 0, { alpha: .8 }); };
  if (t > .02 && t < JUMP) who(step(64) ? P.runa : P.runb, lerp(-.14, .36, span(t, .02, JUMP)), G - .014 * pace(64), .04 * Math.sin(t * 90));
  else if (t >= JUMP && t < LAND) { const q = span(t, JUMP, LAND); who(P.dive, lerp(.36, .55, q), G - .3 * q * (1 - q) - .02 * (1 - q), lerp(-.22, .1, q)); }
  else if (t >= LAND && flee === 0) { const hop = bump(span(t, SEE + .01, .7)); who(P.flat, .55 + .04 * back(span(t, LAND, .53)), G + .004 - .035 * hop, 0, { sy: 1 - .2 * bump(span(t, LAND, LAND + .04)) + .025 * Math.sin(t * TAU * 11) }); }
  else if (flee > 0 && flee < 1) who(step(72) ? P.fleea : P.fleeb, lerp(.6, -.18, flee ** 1.25), G - .016 * pace(72), .04 * Math.sin(t * 100));
  const slide = span(t, LAND - .005, LAND + .07); if (slide > 0 && slide < 1) dust(.6 + .05 * slide, slide);
  // the goat, held by its tail end so that it stays put between poses
  const come = span(t, 0, .1), chase = span(t, .74, .985), fed = SNAP.filter((s) => t >= s), since = t - (fed.at(-1) ?? 9), next = SNAP.some((s) => t > s - .035 && t < s);
  const munch = since > 0 && t < SEE - .03, bite = munch ? bump(span(since, 0, .03)) : 0, grind = munch ? Math.sin(t * TAU * 26) : 0;
  const pose = come < 1 || chase > 0 ? (step(chase > 0 ? 62 : 40) ? P.gallop : P.gather) : next ? P.gape : munch ? (since < (fed.length === 4 ? .1 : .045) ? P.chew : P.chewb) : P.goat;
  const gx = chase > 0 ? lerp(HOME, -.03, chase ** 1.35) : lerp(1.24, HOME, come), hop = come < 1 || chase > 0 ? .02 * pace(chase > 0 ? 62 : 40) : .04 * bump(span(t, SEE, SEE + .04));
  if (chase < 1) who(pose, gx + (pose === P.gallop ? .048 : 0), G + .004 - hop, 0, { ax: 1, sy: 1 - .07 * bite + .016 * grind, sx: 1 + .05 * bite - .01 * grind });
  // the notes: three fly straight into its mouth; the last one waits just out of reach
  const page = (x, y, rot, k, size = .1) => put(c, P.sheet, x, y, size, rot, { sx: .8 + .2 * Math.cos(t * 60 + k * 2), sy: .85 + .15 * Math.sin(t * 47 + k) });
  SNAP.slice(0, 3).forEach((snap, k) => { const q = span(t, snap - .17, snap); if (q > 0 && q < 1) page(lerp(-.06, .79, q), lerp(.13 + .03 * (k % 2), .2, q ** 3) + .04 * Math.sin(q * 9 + k * 2) * (1 - q), .5 * Math.sin(q * 10 + k), k, .1 - .035 * span(q, .9, 1)); });
  if (t > .19 && t < SNAP[3]) {
    const q = span(t, .19, .37), tease = span(t, .37, .43), gust = span(t, .43, .468), drop = span(t, .468, SNAP[3]);
    page(lerp(-.06, .64, q) + .05 * tease + .08 * gust + .02 * drop, lerp(.1, .17, q) + .035 * Math.sin(q * 9) * (1 - q) + .04 * tease - .15 * ease(gust) + .14 * drop * drop, .4 * Math.sin(t * 60), 5, .105 - .03 * span(drop, .7, 1));
  }
}

// Tricycle Commute: far too many passengers. It crawls up the hill, slips back, and only gets over when everyone leans in.
function tricycle(c, t) {
  // the road in the picture, measured: u is how far from the top of the hill
  const ROAD = (x) => { const u = Math.min(1, Math.abs(x - .5) * 2) ** 2; return .197 + .172 * u * (1.146 + .634 * u - .78 * u * u); };
  const tilt = (x) => Math.atan2(ROAD(x + .06) - ROAD(x - .06), .12), W = .205, H = W * P.trike.height / P.trike.width;
  scene(c, P.hill);
  for (const [x, y, w, k] of [[.17, .05, .15, 1], [.84, .085, .11, 2]]) put(c, P.cloud2, x + .012 * Math.sin(TAU * (t + k * .3)), y, w);
  const slip = ease(span(t, .4, .48)), heave = span(t, .53, .7), go = span(t, .7, .87), idle = t > .48 && t < .53;
  const x = t < .4 ? lerp(-.12, .33, 1 - (1 - span(t, 0, .4)) ** 1.5) + .006 * Math.sin(t * 130) : t < .53 ? lerp(.33, .2, slip) : t < .7 ? lerp(.2, .52, ease(heave)) : lerp(.52, 1.2, go * go * .7 + go * .3);
  const lean = t < .53 ? -.14 * bump(slip) : .2 * bump(heave), fly = bump(go), chug = Math.sin(t * TAU * 40) * (idle ? .3 : 1);
  if (t < .4 || (t > .52 && t < .72)) for (let k = 0; k < 4; k++) { const q = frac(t * 13 + k / 4), px = x - .1 - q * .06; if (px > .01) put(c, P.puff, px, ROAD(px) - .02 - .045 * q, .045 * bump(.15 + q * .85), 0, { alpha: .85 }); }
  c.save(); c.translate(x, ROAD(x) + .01); c.rotate(tilt(x));
  // d: how loosely each one hangs on
  const ride = (img, px, k, d, lag, up = 0) => put(c, img, px + lean * .08 * d - .02 * d * fly, -H * (.985 + up) - .02 * d * fly + .0025 * d * Math.sin(t * TAU * 40 - lag), H * k * img.width / img.height, lean * d - .22 * d * fly + .025 * Math.sin(t * TAU * 20 + lag), { ay: 1 });
  ride(P.sack, -.055, .42, .5, 1); ride(P.kid, .03, .54, .9, 2);
  if (t < .42) ride(P.hen, -.056, .44, 1, 3, .36);
  put(c, P.trike, 0, 0, W, 0, { ay: 1, sy: 1 - .012 * Math.abs(chug) });
  c.restore();
  if (t >= .42) { // the hen fell off in the slip: it sits there stunned, then runs after them
    const fall = span(t, .42, .51), run = span(t, .7, 1), hx = lerp(lerp(.26, .062, 1 - (1 - fall) ** 2), 1.12, run ** 1.15), hen = run > 0 ? P.henrun : P.hen, tall = H * lerp(.44, .6, fall);
    put(c, hen, hx, ROAD(hx) + .008 - (1 - fall) * .14 - .05 * bump(fall) - (run > 0 ? .018 * Math.abs(Math.sin(run * 42)) : 0) - (fall < 1 ? tall / 2 : 0), tall * hen.width / hen.height, fall < 1 ? -TAU * ease(fall) : tilt(hx) + (run > 0 ? .1 * Math.sin(run * 84) : 0), { ay: fall < 1 ? .5 : 1 });
  }
}

// Rainy Day Review: he blocks the jeepney's splash like a hero, and then the wet dog shakes itself dry on him. The roof pays the dog back.
const WATER = ["#74c4f4", "#dcf4ff", "#3f97d6"];
function drop(c, path, q, r) { // a drop of water on its way along path(q), tail behind it
  const [x, y] = path(q), [bx, by] = path(q - .05);
  c.save(); c.translate(x, y); c.rotate(Math.atan2(y - by, x - bx));
  const g = c.createRadialGradient(-r * .1, -r * .35, 0, 0, 0, r * 1.5); g.addColorStop(0, WATER[1]); g.addColorStop(.5, WATER[0]); g.addColorStop(1, WATER[2]);
  c.beginPath(); c.moveTo(-r * 3, 0); c.quadraticCurveTo(-r * .9, -r * .25, -r * .35, -r * .9); c.arc(0, 0, r * .97, -1.93, 1.93); c.quadraticCurveTo(-r * .9, r * .25, -r * 3, 0); c.fillStyle = g; c.fill(); c.restore();
}
function rope(c, x0, y0, x1, y1, w = .0085, sag = 0) {
  c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + sag, x1, y1); c.lineCap = "round";
  for (const [color, k] of [["#a86f2f", 1], ["#e3b36a", .55]]) { c.lineWidth = w * k; c.strokeStyle = color; c.stroke(); }
}
const hash = (k, n = 1) => frac(Math.sin(k * 127.1 + n * 311.7) * 43758.55);
function rain(c, t) {
  const G = .368, X = .235, D = .785, K = .00126, step = (rate) => Math.floor(t * rate) % 2;
  const him = (img, ax, o) => put(c, img, X + (o.x ?? 0), G - (o.up ?? 0), K * img.width, o.rot ?? 0, { ay: 1, ax, sx: o.sx, sy: o.sy });
  const dog = (img, k, o = {}) => put(c, img, D, G - (o.up ?? 0), .00113 * k * img.width, 0, { ay: 1, ax: o.ax ?? .5, sx: o.sx, sy: o.sy });
  const pop = (a, len = .03) => 1 - .16 * bump(span(t, a, a + len)) + .07 * bump(span(t, a + len, a + 2 * len)); // lands, then springs up
  scene(c, P.shed);
  c.lineCap = "round"; c.strokeStyle = "#cfe6ff";
  const streaks = (from, to, long, alpha, right) => { c.globalAlpha = alpha; c.lineWidth = long * .045; c.beginPath(); for (let k = from; k < to; k++) { const q = frac(t * (16 + k % 5) + hash(k)), y = lerp(-.05, TALL + .02, q), x = hash(k, 2) * right - (y * .16); c.moveTo(x, y); c.lineTo(x - long * .16, y + long); } c.stroke(); c.globalAlpha = 1; };
  streaks(0, 70, .04, .4, 1.08);
  c.lineWidth = .0018; for (let k = 0; k < 9; k++) { const q = frac(t * 9 + k / 9), n = Math.floor(t * 9 + k / 9) % 9, r = .022 * out(q); c.globalAlpha = .55 * (1 - q); c.beginPath(); c.ellipse(hash(k, n + 3) * .3, lerp(.33, .382, hash(k, n + 4)), r, r * .28, 0, 0, TAU); c.stroke(); } c.globalAlpha = 1;
  const PASS = .176, HERO = .28, SHAKE = .44, DONE = .6, DUMP = .8, SELF = .895, DRY = .945;
  // the dog
  const shaking = t > SHAKE && t < DONE, thin = t < SHAKE - .02 || t > DUMP + .035;
  if (thin) dog(P.dogwet, 1, { sy: (t > DUMP ? pop(DUMP + .035) : 1) + .012 * Math.sin(TAU * t * 8), sx: t < SHAKE ? 1 + .012 * Math.sin(t * TAU * 60) * (t > .1 ? 1 : 0) : 1 });
  else if (t < DONE) dog(step(shaking ? 96 : 40) ? P.dogleft : P.dogright, 1, { ax: step(shaking ? 96 : 40) ? .52 : .6 });
  else dog(P.dogfluff, 1.08, { sy: pop(DONE) + .02 * Math.sin(TAU * t * 26), sx: 1 + .1 * bump(span(t, DONE, DONE + .04)) });
  // him
  const hit = bump(span(t, .215, .265)), wring = t > SELF && t < DRY;
  if (t < PASS || t >= DRY) him(P.read, .5, { sy: (t >= DRY ? pop(DRY, .015) : 1) + .008 * Math.sin(TAU * t * 10), up: t < PASS ? .008 * bump(span(t, .125, .14)) : 0 });
  else if (t < HERO) him(P.shield, .68, { x: .016 * hit + .0016 * hit * Math.sin(t * TAU * 160) });
  else if (t < SHAKE + .025) him(P.hero, .62, { sy: pop(HERO), sx: 1, rot: .02 * Math.sin(TAU * (t - HERO) * 9), up: .012 * Math.abs(Math.sin(span(t, .33, .4) * TAU)) });
  else if (t < DONE + .005) him(P.flinch, .45, { x: .004 * Math.sin(t * TAU * 70), rot: -.05 * bump(span(t, SHAKE, DONE)) });
  else him(P.soaked, .5, { sx: wring ? (step(110) ? -1 : 1) : 1, rot: wring ? .05 * (step(110) ? -1 : 1) : 0, sy: (t < .7 ? pop(DONE) : 1) - .015 * bump(span(t, .7, .76)) });
  // water off the dog, some of it all the way to him
  for (let k = 0; k < 60; k++) {
    const far = k % 2, a = SHAKE + .005 + hash(k, 5) * .135, q = span(t, a, a + (far ? .05 : .034)); if (q <= 0 || q >= 1) continue;
    const vx = far ? -.5 - .1 * hash(k, 6) : lerp(-.26, .2, hash(k, 6)), vy = far ? .02 + .07 * hash(k, 7) : .06 + .14 * hash(k, 7);
    drop(c, (p) => [D - .04 + vx * p, G - .1 - vy * 4 * p * (1 - p) + (far ? -.03 * p : .06 * p * p)], q, (.0065 + .005 * hash(k, 8)) * (1 - .4 * q));
  }
  if (t > DONE && t < DRY) for (let k = 0; k < 5; k++) { const q = frac(t * 13 + k * .37), from = [[-.046, .08], [.026, .13], [-.034, .2], [.054, .12], [.008, .08]][k]; if (!wring) drop(c, (p) => [X + from[0], G - from[1] * (1 - p * p)], q, .0048 * bump(.2 + .8 * q)); }
  if (wring) for (let k = 0; k < 14; k++) { const q = frac(t * 42 + hash(k)), a = lerp(-2.9, -.25, hash(k, 2)); drop(c, (p) => [X + Math.cos(a) * (.05 + .15 * p), G - .14 + Math.sin(a) * (.06 + .1 * p) + .1 * p * p], q, .0075 * (1 - .7 * q)); }
  // the jeepney, close by, and the wave it leaves behind
  const pass = span(t, .125, .205), jx = lerp(1.32, -.42, pass);
  const wave = span(t, .188, .222), gone = span(t, .222, .262);
  if (wave > 0 && gone < 1) put(c, P.wall, lerp(-.2, .095, wave) + .012 * gone, G + .012, .34, 0, { ax: 1, ay: 1, sx: 1 - .55 * ease(gone), sy: 1.25 + .25 * bump(gone) - .7 * gone * gone, alpha: 1 - gone ** 3 });
  for (let k = 0; k < 16; k++) { const a = .218 + .02 * hash(k), q = span(t, a, a + .045); if (q > 0 && q < 1) drop(c, (p) => [.1 - (.05 + .12 * hash(k, 2)) * p, G - .09 - .13 * hash(k, 3) - .24 * p * (1 - p) + .16 * p * p], q, (.0065 + .005 * hash(k, 4)) * (1 - .4 * q)); }
  if (pass > 0 && pass < 1) put(c, P.jeepside, jx, TALL + .012 - .006 * Math.abs(Math.sin(t * 260)), .56, .008 * Math.sin(t * 300), { ay: 1 });
  // the full roof lets go
  const pour = span(t, DUMP, DUMP + .03), end = span(t, DUMP + .035, DUMP + .07), land = span(t, DUMP + .026, DUMP + .085);
  if (pour > 0 && end < 1) put(c, P.spout, D, .066 + .3 * end, .17, 0, { ay: 1, sy: -2 * out(pour) * (1 - end) });
  if (land > 0 && land < 1) put(c, P.spout, D, G + .012, .3 * back(span(land, 0, .4)), 0, { ay: 1, sy: 1 - .75 * land ** 2, alpha: 1 - land ** 4 });
  if (t > .74 && t < DUMP) { const q = frac((t - .74) / .03); drop(c, (p) => [D - .02, lerp(.07, G - .17, p * p)], q, .006); }
  streaks(60, 78, .055, .4, .24);
}

// Summer Break: the crab snips the hammock rope, he drops, and he does not even wake up. A coconut pays the crab back and the sea tidies up.
function beach(c, t) {
  const G = .372, LX = .066, RY = .117, W = .555, SNIP = [.2, .27, .34], FALL = .35, BONK = .575, SEA = .83, FULL = .92, H = W * P.hammock.height / P.hammock.width;
  const breath = Math.sin(TAU * t * 5), wake = t >= FULL, since = (a, k, f) => t < a ? 0 : Math.exp(-(t - a) * k) * Math.sin((t - a) * f);
  scene(c, P.beach);
  const CUT = .69, RX = .756;
  if (t < FALL || wake) { // asleep in the hammock, which sinks a little with every snip
    const done = wake ? 0 : SNIP.filter((s) => t >= s).length, dip = .012 * done + SNIP.reduce((sum, s) => sum + (wake ? 0 : since(s, 60, 300) * .02), 0);
    const sway = (wake ? .16 * Math.exp(-(t - FULL) * 22) : .16 * Math.exp(-(t + 1 - FULL) * 22)) * Math.sin((wake ? t : t + 1) * 150) + .03 * Math.sin(TAU * t * 3);
    c.save(); c.translate(LX, RY); c.rotate(dip); c.transform(1, 0, -sway, 1, 0, 0); c.scale(1, 1 + .012 * breath);
    c.drawImage(P.hammock, -W * .03, -H * .23, W, H); c.restore();
    const kx = LX + W * .945 * Math.cos(dip), ky = RY + W * .945 * Math.sin(dip) + .002;
    for (let k = done; k < 3; k++) rope(c, kx, ky, RX, RY + (k - 1) * .003, .0085, .012 + (k - 1) * .003);
    for (let k = 0; k < done; k++) { rope(c, kx, ky, CUT - .03, ky + (k - .5) * .022, .006); rope(c, RX, RY, CUT + .028, RY + (k - .5) * .02, .006); }
  } else {
    rope(c, RX, RY, RX - .012 - .02 * since(FALL, 14, 90), RY + .045);
    const swing = .95 * Math.exp(-(t - FALL) * 13) * Math.cos((t - FALL) * 62); // the empty hammock swings against the trunk
    put(c, P.limp, LX - .012, RY - .012, .088, -swing, { ay: .02 });
    // he falls, bounces once and sleeps on; later the sea picks him up
    const f = span(t, FALL, FALL + .035), b = bump(span(t, FALL + .035, FALL + .07)), sea = Math.min(G, lerp(TALL + .05, -.12, ease(span(t, SEA, FULL))) + .035);
    const y = lerp(.29, G, f * f) - .035 * b + (sea - G), rot = lerp(.16, 0, f) + (sea < G ? .05 * Math.sin(t * 120) : 0), bx = .085, w = .5;
    const thud = span(t, FALL + .035, FALL + .1); if (thud > 0 && thud < 1) for (const [x, size, up] of [[-.02, .085, .01], [.05, .055, .03], [.4, .06, .035], [.47, .09, .012], [.54, .05, .03]]) put(c, P.puff, bx + x + (x - .25) * .16 * out(thud), G - .008 - up * thud, size * bump(.15 + thud * .85), 0, { alpha: .85 });
    put(c, P.sleeper, bx, y, w, rot, { ax: 0, ay: 1, sy: 1 - .16 * bump(span(t, FALL + .032, FALL + .05)) + .012 * breath });
  }
  // the crab: climbs up, snips, cannot believe it, and is hit by a coconut
  const CW = .27, k = CW / P.crabopen.width, climb = ease(span(t, .05, .14)), CX = .952, CY = .262;
  if (t > .05 && t < BONK + .012) {
    const near = SNIP.some((s) => t >= s - .006 && t < s + .022), reach = SNIP.reduce((sum, s) => sum + bump(span(t, s - .03, s + .02)), 0), stare = t > FALL + .06;
    const img = stare ? P.crabshock : near ? P.crabshut : P.crabopen, hit = span(t, BONK, BONK + .012), hop = .014 * bump(span(t, FALL + .06, FALL + .085));
    put(c, img, CX + .05 * (1 - climb) - .012 * reach - (stare ? .012 : 0), CY + .36 * (1 - climb) - hop + (stare ? .002 * Math.sin(t * TAU * 12) + .02 : 0), k * img.width, .04 * Math.sin(climb * 22) * (1 - climb) + (climb === 1 && !stare ? .018 * Math.sin(TAU * t * 14) : 0), { ax: 1, ay: 1, sy: 1 - .25 * hit });
  }
  if (t >= BONK + .012 && t < FULL) {
    const slip = span(t, BONK + .012, BONK + .05), sea = Math.min(G, lerp(TALL + .05, -.12, ease(span(t, SEA, FULL))) + .05), sway = Math.sin(TAU * t * 11) * (slip === 1 ? 1 : 0);
    put(c, P.crabdizzy, .85, lerp(CY + .01, G + .004, slip * slip) + sea - G, k * P.crabdizzy.width, .05 * sway, { ay: 1, sy: 1 - .18 * bump(span(t, BONK + .05, BONK + .07)) });
    if (slip === 1 && t < SEA + .05) for (let n = 0; n < 3; n++) { const q = frac(t * 7 + n / 3); put(c, P.star, .85 + (n - 1) * .075 + .01 * sway, G - .19 - .03 * q, .034 * bump(.1 + .9 * q), q * 2); }
  }
  if (t > BONK - .035 && t < BONK + .1) {
    const down = span(t, BONK - .035, BONK), off = span(t, BONK, BONK + .1);
    put(c, P.coconut, .88 - .19 * off, off > 0 ? .04 - .3 * 4 * .25 * Math.sin(off * Math.PI) * .5 + .4 * off * off : lerp(-.06, .04, down * down), .075, -off * 9);
  }
  // the sea comes up over everything and leaves it as it was
  const level = t < SEA ? 1 : wake ? lerp(-.12, TALL + .05, ease(span(t, FULL + .008, 1))) : lerp(TALL + .05, -.12, ease(span(t, SEA, FULL)));
  if (level < TALL) c.drawImage(P.wave, -.03 + .02 * Math.sin(t * 60), level, 1.06, .58);
}

// The tarpaulin is real cloth: a sheet of points tied together by threads. The whole loop is worked out once, then lit in 3D.
const SLIP = [.36, .905], HOIST = [.02, .59], PULL = .085, FLOOR = .368, COLS = 38, ROWS = 13, FRAMES = 390, TX = .258;
const heave = (x) => (Math.floor(Math.min(x, .999) * 3) + ease(frac(Math.min(x, .999) * 3))) / 3; // three pulls
function held(t, right) { // how far up a corner is, or null when nobody holds it; the right one slips first
  const s = right ? 0 : .011, h = right ? .01 : 0, up = (a) => heave(span(t, a + h, a + h + PULL));
  if (t < HOIST[0] + h || t > SLIP[1] + s) return null;
  return t < SLIP[0] + s ? up(HOIST[0]) : t < HOIST[1] + h ? null : up(HOIST[1]);
}
const covered = (t) => t < .2 ? 1 - span(t, HOIST[0], HOIST[0] + PULL) : t < .5 ? ease(span(t, SLIP[0] + .01, SLIP[0] + .07)) : t < .8 ? 1 - span(t, HOIST[1], HOIST[1] + PULL) : ease(span(t, SLIP[1] + .01, SLIP[1] + .07));
const settled = (t) => t < .2 ? 1 - span(t, HOIST[0], HOIST[0] + .04) : t < SLIP[1] ? span(t, SLIP[0] + .035, SLIP[0] + .075) * (1 - span(t, HOIST[1], HOIST[1] + .04)) : span(t, SLIP[1] + .035, SLIP[1] + .075); // firm in the air, limp on the ground
function under(t) { // who is under it: x, height, half width, and how square
  const s = t > .46 && t < .6 ? bump(span(t, .46, .6)) : 0, dog = span(t, .47, .53), munch = t > .53 && t < .59 ? .008 * Math.abs(Math.sin(t * TAU * 32)) : 0;
  const all = [[TX, .12 + munch, .138, 6], [.51, .05, .12, 2], [.79 + .014 * s * Math.sin(t * TAU * 16), .158 + .022 * s * Math.sin(t * TAU * 27), .034, 2], [.66 + .014 * s * Math.sin(t * TAU * 13), .138 + .022 * s * Math.sin(t * TAU * 23), .036, 2]];
  if (dog > 0 && dog < 1) all.push([lerp(.6, .43, dog), .095 * Math.min(1, 5 * dog, 5 - 5 * dog) + .008 * Math.abs(Math.sin(dog * 20)), .05, 2.2]);
  return all;
}
let sheets, loom;
async function weave() {
  await part("tarp"); loom = setUpLoom(); // no WebGL 2: this fails and the still picture stays
  const n = COLS * ROWS, W = .6, H = .21, SUB = 9, dt = 1 / 30 / SUB, p = new Float32Array(n * 3), q = new Float32Array(n * 3), v = new Float32Array(n * 3), nor = new Float32Array(n * 3), free = new Float32Array(n).fill(1), ties = [], out = [];
  const id = (i, j) => j * COLS + i, tie = (a, b, soft, limp) => ties.push([a, b, Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1]), soft / dt / dt, (limp ?? soft) / dt / dt]);
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) p.set([.2 + W * i / (COLS - 1), .02 + H * j / (ROWS - 1), .002 * Math.sin(i * .6 + j)], id(i, j) * 3);
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    if (i + 1 < COLS) tie(id(i, j), id(i + 1, j), 0); if (j + 1 < ROWS) tie(id(i, j), id(i, j + 1), 0);
    if (i + 1 < COLS && j + 1 < ROWS) { tie(id(i, j), id(i + 1, j + 1), 4e-5, 8e-3); tie(id(i + 1, j), id(i, j + 1), 4e-5, 8e-3); }
    if (i + 2 < COLS) tie(id(i, j), id(i + 2, j), 3e-5, 8e-4); if (j + 2 < ROWS) tie(id(i, j), id(i, j + 2), 3e-5, 8e-4);
  }
  const from = Int16Array.from(ties, (x) => x[0]), to = Int16Array.from(ties, (x) => x[1]), lens = Float32Array.from(ties, (x) => x[2]), stiff = Float32Array.from(ties, (x) => x[3]), limps = Float32Array.from(ties, (x) => x[4]);
  const wideX = Float32Array.from(free, (_, k) => .92 * W * ((k % COLS) / (COLS - 1) - .5)), wideZ = Float32Array.from(free, (_, k) => H * (Math.floor(k / COLS) / (ROWS - 1) - .33));
  const corners = [[0, false, .2], [COLS - 1, true, .8]], grab = [null, null], START = .25; let rested = performance.now();
  for (let f = -20; f < FRAMES + 20; f++) {
    const t0 = START + f / FRAMES, big = 1 + .5 * covered(frac(t0)), bodies = under(frac(t0)), slack = settled(frac(t0)); normals(p, nor);
    const pull = stiff.map((f, k) => lerp(f, limps[k], slack));
    for (let s = 0; s < SUB; s++) {
      const t = frac(t0 + s / SUB / FRAMES), sec = t * 13;
      corners.forEach(([k, right, x], c) => {
        const up = held(t, right); free[k] = up === null ? 1 : 0;
        if (up === null) grab[c] = null; else { grab[c] ??= [p[k * 3], p[k * 3 + 1], p[k * 3 + 2]]; const goal = [x, .026, 0]; for (let a = 0; a < 3; a++) { p[k * 3 + a] = lerp(grab[c][a], goal[a], up); v[k * 3 + a] = 0; } }
      });
      const gust = bump(span(t, SLIP[0], SLIP[0] + .075)) + bump(span(t, SLIP[1], SLIP[1] + .075)), loose = free[0] * free[COLS - 1] * (gust ? 1 : .05), calm = loose || held(t, false) < .9 ? 0 : 1.2 * dt; // the air under it opens it out like a blanket
      for (let k = 0; k < n; k++) {
        const a = k * 3; if (!free[k]) { q[a] = p[a]; q[a + 1] = p[a + 1]; q[a + 2] = p[a + 2]; continue; }
        const wind = .1 * Math.sin(sec * 2.1 - p[a] * 9) + .06 * Math.sin(sec * 3.7 + p[a] * 17 + p[a + 1] * 20);
        const push = ((wind - v[a + 2]) * nor[a + 2] - v[a] * nor[a] - v[a + 1] * nor[a + 1]) * Math.min(1, 5 * dt);
        for (let b = 0; b < 3; b++) { v[a + b] = (v[a + b] + push * nor[a + b] + (b === 1 ? 1.35 : b ? gust * (30 * (wideZ[k] * big - p[a + 2]) - 5 * v[a + 2]) : loose * (30 * (.5 + wideX[k] * big - p[a]) - 6 * v[a])) * dt) * (.9992 - calm); q[a + b] = p[a + b]; p[a + b] += v[a + b] * dt; }
      }
      for (let k = 0; k < ties.length; k++) {
        const i = from[k], j = to[k], w = free[i] + free[j]; if (!w) continue;
        const a = i * 3, b = j * 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], d = Math.sqrt(x * x + y * y + z * z) + 1e-9, m = (d - lens[k] * big) / d / (w + pull[k]);
        const m1 = m * free[i], m2 = m * free[j]; p[a] += x * m1; p[a + 1] += y * m1; p[a + 2] += z * m1; p[b] -= x * m2; p[b + 1] -= y * m2; p[b + 2] -= z * m2;
      }
      for (let k = 0; k < n; k++) {
        const a = k * 3; let grip = 0; if (!free[k]) continue;
        for (const [x, tall, wide, square] of bodies) {
          const dx = p[a] - x, dy = p[a + 1] - FLOOR + tall / 2, dz = p[a + 2]; if (Math.abs(dx) > wide || Math.abs(dy) > tall / 2 || Math.abs(dz) > .05) continue;
          const r = (Math.abs(dx / wide) ** square + Math.abs(dy / tall * 2) ** square + Math.abs(dz / .05) ** square) ** (-1 / square); if (r <= 1 || r > 50) continue;
          p[a] = x + dx * r; p[a + 1] = FLOOR - tall / 2 + dy * r; p[a + 2] = dz * r; grip = square > 3 ? .3 : .02; // it slides off heads and sags between them
        }
        if (p[a + 1] > FLOOR) { p[a + 1] = FLOOR; grip = .5; }
        for (let b = 0; b < 3; b++) { q[a + b] = lerp(q[a + b], p[a + b], grip); v[a + b] = (p[a + b] - q[a + b]) / dt; }
      }
    }
    if (f >= FRAMES) { const old = out[f - FRAMES], mix = (f - FRAMES) / 20; for (let k = 0; k < p.length; k++) old[k] = lerp(p[k], old[k], mix); } else if (f >= 0) out[f] = p.slice(); // the end runs into the start
    if (performance.now() - rested > 10) { await new Promise((go) => setTimeout(go)); rested = performance.now(); }
  }
  sheets = { frames: out, start: START };
}
function normals(p, nor) {
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    const l = (j * COLS + Math.max(0, i - 1)) * 3, r = (j * COLS + Math.min(COLS - 1, i + 1)) * 3, u = (Math.max(0, j - 1) * COLS + i) * 3, d = (Math.min(ROWS - 1, j + 1) * COLS + i) * 3;
    const ax = p[r] - p[l], ay = p[r + 1] - p[l + 1], az = p[r + 2] - p[l + 2], bx = p[d] - p[u], by = p[d + 1] - p[u + 1], bz = p[d + 2] - p[u + 2];
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, len = Math.hypot(x, y, z) || 1, k = (j * COLS + i) * 3; nor[k] = x / len; nor[k + 1] = y / len; nor[k + 2] = z / len;
  }
}
function drawSheet(c, pos) {
  if (loom?.gl.isContextLost()) loom = null;
  loom ??= setUpLoom(); const { gl, spots, sides, nor, count } = loom, w = PX, h = Math.round(PX * TALL), k = gl.canvas;
  if (k.width < w || k.height < h) { k.width = w; k.height = h; }
  normals(pos, nor); gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.bindBuffer(gl.ARRAY_BUFFER, spots); gl.bufferData(gl.ARRAY_BUFFER, pos, gl.DYNAMIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, sides); gl.bufferData(gl.ARRAY_BUFFER, nor, gl.DYNAMIC_DRAW);
  gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0); c.drawImage(k, 0, k.height - h, w, h, 0, 0, 1, TALL);
}
function setUpLoom() {
  const gl = document.createElement("canvas").getContext("webgl2", { antialias: true }), prog = gl.createProgram();
  const add = (type, text) => { const sh = gl.createShader(type); gl.shaderSource(sh, "#version 300 es\n" + text); gl.compileShader(sh); gl.attachShader(prog, sh); };
  add(gl.VERTEX_SHADER, `layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec2 uv; out vec3 side; out vec2 spot;
    void main() { side = n; spot = uv; gl_Position = vec4(p.x * 2. - 1., 1. - (p.y + .3 * p.z) / ${TALL} * 2., -p.z * 2., 1); }`);
  add(gl.FRAGMENT_SHADER, `precision highp float; in vec3 side; in vec2 spot; uniform sampler2D art; out vec4 color;
    void main() { vec4 a = texture(art, spot); if (a.a < .4) discard; vec3 n = normalize(side); bool behind = n.z < 0.; if (behind) { n = -n; a = vec4(.93, .84, .7, 1) * a.a; }
      float l = dot(n, normalize(vec3(-.62, -.5, .66))) / .638; color = vec4(a.rgb * mix(vec3(.62, .47, .38), vec3(1.), clamp(.25 + .75 * l, .3, 1.12)), a.a); }`);
  gl.linkProgram(prog); gl.useProgram(prog); gl.enable(gl.DEPTH_TEST);
  const uv = [], tri = [], fill = (loc, size, data) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); if (data) gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0); return b; };
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) { uv.push(i / (COLS - 1), j / (ROWS - 1)); const k = j * COLS + i; if (i + 1 < COLS && j + 1 < ROWS) tri.push(k, k + 1, k + COLS, k + 1, k + COLS + 1, k + COLS); }
  const spots = fill(0, 3), sides = fill(1, 3); fill(2, 2, uv);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(tri), gl.STATIC_DRAW);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, P.tarp); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return { gl, spots, sides, nor: new Float32Array(COLS * ROWS * 3), count: tri.length };
}

// Pasado Party: the titos hoist the big PASADO tarpaulin, a rope slips, and it lands on the whole family. When it goes up again, the lechon is gone.
function party(c, t) {
  const G = FLOOR, low = covered(t), second = t > .5 && t < .97, over = t < HOIST[0] + PULL + .015 || t > SLIP[0] - .002 && t < HOIST[1] + PULL + .015 || t > SLIP[1] - .002;
  const falling = SLIP.some((s) => t > s && t < s + .1), pulling = HOIST.some((h) => t > h && t < h + PULL + .015), dark = t > .46 && t < HOIST[1] || t < HOIST[0];
  const f = frac(t - sheets.start + 1) * FRAMES, a = sheets.frames[Math.floor(f) % FRAMES], b = sheets.frames[(Math.floor(f) + 1) % FRAMES], pos = a.map((v, k) => lerp(v, b[k], frac(f)));
  scene(c, P.street);
  // the titos on their ladders
  const tug = pulling ? Math.abs(Math.sin(t * TAU * 20)) : 0, K = .362 / P.titoa.height, slipped = t > SLIP[0] - .004 && t < HOIST[1] - .025 || t > SLIP[1] - .004, sorry = t > SLIP[0] + .03 && t < HOIST[1] - .015 || t > SLIP[1] + .03;
  put(c, sorry ? P.oops : P.titoa, -.004, G + .012 + .008 * tug, K * (sorry ? P.oops : P.titoa).width, .012 * Math.sin(t * TAU * (sorry ? 5 : 8)), { ax: 0, ay: 1, sy: 1 - .02 * tug });
  put(c, slipped ? P.panic : P.titob, 1.004, G + .012 + .008 * tug, K * (slipped ? P.panic : P.titob).width, (slipped ? .025 * Math.sin(t * TAU * 24) : -.012 * Math.sin(t * TAU * 8 + 1)), { ax: 1, ay: 1, sy: 1 - .02 * tug });
  const tarpaulin = () => {
    drawSheet(c, pos); const r = (COLS - 1) * 3, y = (k) => pos[k + 1] + .3 * pos[k + 2] + .012;
    if (!sorry) rope(c, .176, .03 + .01 * tug, pos[0] + .008, y(0), .007, .02 * low);
    if (!slipped) rope(c, .842, .03 + .01 * tug, pos[r] - .008, y(r), .007, .02 * low);
  };
  if (!over) tarpaulin();
  // the family
  const fig = (img, x, k, up = 0, rot = 0, o) => put(c, img, x, G - up, k * img.width, rot, { ay: 1, ...o }), KB = .208 / P.messy.height, KL = .185 / P.lola.height, duck = 1 - .3 * low;
  const [,, [BX], [OX]] = under(t);
  put(c, second ? P.eaten : P.feast, TX, G + .006, .272, 0, { ay: 1, sy: 1 + (second ? .012 * Math.sin(t * TAU * 12) : 0) });
  if (falling) { fig(P.lolagasp, OX, KL, 0, .02 * Math.sin(t * 160), { sy: duck }); fig(P.gasp, BX, KB * .97, 0, .02 * Math.sin(t * 190), { sy: duck }); }
  else if (!second && !dark) {
    const jump = Math.abs(Math.sin(t * TAU * 12));
    fig(P.lola, OX, KL, .006 * Math.abs(Math.sin(t * TAU * 24)), .03 * Math.sin(t * TAU * 12), { sy: duck + .015 * Math.sin(t * TAU * 48) }); fig(P.joy, BX, KB, .024 * jump, .06 * Math.sin(t * TAU * 12), { sy: duck - .08 * (1 - jump) ** 3 });
  } else if (t < .74 || dark) { fig(P.lolamessy, OX, KL, 0, .025 * Math.sin(t * TAU * 10), { sy: duck }); fig(P.messy, BX, KB, 0, .02 * Math.sin(t * TAU * 10 + 1), { sy: duck }); }
  else {
    const turn = 1 - .12 * bump(span(t, .735, .76));
    fig(P.slipper, OX - .012, KL * 1.02, .008 * Math.abs(Math.sin(t * TAU * 17)), .05 * Math.sin(t * TAU * 34), { sy: turn }); fig(P.laugh, BX + .004, KB, .006 * Math.abs(Math.sin(t * TAU * 26)), .03 * Math.sin(t * TAU * 13), { sy: turn });
  }
  if (over) tarpaulin();
}

// ms: one loop. parts: the cut-outs it needs. The still pictures (assets/frames/<id>.webp) are for reduced motion and Calm.
const BORDERS = {
  "starter-ring": { draw: starter, ms: 5600, parts: ["pencil", "line"] },
  "frost-ring": { draw: frost, ms: 5600, parts: ["penguin", "sneeze", "ice", "ices", "cloud"] },
  breezy: { draw: breezy, ms: 5800, parts: ["wheel", "gecko", "flag", "dizzy", "star"] },
  "spark-ring": { draw: spark, ms: 5600, parts: ["bird", "hop", "nap", "zap", "bolt", "burst", "puff"] },
  inferno: { draw: inferno, ms: 5600, parts: ["dragon", "gulp", "tail", "flame", "body"] },
  tidal: { draw: tidal, ms: 5600, parts: ["head", "shut", "arm", "stub", "ink"] },
  "time-bender": { draw: time, ms: 6000, parts: ["asleep", "awake", "hammer", "clock", "hour"] },
  "rainbow-road": { draw: rainbow, ms: 5200, parts: ["jeep", "block", "star", "puff"] },
  "perfect-100": { draw: parol, ms: 6000, parts: ["point", "tassel", "hundred", "star"] }
};
const BANNERS = {
  "kopi-break": { draw: kopi, ms: 7200, parts: ["kopi", "mug", "ouch", "splash", "bag", "bagyay", "brave", "fly", "tuck", "bliss", "puff"] },
  "study-notes": { draw: goat, ms: 9200, parts: ["field", "cloud2", "sheet", "runa", "runb", "dive", "flat", "fleea", "fleeb", "goat", "gape", "chew", "chewb", "gallop", "gather", "puff"] },
  "tricycle-commute": { draw: tricycle, ms: 8000, parts: ["hill", "cloud2", "trike", "sack", "kid", "hen", "henrun", "puff"] },
  "rainy-day-review": { draw: rain, ms: 10400, parts: ["shed", "read", "shield", "hero", "flinch", "soaked", "dogwet", "dogleft", "dogright", "dogfluff", "jeepside", "wall", "spout"] },
  "summer-break": { draw: beach, ms: 11000, parts: ["beach", "hammock", "sleeper", "limp", "crabopen", "crabshut", "crabshock", "crabdizzy", "coconut", "wave", "star", "puff"] },
  "pasado-party": { draw: party, prep: weave, ms: 13000, parts: ["street", "tarp", "titoa", "titob", "oops", "panic", "joy", "gasp", "messy", "laugh", "lola", "lolagasp", "lolamessy", "slipper", "feast", "eaten"] }
};
const ALL = { ...BORDERS, ...BANNERS };

function paint(canvas, size, id, t) {
  const wide = id in BANNERS, half = wide ? 0 : size / 2;
  if (canvas.width !== size) { canvas.width = size; canvas.height = wide ? Math.round(size * TALL) : size; }
  const c = canvas.getContext("2d"); PX = size;
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, size, size); c.setTransform(size, 0, 0, size, half, half);
  c.imageSmoothingQuality = "high"; ALL[id].draw(c, t);
}

const coming = {}, part = (name) => coming[name] ??= new Promise((done, fail) => {
  const image = new Image(); image.onload = () => { P[name] = image; done(); }; image.onerror = () => { delete coming[name]; fail(new Error(name)); };
  image.src = `assets/frames/parts/${name}.webp?v=20261224-02`;
});
const ready = (id) => Promise.all([...ALL[id].parts.map(part), ALL[id].prep && (coming[`${id} prep`] ??= ALL[id].prep())]);

const live = new Set(); let queued = 0, last = 0;
function tick(now) {
  live.forEach((canvas) => { if (!canvas.isConnected) live.delete(canvas); });
  queued = live.size ? requestAnimationFrame(tick) : 0;
  if (now - last < 30) return; // about 30 a second is smooth enough and easy on phones
  last = now;
  live.forEach((canvas) => {
    const box = canvas.getBoundingClientRect(), id = canvas.dataset.frame;
    if (!box.width || box.bottom < 0 || box.top > window.innerHeight) return;
    try { paint(canvas, Math.round(canvas.offsetWidth * Math.min(window.devicePixelRatio || 1, 2)), id, (now % ALL[id].ms) / ALL[id].ms); }
    catch (error) { live.delete(canvas); console.error(error); return; } // one broken drawing must not stop the others
    canvas.style.backgroundImage = "none"; // the still picture that filled in while the parts loaded
  });
}

window.CSC_FRAMES = {
  BORDERS, BANNERS, ready, paint,
  // Bring every border canvas under this element to life. If its parts do not load, its still picture stays.
  start(root) {
    root.querySelectorAll("canvas[data-frame]").forEach((canvas) => {
      ready(canvas.dataset.frame).then(() => { live.add(canvas); queued ||= requestAnimationFrame(tick); }).catch(() => {});
    });
  }
};
})();

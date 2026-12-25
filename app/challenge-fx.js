// Music, sound effects and confetti for the friends' challenge. Everything is generated in the browser: no audio files.
(function () {
  // The mock replay's own tune: 128 steps at 128 beats a minute = 15 seconds, the length of the replay (SECONDS in mock-run.js).
  const RUN = {
    bpm: 128,
    tune: [
      67, 0, 72, 0, 76, 0, 72, 74, 76, 0, 74, 72, 69, 0, 72, 0, 65, 0, 69, 72, 77, 0, 76, 74, 74, 0, 71, 0, 67, 69, 71, 0,
      67, 0, 72, 0, 76, 0, 79, 0, 81, 0, 79, 76, 72, 0, 74, 0, 77, 0, 76, 74, 72, 0, 69, 72, 74, 0, 76, 77, 79, 0, 0, 0,
      84, 0, 83, 81, 79, 0, 76, 0, 81, 0, 79, 77, 76, 0, 72, 0, 77, 0, 76, 74, 72, 0, 69, 72, 74, 0, 79, 0, 83, 81, 79, 0,
      72, 76, 79, 0, 72, 76, 79, 0, 74, 77, 81, 0, 74, 77, 81, 0, 76, 79, 84, 0, 76, 79, 84, 0, 77, 79, 81, 83, 84, 0, 0, 0
    ],
    bass: [48, 45, 41, 43, 48, 45, 41, 43, 45, 41, 41, 43, 48, 50, 52, 43]
  };
  // One note higher for every right answer in a row; a miss starts again from the bottom.
  const LADDER = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88, 91];

  class Band {
    constructor() { this.on = true; this.level = .8; this.mood = null; this.step = 0; }
    wake() {
      if (!this.ctx) {
        const A = window.AudioContext || window.webkitAudioContext;
        if (!A) return;
        this.ctx = new A();
        this.out = this.ctx.createGain(); this.out.gain.value = this.on ? this.level : 0; this.out.connect(this.ctx.destination);
        this.music = this.ctx.createGain(); this.music.gain.value = .34; this.music.connect(this.out);
        const n = this.ctx.createBuffer(1, this.ctx.sampleRate * .2, this.ctx.sampleRate), d = n.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        this.noise = n;
      }
      this.ctx.resume();
    }
    note(midi, at, len, vol, type, to, overtone) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
      g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + .006); g.gain.exponentialRampToValueAtTime(.0001, at + len);
      o.connect(g); g.connect(to); o.start(at); o.stop(at + len + .03);
      if (overtone) this.note(midi + 24, at, len * .35, vol * .3, 'sine', to);
    }
    hit(at, vol, freq, len, to) {
      const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.noise; f.type = 'highpass'; f.frequency.value = freq; g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.0001, at + len);
      s.connect(f); f.connect(g); g.connect(to); s.start(at); s.stop(at + len);
    }
    kick(at, vol) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(150, at); o.frequency.exponentialRampToValueAtTime(45, at + .12); g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.0001, at + .17);
      o.connect(g); g.connect(this.music); o.start(at); o.stop(at + .2);
    }
    play(mood) {
      if (this.mood === mood) return;
      this.mood = mood; this.step = 0;
      if (!this.ctx) return;
      this.at = this.ctx.currentTime + .06;
      clearInterval(this.loop);
      if (mood) this.loop = setInterval(() => this.schedule(), 40);
    }
    schedule() {
      if (!this.ctx || !this.mood) return;
      const S = this.mood === 'lobby'
        ? { bpm: 104, tune: [72, 0, 76, 79, 0, 76, 81, 0, 79, 0, 76, 74, 0, 72, 74, 0, 69, 0, 72, 76, 0, 74, 72, 0, 74, 0, 71, 67, 0, 71, 74, 0], bass: [48, 48, 45, 43] }
        : this.mood === 'race'
        ? { bpm: 132, tune: [72, 0, 72, 76, 79, 0, 76, 0, 81, 0, 79, 76, 77, 0, 74, 0, 72, 0, 72, 76, 79, 0, 84, 0, 83, 0, 79, 76, 74, 76, 77, 79], bass: [48, 53, 48, 43] }
        : this.mood === 'run'
        ? RUN
        : { bpm: this.mood === 'rush' ? 152 : 126, tune: [69, 0, 72, 0, 76, 74, 72, 0, 69, 0, 72, 0, 77, 76, 72, 0, 67, 0, 71, 0, 74, 72, 71, 0, 68, 0, 71, 0, 76, 74, 71, 68], bass: [45, 41, 43, 40] };
      const tick = 60 / S.bpm / 4;
      if (this.at < this.ctx.currentTime - .3) this.at = this.ctx.currentTime + .05;
      while (this.at < this.ctx.currentTime + .18) {
        const i = this.step % S.tune.length, m = S.tune[i], b = S.bass[Math.floor(i / 8)];
        if (m) this.note(m, this.at, .34, .26, 'sine', this.music, true);
        if (i % 4 === 0) this.note(b, this.at, .28, .34, 'triangle', this.music);
        if (i % 8 === 6) this.note(b + 12, this.at, .16, .2, 'triangle', this.music);
        if (i % 8 === 0) this.kick(this.at, .5);
        if (i % 8 === 4) this.hit(this.at, .18, 1800, .09, this.music);
        if (i % 2 === 0) this.hit(this.at, this.mood === 'rush' ? .1 : .055, 6500, .04, this.music);
        if (this.mood === 'rush' && i % 4 === 2) this.note(88, this.at, .06, .2, 'square', this.music);
        this.at += tick; this.step++;
      }
    }
    fx(name, n = 0) {
      if (!this.ctx || !this.on) return;
      const t = this.ctx.currentTime, N = (m, d, l, v, w, o) => this.note(m, t + d, l, v, w, this.out, o);
      if (name === 'tap') { N(67, 0, .09, .3, 'triangle'); this.hit(t, .16, 2500, .03, this.out); }
      if (name === 'right') [72, 76, 79, 84].forEach((m, i) => N(m, .05 + i * .07, .4, .34, 'sine', true));
      if (name === 'step') { N(LADDER[Math.min(n, LADDER.length) - 1] || 72, 0, .12, .1, 'sine'); N(48, 0, .04, .07, 'triangle'); }
      if (name === 'miss') N(50, 0, .13, .16, 'triangle');
      if (name === 'streak') [84, 88, 91, 96].forEach((m, i) => N(m, .34 + i * .06, .3, .2, 'sine', true));
      if (name === 'wrong') { N(58, .04, .24, .3, 'triangle'); N(53, .2, .4, .32, 'triangle'); }
      if (name === 'tick') N(81, 0, .07, .18, 'square');
      if (name === 'count') N(69, 0, .2, .32, 'triangle', true);
      if (name === 'go') { N(81, 0, .5, .32, 'triangle', true); N(88, .02, .5, .2, 'sine'); }
      if (name === 'good') { N(76, 0, .16, .26, 'sine', true); N(83, .07, .25, .26, 'sine', true); }
      if (name === 'dash') { for (let i = 0; i < 5; i++) { this.hit(t + i * .28, .16, 900, .07, this.out); N(60 + i * 2, i * .28, .12, .16, 'triangle'); } }
      if (name === 'roll') { for (let i = 0; i < 62; i++) this.hit(t + i * .052, .05 + i * .0032, 700, .07, this.out); }
      if (name === 'done') [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => N(m, i * .09, .7, .28, 'sine', true));
    }
    // Follows the app's sound setting and volume.
    set(on, level) {
      this.on = on;
      this.level = level;
      if (this.ctx) this.out.gain.setTargetAtTime(on ? level : 0, this.ctx.currentTime, .03);
    }
  }

  let layer = null;
  let frame = 0;

  // The canvas lives outside #app, so a re-render never cuts a burst short.
  function canvas() {
    if (!layer) {
      layer = document.createElement("canvas");
      layer.className = "chx-fx";
      layer.setAttribute("aria-hidden", "true");
      document.body.append(layer);
    }
    return layer;
  }

  function clear() {
    cancelAnimationFrame(frame);
    if (layer) layer.getContext("2d").clearRect(0, 0, layer.width, layer.height);
  }

  // A burst out of one spot plus a cannon from each bottom corner. Bits flip, flutter and drift.
  function confetti(from, big) {
    clear();
    const c = canvas();
    const box = c.getBoundingClientRect(), k = Math.min(2, window.devicePixelRatio || 1), g = c.getContext('2d'), R = Math.random;
    c.width = box.width * k; c.height = box.height * k;
    const tile = from, size = Math.max(.62, Math.min(1, box.width / 1400));
    const inks = [['#FFC93C', '#D99A12'], ['#7FAAFF', '#4A74D0'], ['#FF7D8D', '#D14A5E'], ['#3EE0A8', '#1BA877'], ['#B58CFF', '#7B52D6'], ['#FF9A4D', '#CF6A20']];
    const bits = [];
    const fire = (x, y, n, angle, spread, power, wait) => { for (let i = 0; i < n; i++) { const a = angle + (R() - .5) * spread, v = power * (.45 + R() * .75); bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, kind: ['paper', 'paper', 'paper', 'dot', 'streamer', 'star', 'check', 'pencil'][i % 8], ink: inks[Math.floor(R() * 6)], spin: R() * 6.3, vs: (R() - .5) * 9, flip: R() * 6.3, vf: 5 + R() * 9, sway: R() * 6.3, s: size * (.8 + R() * .6), wait, life: 2.5 + R() * 1.1 }); } };
    const cx = tile.left + tile.width / 2 - box.left, cy = tile.top + tile.height / 2 - box.top, pow = Math.max(620, box.height * 1.5);
    fire(cx, cy, big ? 34 : 24, -Math.PI / 2, 4.2, pow * .85, 0);
    fire(-10, box.height + 10, big ? 46 : 30, -1.15, .7, pow * 1.75, 0); fire(box.width + 10, box.height + 10, big ? 46 : 30, -1.99, .7, pow * 1.75, 0);
    if (big) { fire(box.width * .25, box.height + 10, 34, -1.45, .6, pow * 1.6, .45); fire(box.width * .75, box.height + 10, 34, -1.7, .6, pow * 1.6, .45); }
    const star = (r) => { g.beginPath(); for (let i = 0; i < 10; i++) { const q = i % 2 ? r * .48 : r, t = i * Math.PI / 5 - Math.PI / 2; g.lineTo(q * Math.cos(t), q * Math.sin(t)); } g.closePath(); g.lineJoin = 'round'; g.lineWidth = r * .3; g.fill(); g.stroke(); };
    const draw = { paper: () => { g.beginPath(); g.roundRect(-7, -10, 14, 20, 3); g.fill(); }, dot: () => { g.beginPath(); g.arc(0, 0, 7, 0, 7); g.fill(); }, star: () => star(10), check: () => { g.lineWidth = 6; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(-10, 0); g.lineTo(-3, 7); g.lineTo(11, -9); g.stroke(); }, streamer: (b) => { g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i <= 16; i++) g.lineTo((i - 8) * 3, Math.sin(i * .85 + b.sway) * 6); g.stroke(); }, pencil: () => { g.fillStyle = '#FF7A3C'; g.fillRect(-12, -5, 22, 10); g.fillStyle = '#C9541F'; g.fillRect(-12, 1.5, 22, 3.5); g.fillStyle = '#FF9FB4'; g.beginPath(); g.roundRect(-19, -5, 6, 10, 3); g.fill(); g.fillStyle = '#E9E3F2'; g.fillRect(-14, -5, 4, 10); g.fillStyle = '#F2C78E'; g.beginPath(); g.moveTo(10, -5); g.lineTo(21, 0); g.lineTo(10, 5); g.fill(); g.fillStyle = '#231430'; g.beginPath(); g.moveTo(17, -1.8); g.lineTo(21, 0); g.lineTo(17, 1.8); g.fill(); } };
    let last = performance.now(); const t0 = last;
    const step = (now) => {
      const dt = Math.min(.033, (now - last) / 1000), t = (now - t0) / 1000; last = now;
      g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, box.width, box.height);
      let alive = 0;
      for (const b of bits) {
        if (t < b.wait) { alive++; continue; }
        const age = t - b.wait; if (age > b.life || b.y > box.height + 60) continue; alive++;
        const drag = Math.exp(-1.75 * dt); b.vx *= drag; b.vy = b.vy * drag + 620 * dt; b.x += (b.vx + Math.sin(age * 4 + b.sway) * 46) * dt; b.y += b.vy * dt; b.spin += b.vs * dt; b.flip += b.vf * dt;
        const turn = Math.cos(b.flip), thick = b.kind === 'paper' || b.kind === 'dot' || b.kind === 'star';
        g.save(); g.globalAlpha = Math.min(1, (b.life - age) / .5); g.translate(b.x, b.y); g.rotate(b.spin); g.scale(b.s, b.s * (thick ? Math.max(.12, Math.abs(turn)) : 1)); g.fillStyle = g.strokeStyle = thick && turn < 0 ? b.ink[1] : b.ink[0]; draw[b.kind](b); g.restore();
      }
      if (alive) frame = requestAnimationFrame(step); else g.clearRect(0, 0, box.width, box.height);
    };
    frame = requestAnimationFrame(step);
  }

  window.CSC_CHALLENGE_FX = { Band, confetti, clear };
})();

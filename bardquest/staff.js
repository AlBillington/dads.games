// Draws the music, either scrolling past a still playhead or as a page the playhead crosses.
// Time is in beats; the playhead is "now".
// Heights on the staff (`pos`) use bass-clef steps: 18 is the bottom line, 26 the top.
import { tabFor } from './ocarina.js';
import { keyAlter } from './songs.js';

const THEMES = {
  light: {
    ink: '#17181c', line: '#a6a9b4', paper: '#ffffff', clear: 'rgba(255,255,255,0)', accent: '#e8480c', head: '232,72,12', soft: '#5b5f6b', faded: '#80848f', runFill: 'rgba(194,39,154,.10)', hot: '#7a4fe0',
    colors: { perfect: '#a86e00', great: '#08834f', ok: '#1268bf', rough: '#c2560a', miss: '#d6203c', run: '#c2279a' },
    tones: { good: '#0aa565', close: '#dc9500', bad: '#e0263f' }, noTone: 'rgba(90,95,110,.45)',
  },
  dark: {
    ink: '#f4f4f6', line: '#62656f', paper: '#121316', clear: 'rgba(18,19,22,0)', accent: '#ff7a3d', head: '255,122,61', soft: '#c3c6cf', faded: '#8b8f9b', runFill: 'rgba(255,123,213,.16)', hot: '#b9a2ff',
    colors: { perfect: '#ffe08a', great: '#5df0b0', ok: '#62c8ff', rough: '#ff9d5c', miss: '#ff5b6e', run: '#ff7bd5' },
    tones: { good: '#3ff0a5', close: '#ffc14d', bad: '#ff5b6e' }, noTone: 'rgba(200,203,214,.45)',
  },
};
let INK, LINE, PAPER, CLEAR, ACCENT, HEAD, SOFT, FADED, RUN_FILL, HOT, TONES, NO_TONE;
export const COLORS = {};
export function setTheme(name) {
  const t = THEMES[name];
  ({ ink: INK, line: LINE, paper: PAPER, clear: CLEAR, accent: ACCENT, head: HEAD, soft: SOFT, faded: FADED, runFill: RUN_FILL, hot: HOT, tones: TONES, noTone: NO_TONE } = t);
  Object.assign(COLORS, t.colors);
}
setTheme('light');
// Ocarina holes as they lie on the instrument: [name, x, y, radius]. The thumb holes are drawn below it.
const HOLES = [
  ['L1', 17, 25, 4.2], ['L2', 35, 24, 5.6], ['L3', 53, 20, 5.2], ['L4', 73, 12, 6.3], ['LS', 40, 37, 3],
  ['R1', 83, 41, 5.2], ['R2', 101, 35, 4.2], ['R3', 119, 30, 5], ['R4', 138, 30, 4], ['RS', 98, 23, 3],
  ['LT', 22, 67, 5.8], ['RT', 95, 74, 4.8],
];
const BOTTOM_LINE = 18;   // staff step of G2
const MIDDLE_LINE = 22;   // D3: stems flip here
const SIGNATURES = {
  bass: { sharps: [24, 21, 25, 22, 19, 23, 20], flats: [20, 23, 19, 22, 18, 21, 17] },
  treble: { sharps: [26, 23, 27, 24, 21, 25, 22], flats: [22, 25, 21, 24, 20, 23, 19] },
};

// Treble clef as a pen stroke: [x, y, width] in staff gaps, from the G line.
const TREBLE = [
  [0.12, 0.45, 0.1], [-0.36, 0.12, 0.2], [-0.22, -0.42, 0.26], [0.3, -0.66, 0.3], [0.88, -0.36, 0.34], [1.02, 0.28, 0.3],
  [0.62, 0.86, 0.2], [-0.05, 1.0, 0.16], [-0.82, 0.72, 0.26], [-1.2, -0.02, 0.36], [-1.0, -0.85, 0.36], [-0.36, -1.68, 0.3],
  [0.3, -2.4, 0.3], [0.62, -3.2, 0.3], [0.52, -4.0, 0.2], [0.24, -4.4, 0.1], [-0.08, -3.95, 0.14], [-0.16, -3.1, 0.14],
  [0.0, -2.0, 0.14], [0.28, -0.3, 0.14], [0.5, 1.2, 0.14], [0.5, 2.05, 0.14], [0.12, 2.55, 0.12], [-0.4, 2.5, 0.12], [-0.55, 2.2, 0.12],
];

/** Smooth the clef's points into short strokes [x0, y0, x1, y1, width]. */
export function clefStrokes(points = TREBLE, per = 10) {
  const out = [], at = i => points[Math.max(0, Math.min(points.length - 1, i))];
  let from = points[0];
  for (let i = 0; i < points.length - 1; i++) for (let s = 1; s <= per; s++) {
    const t = s / per, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const to = [0, 1, 2].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3));
    out.push([from[0], from[1], to[0], to[1], to[2]]);
    from = to;
  }
  return out;
}

/** How far to move notes for a clef. A treble clef marked 8 sounds an octave
 *  lower than written, which keeps low cello notes near the staff. */
export function clefFor(song, treble) {
  if (!treble) return { name: 'bass', move: 0, octave: false };
  const ledgers = move => song.notes.reduce((s, n) => s + Math.max(0, 17 - n.step - move) + Math.max(0, n.step + move - 27), 0);
  if (song.raw?.shift > 0 && ledgers(-19) < ledgers(-12)) return { name: 'treble', move: -19, octave: 'up' };   // sounds an octave higher
  const octave = ledgers(-5) < ledgers(-12);
  return { name: 'treble', move: octave ? -5 : -12, octave };
}
const SEMIS = [0, 2, 4, 5, 7, 9, 11];

// Where a sounding pitch sits on the staff, sliding smoothly between notes.
export function stepForPitch(midi, target, sharps) {
  if (target && Math.abs(midi - target.midi) <= 1) return target.step + (midi - target.midi) * 0.9;
  let below = null;
  for (let step = 7; step < 50; step++) {
    const li = step % 7;
    const m = 12 * (Math.floor(step / 7) + 1) + SEMIS[li] + keyAlter('CDEFGAB'[li], sharps);
    if (m > midi) return below ? below.step + (midi - below.m) / (m - below.m) : step;
    below = { step, m };
  }
  return 50;
}

export class StaffView {
  constructor(canvas) { this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.sparks = []; this.rings = []; this.last = 0; }

  /** Throw sparks from a spot on the staff: the playhead, or on a page the note at `beat`. power: 0 to 2. */
  burst(step, color, power, calm = false, beat = 0) {
    if (!this.Y) return;
    const at = this.paged ? this.spot(beat) : null, x = at ? at.x : this.playX;
    const y = this.Y(step + this.clef.move) + (at ? at.bottom - this.bottom : 0);
    this.rings.push({ x, y, color, age: 0, power });
    if (calm) return;
    for (let i = 0; i < 8 + 16 * power && this.sparks.length < 260; i++) {
      const a = Math.random() * 7, v = (3 + Math.random() * 9) * (0.6 + power * 0.5);
      this.sparks.push({ x, y, vx: Math.cos(a) * v - 2, vy: Math.sin(a) * v - 3, color, age: 0, life: 0.35 + Math.random() * 0.45 });
    }
  }

  effects() {
    const { ctx, g } = this, seconds = performance.now() / 1000, dt = Math.min(0.05, Math.max(0, seconds - this.last));
    this.last = seconds;
    for (const r of this.rings) {
      r.age += dt / 0.4;
      ctx.globalAlpha = Math.max(0, 1 - r.age); ctx.strokeStyle = r.color; ctx.lineWidth = g * 0.25;
      ctx.beginPath(); ctx.arc(r.x, r.y, g * (0.8 + r.age * (1.6 + 1.6 * r.power)), 0, 7); ctx.stroke();
    }
    for (const s of this.sparks) {
      s.age += dt / s.life; s.vy += 22 * dt; s.x += s.vx * g * dt; s.y += s.vy * g * dt;
      ctx.globalAlpha = Math.max(0, 1 - s.age); ctx.fillStyle = s.color;
      ctx.beginPath(); ctx.arc(s.x, s.y, g * 0.17, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    this.rings = this.rings.filter(r => r.age < 1); this.sparks = this.sparks.filter(s => s.age < 1);
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas, dpr = window.devicePixelRatio || 1;
    if (this.w === w && this.h === h && this.dpr === dpr) return;
    Object.assign(this, { w, h, dpr });
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
  }

  // Size the staff so the highest note, the popups and the finger hints all fit.
  fit(song, hints, size) {
    const top = Math.max(...song.notes.map(n => n.pos)), low = Math.min(...song.notes.map(n => n.pos));
    this.popupAt = Math.max(7.6, (top - BOTTOM_LINE) / 2 + 2.6);
    this.hintAt = Math.max(5.2, (BOTTOM_LINE - low) / 2 + 1.9);
    const above = this.popupAt + 3.3, below = this.hintAt + (hints === 'tabs' ? 10.7 : song.words && hints ? 2.8 : 1.2);
    const g = this.g = size ?? Math.max(5, Math.min(20, this.h / (above + below), this.w / 34));
    this.bottom = (this.h + (above - below) * g) / 2;
    this.tabTop = hints === 'tabs' ? this.bottom + g * (this.hintAt - 0.6) : null;
    return g;
  }

  /** Where a run's label goes: over the staff, and over its notes if they are higher. */
  overRun(song, run, last) { return Math.max(28.2, ...song.notes.slice(run.from, last + 1).map(n => n.pos + 2)); }

  place(song, treble) {
    if (this.placed === song && this.treble === treble) return;
    Object.assign(this, { placed: song, treble, clef: clefFor(song, treble) });
    song.notes.forEach(n => [n, ...n.heads ?? []].forEach(h => (h.pos = h.step + this.clef.move)));
  }

  /** Natural size { g, spread } for a song; stacked staves share one so their beats line up. */
  measure(song, hints, treble) {
    this.resize();
    this.place(song, treble);
    const shortest = Math.min(...song.notes.map(n => n.beats));
    let spread = shortest < 0.3 ? 11 : shortest < 1 ? 7.5 : 6;   // staff gaps per beat
    // Spread the notes out until neighbouring words don't touch.
    if (song.words) song.notes.forEach((n, i) => {
      const gap = song.notes[i + 1] && song.notes[i + 1].beat - n.beat;
      if (gap && n.word) spread = Math.max(spread, Math.min(13, (n.word.length * 0.3 + (song.notes[i + 1].word || '').length * 0.3 + 0.4) * 1.15 / gap));
    });
    if (hints === 'tabs') spread = Math.max(spread, Math.min(11.5, 6.2 / shortest));   // room for a diagram each
    return { g: this.fit(song, hints), spread };
  }

  /** A 12-hole ocarina, `size` wide with its left edge at x and top at y. Filled holes are covered. */
  ocarina(midi, x, y, size, color) {
    const holes = tabFor(midi, this.placed.raw?.shift);
    if (!holes) return;
    const { ctx } = this, k = size / 163;
    ctx.save();
    ctx.translate(x, y); ctx.scale(k, k);
    ctx.strokeStyle = ctx.fillStyle = color; ctx.lineWidth = Math.max(2.4, 1.1 / k);
    ctx.beginPath();
    ctx.moveTo(0, 28);
    ctx.bezierCurveTo(0, 8, 28, 0, 62, 0); ctx.bezierCurveTo(105, 0, 146, 13, 163, 28);
    ctx.bezierCurveTo(152, 41, 108, 56, 62, 56); ctx.bezierCurveTo(25, 56, 0, 47, 0, 28);
    ctx.moveTo(40, 56); ctx.lineTo(42, 83); ctx.quadraticCurveTo(42, 90, 49, 90);
    ctx.lineTo(53, 90); ctx.quadraticCurveTo(60, 90, 60, 83); ctx.lineTo(62, 56);
    ctx.stroke();
    ctx.lineWidth = Math.max(1.8, 0.9 / k);
    for (const [hole, hx, hy, r] of HOLES) {
      ctx.beginPath(); ctx.arc(hx, hy, r, 0, 7);
      if (holes.has(hole)) ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  /** hints: 'fingers', 'names', 'tabs' (ocarina) or false. Notes with a `word` show it below. now: beats. trace: [{ beat, step, tone }]. results: judged notes by index. */
  draw({ song, now, results = [], trace = [], hints = 'fingers', liveIndex = -1, popups = [], treble = false, size = null, combo = 0, danger = false, runs = null, calm = false }) {
    const { g, spread } = size ?? this.measure(song, hints, treble);
    this.resize();
    this.place(song, treble);
    this.fit(song, hints, g);
    const { ctx, w, h } = this, ppb = this.ppb = g * spread;
    const headEnd = g * (5.6 + Math.abs(song.sharps) * 1.05 + 1.8);
    const playX = Math.max(headEnd + 2.6 * g, w * 0.24);
    this.playX = playX;
    const X = beat => playX + (beat - now) * ppb;
    const Y = step => this.bottom - (step - BOTTOM_LINE) * g / 2;
    this.Y = Y;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, w, h);
    // The stage brightens with the combo and breathes on the beat. Red is only for nearly dying.
    const heat = Math.min(1, combo / 40), beatGlow = calm ? 0.4 : (1 - ((now % 1) + 1) % 1) ** 2;
    const light = ctx.createRadialGradient(playX, h / 2, 0, playX, h / 2, w * 0.7);
    light.addColorStop(0, `rgba(${danger ? '255,45,70' : combo >= 25 ? '150,95,255' : '70,130,255'},${(0.1 + 0.2 * heat + 0.1 * beatGlow * (0.4 + heat)).toFixed(3)})`);
    light.addColorStop(1, CLEAR);
    ctx.fillStyle = light; ctx.fillRect(0, 0, w, h);
    if (combo >= 1) {
      ctx.textAlign = 'center'; ctx.fillStyle = combo >= 50 ? COLORS.run : combo >= 25 ? HOT : ACCENT;
      ctx.globalAlpha = 0.16 + 0.12 * heat;
      const cx = Math.max(w * 0.66, playX + 9 * g), pop = 1 + (calm ? 0 : 0.06 * beatGlow);
      ctx.font = `800 ${g * 7 * pop}px Figtree, system-ui, sans-serif`; ctx.fillText(combo, cx, h / 2 + g * 2);
      ctx.font = `800 ${g * 1.7}px Figtree, system-ui, sans-serif`; ctx.fillText('COMBO', cx, h / 2 + g * 4.2);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = LINE;
    for (let i = 0; i < 5; i++) ctx.fillRect(0, Math.round(Y(18 + i * 2)), w, 1.25);

    song.bars.forEach((b, i) => {
      if (!i) return;
      const x = X(b) - 1.9 * g, last = i === song.bars.length - 1;
      if (x < 0 || x > w) return;
      ctx.fillStyle = INK;
      ctx.fillRect(x, Y(26), 1.5, 4 * g);
      if (last) ctx.fillRect(x + 0.4 * g, Y(26), 0.4 * g, 4 * g);
    });

    // Playhead, stopping above the large ocarina tab
    const lineEnd = hints === 'tabs' ? this.tabTop + 5 * g : h;
    ctx.fillStyle = `rgba(${HEAD},${(0.12 + 0.16 * beatGlow).toFixed(3)})`; ctx.fillRect(playX - g * 0.75, 0, g * 1.5, lineEnd);
    ctx.fillStyle = ACCENT; ctx.fillRect(playX - 1, 0, 2, lineEnd);

    const visible = n => X(n.beat + n.beats) > -2 * g && X(n.beat) < w + 2 * g;
    const colorOf = i => results[i] ? COLORS[results[i].grade] : i === liveIndex ? COLORS.perfect : INK;

    // Quick runs get a bright lane so you can see them coming
    if (runs) for (const [end, run] of runs) {
      const a = song.notes[run.from], b = song.notes[end], x0 = X(a.beat) - g, x1 = X(b.beat + b.beats) - g * 0.4;
      if (x1 < 0 || x0 > w) continue;
      const missed = results.slice(run.from, end + 1).some(r => r.keeps === false);
      ctx.fillStyle = missed ? 'rgba(140,149,184,.12)' : RUN_FILL;
      ctx.fillRect(x0, Y(27.4), x1 - x0, 5.4 * g);
      ctx.textAlign = 'left'; ctx.fillStyle = missed ? FADED : COLORS.run;
      ctx.font = `800 ${g * 1.05}px Figtree, system-ui, sans-serif`;
      ctx.fillText(`RUN ×${run.length}`, x0 + g * 0.4, Y(this.overRun(song, run, end)));
    }

    // Length bars behind the notes
    song.notes.forEach((n, i) => {
      if (!visible(n)) return;
      ctx.globalAlpha = 0.16; ctx.fillStyle = colorOf(i);
      ctx.fillRect(X(n.beat), Y(n.pos) - g * 0.36, n.beats * ppb - g * 0.7, g * 0.72);
      ctx.globalAlpha = 1;
    });

    song.rests.forEach(r => { if (visible(r)) this.rest(X(r.beat), r.beats); });
    song.notes.forEach((n, i) => {
      if (!visible(n)) return;
      const heads = n.heads ?? [n];
      heads.forEach((h, k) => {
        this.note(h, X(h.beat), colorOf(i), k ? false : hints);
        if (k) this.tie(X(heads[k - 1].beat), X(h.beat), h.pos);
      });
    });
    if (hints === 'tabs') {
      // A chart under every note, all the way across, and a large one below for the note to play now.
      const top = this.tabTop, current = song.notes.find(n => n.beat + n.beats > now);
      const notes = song.notes, gap = i => notes[i + 1] ? (notes[i + 1].beat - notes[i].beat) * spread : 99;
      const fits = i => Math.min(5.8, gap(i) - 0.4);
      ctx.textAlign = 'center';
      notes.forEach((n, i) => {
        const x = X(n.beat), size = g * Math.min(fits(i), i ? 2 * gap(i - 1) - 0.5 - fits(i - 1) : 99);   // never touching a neighbour
        if (x < -4 * g || x > w + 4 * g) return;
        ctx.globalAlpha = n.beat + n.beats <= now ? 0.5 : 1;   // already played
        this.ocarina(n.midi, x - size / 2, top, size, n === current ? ACCENT : SOFT);
        ctx.fillStyle = INK; ctx.font = `700 ${Math.max(11, g)}px Figtree, system-ui, sans-serif`;
        ctx.fillText(n.name.slice(0, -1), x, top + 4.6 * g);
      });
      ctx.globalAlpha = 1;
      if (current) {
        const big = 9.6 * g, x = Math.max(g, playX - big / 2), y = top + 5.5 * g;
        this.ocarina(current.midi, x, y, big, ACCENT);
        ctx.fillStyle = INK; ctx.font = `800 ${g * 1.8}px Figtree, system-ui, sans-serif`;
        ctx.fillText(current.name.slice(0, -1), x + big * 0.83, y + big * 0.5);
      }
    }
    song.beams.forEach(b => { if (visible(b[0]) || visible(b[b.length - 1])) this.beam(b, X, n => colorOf(song.notes.indexOf(n.of ?? n))); });

    // What you actually played, burning brighter as the combo grows
    ctx.shadowBlur = calm ? 0 : 6 + 18 * heat;
    ctx.lineWidth = Math.max(2.5, g * (0.24 + 0.16 * heat)); ctx.lineCap = 'round';
    for (let i = 1; i < trace.length; i++) {
      const a = trace[i - 1], b = trace[i];
      if ((b.beat - a.beat) * song.secPerBeat > 0.08 || Math.abs(a.step - b.step) > 1.5 || X(b.beat) < 0) continue;
      ctx.strokeStyle = TONES[b.tone] ?? NO_TONE;
      ctx.shadowColor = ctx.strokeStyle;
      ctx.beginPath(); ctx.moveTo(X(a.beat), Y(a.step + this.clef.move)); ctx.lineTo(X(b.beat), Y(b.step + this.clef.move)); ctx.stroke();
    }
    const tip = trace[trace.length - 1];
    if (tip && (now - tip.beat) * song.secPerBeat < 0.3) {
      ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.arc(X(tip.beat), Y(tip.step + this.clef.move), g * 0.32, 0, 7); ctx.fill();
    }

    ctx.shadowBlur = 0;
    this.effects();
    for (const p of popups) this.popup(p, playX, this.bottom - g * (this.popupAt + 0.9 + p.age * 0.6), calm);
    ctx.globalAlpha = 1;
    this.header(song, headEnd);
  }

  /** How the song breaks into lines of music for the page view. Worked out once per song and size. */
  pageLayout(song, hints, treble) {
    const key = [this.w, this.h, hints, treble].join();
    if (this.page?.song === song && this.page.key === key) return this.page;
    const { w, h } = this, shortest = Math.min(...song.notes.map(n => n.beats)), bar = song.beatsPerBar, total = song.bars.length - 1;
    const spread = song.words || hints === 'tabs' ? this.measure(song, hints, treble).spread : shortest < 0.3 ? 9 : shortest < 0.4 ? 7.5 : shortest < 1 ? 5.6 : 4;
    const top = Math.max(...song.notes.map(n => n.pos)), low = Math.min(...song.notes.map(n => n.pos));
    const hintAt = Math.max(5.2, (BOTTOM_LINE - low) / 2 + 1.9), popupAt = Math.max(6.4, (top - BOTTOM_LINE) / 2 + 1.8);
    const up = popupAt, tall = up + hintAt + (hints === 'tabs' ? 5.4 : song.words && hints ? 2.8 : 1.2);
    // Three lines if they stay readable, otherwise two.
    const g = Math.max(5, Math.min(16, h / ((h / (3 * tall) >= 10 ? 3 : 2) * tall), w / 34));
    const rows = Math.max(1, Math.floor(h / (g * tall) + 1e-6));
    const barGap = g * Math.min(1.9, 0.6 * shortest * spread), left = g * (8.6 + Math.abs(song.sharps) * 1.05), wide = w - 1.2 * g + barGap - left;
    let per = Math.max(1, Math.floor(wide / (g * spread * bar)));
    if (per > 4) per -= per % 2;   // even groups follow the phrases
    per = Math.min(per, total);
    this.first = this.top = 0;
    return this.page = {
      song, key, g, up, tall, rows, hintAt, popupAt, barGap, left, span: per * bar, systems: Math.ceil(total / per),
      ppb: Math.min(wide / (per * bar), g * spread * 2.2), rowHeight: h / rows,
    };
  }

  /** Where a beat falls on the page: its line of music, x, and the height of that line's bottom rule. */
  spot(beat) {
    const p = this.page, line = Math.max(0, Math.min(p.systems - 1, Math.floor(beat / p.span + 1e-6)));
    return { line, x: p.left + (Math.max(0, beat) - line * p.span) * p.ppb, bottom: (line - this.top + 0.5) * p.rowHeight + (p.up - p.tall / 2) * p.g };
  }

  /** Sheet music that stays still while the playhead crosses it. Takes the same things as draw(). */
  drawPage({ song, now, results = [], trace = [], hints = 'fingers', liveIndex = -1, popups = [], treble = false, combo = 0, danger = false, runs = null, calm = false }) {
    this.resize();
    this.place(song, treble);
    const p = this.pageLayout(song, hints, treble), { ctx, w, h } = this, { g, ppb, span, left, barGap, rows, systems, rowHeight } = p;
    Object.assign(this, { g, ppb, hintAt: p.hintAt, popupAt: p.popupAt, tabTop: null, paged: true });
    const Y = this.Y = step => this.bottom - (step - BOTTOM_LINE) * g / 2;

    // On reaching the lowest line shown, slide it up to the top so there is always music ahead.
    const clock = performance.now() / 1000, dt = Math.min(0.05, clock - (this.pageClock ?? clock)), line = this.spot(now).line;
    this.pageClock = clock;
    if (line < this.first || line >= this.first + Math.max(1, rows - 1)) this.first = Math.max(0, Math.min(line, systems - rows));
    this.top = calm || Math.abs(this.first - this.top) < 0.002 ? this.first : this.top + (this.first - this.top) * (1 - Math.exp(-dt * 11));

    const here = this.spot(now), playX = this.playX = here.x;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, w, h);
    const heat = Math.min(1, combo / 40), beatGlow = calm ? 0.4 : (1 - ((now % 1) + 1) % 1) ** 2, middle = here.bottom - 2 * g;
    const light = ctx.createRadialGradient(playX, middle, 0, playX, middle, w * 0.5);
    light.addColorStop(0, `rgba(${danger ? '255,45,70' : combo >= 25 ? '150,95,255' : '70,130,255'},${(0.1 + 0.2 * heat + 0.1 * beatGlow * (0.4 + heat)).toFixed(3)})`);
    light.addColorStop(1, CLEAR);
    ctx.fillStyle = light; ctx.fillRect(0, 0, w, h);

    const colorOf = i => results[i] ? COLORS[results[i].grade] : i === liveIndex ? COLORS.perfect : INK;
    const current = song.notes.find(n => n.beat + n.beats > now), tip = trace[trace.length - 1];
    for (let k = Math.max(0, Math.floor(this.top)); k < systems && k < this.top + rows; k++) {
      const start = k * span, end = Math.min(start + span, song.totalBeats), within = b => b >= start - 1e-6 && b < end - 1e-6;
      const X = beat => left + (beat - start) * ppb, endX = X(end) - barGap, final = k === systems - 1;
      this.bottom = this.spot(start).bottom;
      ctx.fillStyle = LINE;
      for (let i = 0; i < 5; i++) ctx.fillRect(0, Math.round(Y(18 + i * 2)), endX, 1.25);
      ctx.fillStyle = INK;
      for (const b of song.bars) if (b > start + 1e-6 && b <= end + 1e-6) ctx.fillRect(X(b) - barGap, Y(26), 1.5, 4 * g);
      if (final) ctx.fillRect(endX + 0.4 * g, Y(26), 0.4 * g, 4 * g);
      this.signature(song, k === 0);

      if (k === line) {
        const y = this.bottom - (p.up - 0.4) * g, tall = Math.min(rowHeight, p.tall * g) - 0.4 * g;
        ctx.fillStyle = `rgba(${HEAD},${(0.12 + 0.16 * beatGlow).toFixed(3)})`; ctx.fillRect(playX - g * 0.75, y, g * 1.5, tall);
        ctx.fillStyle = ACCENT; ctx.fillRect(playX - 1, y, 2, tall);
      }

      if (runs) for (const [last, run] of runs) {
        const a = song.notes[run.from].beat, b = song.notes[last].beat + song.notes[last].beats;
        if (b <= start + 1e-6 || a >= end - 1e-6) continue;
        const missed = results.slice(run.from, last + 1).some(r => r.keeps === false), x0 = X(Math.max(a, start)) - g;
        ctx.fillStyle = missed ? 'rgba(140,149,184,.12)' : RUN_FILL;
        ctx.fillRect(x0, Y(27.4), X(Math.min(b, end)) - g * 1.2 - x0, 5.4 * g);
        if (!within(a)) continue;   // named where it starts
        ctx.textAlign = 'left'; ctx.fillStyle = missed ? FADED : COLORS.run;
        ctx.font = `800 ${g * 1.05}px Figtree, system-ui, sans-serif`;
        ctx.fillText(`RUN ×${run.length}`, x0 + g * 0.4, Y(this.overRun(song, run, last)));
      }

      for (const r of song.rests) if (within(r.beat)) this.rest(X(r.beat), r.beats);
      song.notes.forEach((n, i) => {
        const heads = n.heads ?? [n], color = colorOf(i);
        heads.forEach((head, j) => {
          const before = heads[j - 1], after = heads[j + 1];
          if (!within(head.beat)) return;
          ctx.globalAlpha = 0.16; ctx.fillStyle = color;
          ctx.fillRect(X(head.beat), Y(head.pos) - g * 0.36, Math.max(0, head.beats * ppb - g * 0.7), g * 0.72);
          ctx.globalAlpha = 1;
          this.note(head, X(head.beat), color, j ? false : hints);
          // A tie over the end of a line is drawn in two halves.
          if (before) this.tie(within(before.beat) ? X(before.beat) : X(head.beat) - 2.4 * g, X(head.beat), head.pos);
          if (after && !within(after.beat)) this.tie(X(head.beat), endX + 0.4 * g, head.pos);
        });
      });
      if (hints === 'tabs') {
        const notes = song.notes, wide = ppb / g, gap = i => notes[i + 1] ? (notes[i + 1].beat - notes[i].beat) * wide : 99, fits = i => Math.min(5.8, gap(i) - 0.4);
        const y = this.bottom + g * (this.hintAt - 0.6);
        notes.forEach((n, i) => {
          if (!within(n.beat)) return;
          const size = g * Math.min(fits(i), i ? 2 * gap(i - 1) - 0.5 - fits(i - 1) : 99);
          ctx.globalAlpha = n.beat + n.beats <= now ? 0.5 : 1;
          this.ocarina(n.midi, X(n.beat) - size / 2, y, size, n === current ? ACCENT : SOFT);
          ctx.textAlign = 'center'; ctx.fillStyle = INK; ctx.font = `700 ${Math.max(11, g)}px Figtree, system-ui, sans-serif`;
          ctx.fillText(n.name.slice(0, -1), X(n.beat), y + 4.6 * g);
        });
        ctx.globalAlpha = 1;
      }
      for (const b of song.beams) if (within(b[0].beat)) this.beam(b, X, n => colorOf(song.notes.indexOf(n.of ?? n)));

      // Glows are slow to draw and a page shows a lot of line, so draw each stretch of one colour
      // in one go, and only light up the line of music being played.
      ctx.shadowBlur = calm || k !== line ? 0 : 6 + 18 * heat;
      ctx.lineWidth = Math.max(2.5, g * (0.24 + 0.16 * heat)); ctx.lineCap = ctx.lineJoin = 'round';
      let drawing = false, tone;
      const flush = () => { if (drawing) ctx.stroke(); drawing = false; };
      for (let i = 1; i < trace.length; i++) {
        const a = trace[i - 1], b = trace[i];
        if (!within(a.beat) || !within(b.beat) || (b.beat - a.beat) * song.secPerBeat > 0.2 || Math.abs(a.step - b.step) > 1.5) { flush(); continue; }
        if (!drawing || b.tone !== tone) {
          flush();
          drawing = true; tone = b.tone;
          ctx.strokeStyle = ctx.shadowColor = TONES[tone] ?? NO_TONE;
          ctx.beginPath(); ctx.moveTo(X(a.beat), Y(a.step + this.clef.move));
        }
        ctx.lineTo(X(b.beat), Y(b.step + this.clef.move));
      }
      flush();
      ctx.shadowBlur = 0;
      if (tip && within(tip.beat) && (now - tip.beat) * song.secPerBeat < 0.3) {
        ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.arc(X(tip.beat), Y(tip.step + this.clef.move), g * 0.32, 0, 7); ctx.fill();
      }
    }

    this.bottom = here.bottom;
    this.effects();
    for (const popup of popups) {   // over the note it is about
      const { x, bottom } = this.spot(popup.beat ?? now);
      this.popup(popup, Math.max(5 * g, Math.min(w - 5 * g, x)), Math.max(1.8 * g, bottom - g * (this.popupAt + 0.4 + popup.age * 0.6)), calm);
    }
    ctx.globalAlpha = 1;
  }

  popup(p, x, y, calm) {
    const { ctx, g } = this, pop = calm ? 1 : 1 + 0.45 * Math.max(0, 1 - p.age / 0.14);
    ctx.textAlign = 'center';
    ctx.globalAlpha = Math.max(0, 1 - p.age);
    ctx.fillStyle = COLORS[p.grade];
    ctx.font = `800 ${g * 1.75 * pop}px Figtree, system-ui, sans-serif`;
    ctx.fillText(p.text, x, y);
    if (p.sub) { ctx.font = `800 ${g * 1.25}px Figtree, system-ui, sans-serif`; ctx.fillText(p.sub, x, y + g * 1.45); }
  }

  header(song, headEnd) {
    const { ctx, h, g, Y } = this;
    const fade = ctx.createLinearGradient(headEnd - g, 0, headEnd + g, 0);
    fade.addColorStop(0, PAPER); fade.addColorStop(1, CLEAR);
    ctx.fillStyle = fade; ctx.fillRect(0, 0, headEnd + g, this.tabTop === null ? h : this.tabTop - 0.3 * g);   // tabs scroll on underneath
    ctx.fillStyle = LINE;
    for (let i = 0; i < 5; i++) ctx.fillRect(0, Math.round(Y(18 + i * 2)), headEnd, 1.25);

    this.signature(song);
  }

  /** Clef, key signature and, unless `time` is false, time signature. */
  signature(song, time = true) {
    const { ctx, g, Y } = this;
    if (this.clef.name === 'treble') this.trebleClef(); else this.bassClef();

    const flats = song.sharps < 0, places = SIGNATURES[this.clef.name];
    ctx.fillStyle = INK; ctx.textAlign = 'center';
    ctx.font = `${g * 2.7}px "Segoe UI Symbol", "Apple Symbols", "Noto Music", serif`;
    ctx.textBaseline = 'middle';
    for (let i = 0; i < Math.abs(song.sharps); i++) {
      ctx.fillText(flats ? '♭' : '♯', g * (5.1 + i * 1.05), Y((flats ? places.flats : places.sharps)[i]));
    }
    ctx.textBaseline = 'alphabetic';
    if (!time) return;
    ctx.textBaseline = 'middle';
    const tx = g * (5.6 + Math.abs(song.sharps) * 1.05);
    ctx.font = `800 ${g * 2.5}px "Bodoni Moda", Georgia, serif`;
    ctx.fillText(song.dotted ? 6 : song.beatsPerBar, tx, Y(24) + g * 0.1);
    ctx.fillText(song.dotted ? 8 : 4, tx, Y(20) + g * 0.1);
    ctx.textBaseline = 'alphabetic';
  }

  trebleClef() {
    const { ctx, g, Y } = this;
    ctx.save();
    ctx.translate(g * 2.1, Y(20)); ctx.scale(g, g);
    ctx.fillStyle = ctx.strokeStyle = INK; ctx.lineCap = 'round';
    for (const [x0, y0, x1, y1, width] of clefStrokes()) {
      ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(-0.36, 2.12, 0.27, 0, 7); ctx.fill();
    ctx.restore();
    if (this.clef.octave) {
      ctx.fillStyle = INK; ctx.textAlign = 'center';
      ctx.font = `800 ${g * 1.3}px "Bodoni Moda", Georgia, serif`;
      ctx.fillText('8', g * 2.2, Y(20) + g * (this.clef.octave === 'up' ? -5.2 : 3.9));
    }
  }

  bassClef() {   // its dots sit either side of the F line
    const { ctx, g, Y } = this;
    ctx.save();
    ctx.translate(g * 1.1, Y(24)); ctx.scale(g, g);
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(0.32, 0.05, 0.42, 0, 7); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-0.1, 0);
    ctx.bezierCurveTo(-0.1, -0.7, 0.45, -1.02, 1.05, -1.02);
    ctx.bezierCurveTo(1.95, -1.02, 2.4, -0.4, 2.35, 0.35);
    ctx.bezierCurveTo(2.25, 1.55, 1.1, 2.4, -0.35, 2.95);
    ctx.bezierCurveTo(0.95, 2.1, 1.65, 1.35, 1.65, 0.25);
    ctx.bezierCurveTo(1.65, -0.45, 1.4, -0.85, 0.95, -0.85);
    ctx.bezierCurveTo(0.5, -0.85, 0.15, -0.6, 0.1, -0.1);
    ctx.fill();
    for (const y of [-0.5, 0.5]) { ctx.beginPath(); ctx.arc(2.85, y, 0.2, 0, 7); ctx.fill(); }
    ctx.restore();
  }

  note(n, x, color, hints) {
    const { ctx, g, Y } = this, y = Y(n.pos);
    ctx.fillStyle = INK;
    for (let s = 16; s >= n.pos; s -= 2) ctx.fillRect(x - g, Y(s), g * 2, 1.5);
    for (let s = 28; s <= n.pos; s += 2) ctx.fillRect(x - g, Y(s), g * 2, 1.5);

    ctx.fillStyle = ctx.strokeStyle = color;
    const open = n.beats >= 2;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(n.beats >= 4 ? 0 : -0.35);
    ctx.beginPath(); ctx.ellipse(0, 0, g * 0.66, g * 0.47, 0, 0, 7);
    if (open) { ctx.lineWidth = g * 0.2; ctx.stroke(); } else ctx.fill();
    ctx.restore();
    if ([0.75, 1.5, 3].includes(n.beats)) {
      ctx.beginPath(); ctx.arc(x + g * 1.05, y - (n.pos % 2 ? 0 : g * 0.25), g * 0.17, 0, 7); ctx.fill();
    }
    if (n.accidental) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `${g * 2.2}px "Segoe UI Symbol", "Apple Symbols", "Noto Music", serif`;
      ctx.fillText(n.accidental, x - g * 1.35, y);
      ctx.textBaseline = 'alphabetic';
    }
    if (n.beats < 4 && !n.beamed) {
      const up = n.pos < MIDDLE_LINE, sx = x + (up ? 0.58 : -0.58) * g, tip = y + (up ? -3.4 : 3.4) * g;
      ctx.fillRect(sx - g * 0.07, Math.min(y, tip), g * 0.14, 3.4 * g);
      for (let f = 0, count = n.beats < 0.3 ? 2 : n.beats < 0.6 ? 1 : 0; f < count; f++) {
        const d = up ? 1 : -1, fy = tip + d * f * g * 0.8;
        ctx.lineWidth = g * 0.22; ctx.beginPath(); ctx.moveTo(sx, fy);
        ctx.quadraticCurveTo(sx + g * 0.2, fy + d * g * 0.8, sx + g * 0.95, fy + d * g * 1.7); ctx.stroke();
      }
    }
    if (Math.abs(n.beats - 2 / 3) < 0.01) {   // quarter and eighth in the time of one beat
      ctx.textAlign = 'center'; ctx.font = `italic 600 ${g * 1.2}px "Bodoni Moda", Georgia, serif`;
      ctx.fillText('3', x + this.ppb / 3, Math.min(Y(26), y - 3.4 * g) - g * 0.6);
    }
    if (n.word) {
      ctx.textAlign = 'center'; ctx.fillStyle = color;
      ctx.font = `700 ${Math.max(12, g * 1.15)}px Figtree, system-ui, sans-serif`;
      ctx.fillText(n.word, x, this.bottom + g * this.hintAt);
    }
    if (hints === 'names' || (hints === 'fingers' && n.fingering)) {
      ctx.textAlign = 'center'; ctx.fillStyle = SOFT;
      ctx.font = `600 ${Math.max(11, g * 0.95)}px Figtree, system-ui, sans-serif`;
      ctx.fillText(hints === 'names' ? n.name.slice(0, -1) : `${n.fingering.string}${n.fingering.finger} ${n.fingering.position}`.trim(), x, this.bottom + g * (this.hintAt + (n.word !== undefined ? 1.6 : 0)));
    }
  }

  tie(x0, x1, pos) {   // curves away from the stems
    const { ctx, g } = this, d = pos < MIDDLE_LINE ? 1 : -1, y = this.Y(pos) + d * g * 0.75;
    ctx.strokeStyle = INK; ctx.lineWidth = g * 0.16;
    ctx.beginPath(); ctx.moveTo(x0 + g * 0.4, y); ctx.quadraticCurveTo((x0 + x1) / 2, y + d * g * 0.9, x1 - g * 0.4, y); ctx.stroke();
  }

  beam(notes, X, colorOf) {
    const { ctx, g, Y } = this;
    const far = notes.reduce((a, n) => Math.abs(n.pos - MIDDLE_LINE) > Math.abs(a.pos - MIDDLE_LINE) ? n : a);
    const up = far.pos < MIDDLE_LINE, d = up ? -1 : 1, first = notes[0], last = notes[notes.length - 1];
    const sx = n => X(n.beat) + (up ? 0.58 : -0.58) * g;
    const x0 = sx(first), run = sx(last) - x0;
    const slope = Math.max(-0.8 * g, Math.min(0.8 * g, (Y(last.pos) - Y(first.pos)) / 2)) / run;
    // Push the beam out until every stem is long enough.
    const reach = notes.map(n => Y(n.pos) + d * 2.8 * g - slope * (sx(n) - x0));
    const base = up ? Math.min(...reach) : Math.max(...reach);
    const at = x => base + slope * (x - x0);
    for (const n of notes) {
      ctx.fillStyle = colorOf(n);
      ctx.fillRect(sx(n) - g * 0.07, Math.min(Y(n.pos), at(sx(n))), g * 0.14, Math.abs(Y(n.pos) - at(sx(n))));
    }
    const bar = (a, b, off) => {
      ctx.beginPath(); ctx.moveTo(a, at(a) + off); ctx.lineTo(b, at(b) + off);
      ctx.lineTo(b, at(b) + off - d * g * 0.45); ctx.lineTo(a, at(a) + off - d * g * 0.45); ctx.fill();
    };
    ctx.fillStyle = INK;
    if (Math.abs(first.beats - 1 / 3) < 0.01) {   // triplet
      ctx.textAlign = 'center'; ctx.font = `italic 600 ${g * 1.2}px "Bodoni Moda", Georgia, serif`;
      ctx.fillText('3', x0 + run / 2, at(x0 + run / 2) + (up ? -g * 0.45 : g * 1.3));
    }
    bar(x0 - g * 0.07, x0 + run + g * 0.07, 0);
    for (let i = 1; i < notes.length; i++) {
      if (notes[i].beats >= 0.3) continue;
      if (notes[i - 1].beats < 0.3) bar(sx(notes[i - 1]), sx(notes[i]), -d * g * 0.75);
      else if (!(notes[i + 1]?.beats < 0.3)) bar(sx(notes[i]) - g * 0.8, sx(notes[i]), -d * g * 0.75);   // one sixteenth after a dotted eighth
    }
  }

  rest(x, beats) {
    const { ctx, g, Y } = this;
    ctx.fillStyle = ctx.strokeStyle = INK;
    if (beats >= 4) ctx.fillRect(x - g * 0.6, Y(24), g * 1.2, g * 0.5);
    else if (beats >= 2) ctx.fillRect(x - g * 0.6, Y(22) - g * 0.5, g * 1.2, g * 0.5);
    else {
      ctx.save(); ctx.translate(x, Y(22)); ctx.scale(g, g); ctx.lineWidth = 0.28; ctx.beginPath();
      if (beats >= 1) { ctx.moveTo(-0.3, -1.4); ctx.lineTo(0.3, -0.6); ctx.quadraticCurveTo(-0.2, -0.1, 0.35, 0.6); ctx.quadraticCurveTo(-0.6, 0.4, -0.1, 1.3); }
      else { ctx.arc(-0.3, -0.5, 0.15, 0, 7); ctx.moveTo(-0.3, -0.4); ctx.lineTo(0.4, -0.6); ctx.lineTo(-0.1, 1); }
      ctx.stroke(); ctx.restore();
    }
  }
}

// Scoring. Works on a list of frames { t, midi, rms }, where t is song time in
// seconds and midi is a fractional MIDI number, or null when nothing clear sounds.

export const LEVELS = {
  relaxed:  { label: 'Relaxed',  centsFull: 12, centsZero: 50, timeFull: 0.06, timeZero: 0.2 },
  standard: { label: 'Standard', centsFull: 8,  centsZero: 36, timeFull: 0.045, timeZero: 0.15 },
  strict:   { label: 'Strict',   centsFull: 5,  centsZero: 25, timeFull: 0.03, timeZero: 0.1 },
};

/** Scoring rules for a performance. Voices scoop and waver more than a cello,
 *  so singing gets wider pitch limits. Groups always need the written octave. */
export function rulesFor(level, { voice = false, group = false, anyOctave = false } = {}) {
  const base = LEVELS[level];
  // In a group, other voices can cover a singer's new syllable, so a missing restart costs little.
  // Voices slide into notes, so they get a little longer to arrive and their pitch is judged after the slide.
  const sung = { ...base, centsFull: base.centsFull + 6, centsZero: base.centsZero + 12, timeFull: base.timeFull + 0.03, timeZero: base.timeZero + 0.03, settle: 0.12 };
  if (group) return { ...sung, wobble: 1.2, unheardRestart: 0.85 };
  return voice ? { ...sung, wobble: 1.2, vibratoBonus: 20, anyOctave } : { ...base, anyOctave };
}

const REACH = 0.75;       // semitones: further off than this is a different note
const GAP = 0.045;        // dropouts shorter than this don't break a note
const ATTACK_RISE = 1.3;  // loudness jump that counts as a new bow stroke

/** Octaves (in semitones) between a heard pitch and the written one. */
export const octaveShift = (heard, written) => 12 * Math.round((heard - written) / 12);

const KEEP = 0.6;         // a note scoring less than this breaks the combo
/** Cents off at which even a perfectly timed note breaks the combo. */
export const breakCents = level => level.centsZero - KEEP ** 2 * (level.centsZero - level.centsFull);
/** How a pitch is shown while it sounds: 'good', 'close', or 'bad' once it would break the combo. */
export const toneOf = (cents, level) => Math.abs(cents) >= breakCents(level) ? 'bad' : Math.abs(cents) <= level.centsFull ? 'good' : 'close';

const ramp = (x, full, zero) => Math.max(0, Math.min(1, (zero - x) / (zero - full)));
export const median = a => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Look for vibrato in points [{ t, x }] (x in semitones): a steady 4-8 Hz wave.
 *  Returns { rate, width, center } for the clearest half second, or null. */
export function findVibrato(points) {
  const SPAN = 0.5, SHORTEST = 0.36;
  if (!points.length || points[points.length - 1].t - points[0].t < SHORTEST) return null;
  let best = null;
  const last = points[points.length - 1].t;
  for (let from = points[0].t; from === points[0].t || from + SPAN <= last + 0.02; from += 0.1) {
    const win = points.filter(p => p.t >= from && p.t <= from + SPAN), n = win.length;
    if (n < 16 || win[n - 1].t - win[0].t < SHORTEST) continue;
    // Take out any steady drift, then see how much of the rest one sine wave explains.
    const mt = win.reduce((s, p) => s + p.t, 0) / n, mx = win.reduce((s, p) => s + p.x, 0) / n;
    const slope = win.reduce((s, p) => s + (p.t - mt) * (p.x - mx), 0) / win.reduce((s, p) => s + (p.t - mt) ** 2, 0);
    const rest = win.map(p => p.x - mx - slope * (p.t - mt)), total = rest.reduce((s, v) => s + v * v, 0);
    if (total / n < 0.005) continue;   // steadier than about 10 cents
    for (let rate = 4; rate <= 8; rate += 0.25) {
      let ss = 0, cc = 0, sc = 0, xs = 0, xc = 0;
      win.forEach((p, i) => {
        const a = 2 * Math.PI * rate * (p.t - mt), s = Math.sin(a), c = Math.cos(a);
        ss += s * s; cc += c * c; sc += s * c; xs += rest[i] * s; xc += rest[i] * c;
      });
      const det = ss * cc - sc * sc, a = (xs * cc - xc * sc) / det, b = (xc * ss - xs * sc) / det;
      const fit = (a * xs + b * xc) / total, width = Math.hypot(a, b);
      if (fit >= 0.65 && width >= 0.12 && width <= 1 && (!best || fit > best.fit)) best = { fit, rate, width, center: mx };
    }
  }
  return best;
}

function findRuns(frames, matches, minLength) {
  const runs = [];
  let run = null;
  for (const f of frames) {
    if (!matches(f)) continue;
    if (run && f.t - run.end <= GAP) run.end = f.t;
    else runs.push(run = { start: f.t, end: f.t });
  }
  return runs.filter(r => r.end - r.start >= minLength);
}

// A bow change or pluck: loudness bottoms out, then climbs within 100 ms.
function findAttacks(frames) {
  const out = [];
  for (let i = 1; i < frames.length - 1; i++) {
    const f = frames[i];
    if (f.rms > frames[i - 1].rms || f.rms > frames[i + 1].rms) continue;
    let peak = 0;
    for (let j = i + 1; j < frames.length && frames[j].t - f.t <= 0.1; j++) peak = Math.max(peak, frames[j].rms);
    if (peak >= f.rms * ATTACK_RISE) out.push(f.t);
  }
  return out;
}

/** Judge one note { midi, start, end }. `prev` is the previous note, if any.
 *  level.anyOctave accepts the note in whichever octave it is played. */
export function judgeNote(note, prev, frames, level) {
  const { start, end, midi } = note;
  const dur = end - start;
  const early = prev ? Math.min(0.2, (prev.end - prev.start) / 2) : 0.3;
  const from = start - early;
  const win = frames.filter(f => f.t >= from && f.t <= end);
  const shift = f => level.anyOctave ? octaveShift(f.midi, midi) : 0;
  const off = f => f.midi - shift(f) - midi;
  const matches = f => f.midi !== null && Math.abs(off(f)) <= REACH;
  // Wide vibrato swings past the matching range, so voices get more room once a note has begun.
  const holds = f => f.midi !== null && Math.abs(off(f)) <= (level.wobble ?? REACH);
  const runs = findRuns(win, matches, Math.min(0.06, dur * 0.3));

  if (!runs.length) return { ...miss(), heard: mostHeard(win.filter(f => f.t >= start)) };

  // Repeated note: the pitch was already sounding, so look for a new bow stroke.
  let onset = runs[0].start;
  const samePitch = prev && (level.anyOctave ? (prev.midi - midi) % 12 === 0 : prev.midi === midi);
  const carried = samePitch && runs[0].start - from < 0.03;
  if (carried) {
    // An octave leap (G2 to G3) is also a clear start, so group by octave.
    const octaves = [...new Set(win.filter(holds).map(shift))];
    const restarts = octaves.flatMap(o => findRuns(win, f => holds(f) && shift(f) === o, Math.min(0.06, dur * 0.3)))
      .map(r => r.start).filter(t => t - from >= 0.03);
    const starts = [...restarts, ...findAttacks(win)];
    onset = starts.length
      ? starts.reduce((a, b) => (Math.abs(b - start) < Math.abs(a - start) ? b : a))
      : null;
  }

  const timing = onset === null ? null : onset - start;
  // No audible restart gets part credit: a smooth bow change can be inaudible.
  const timeScore = timing === null ? level.unheardRestart ?? 0.3 : ramp(Math.abs(timing), level.timeFull, level.timeZero);

  const soundFrom = Math.max(start, onset ?? start);
  const body = win.filter(f => f.t >= soundFrom);
  const good = body.filter(holds);
  const hold = body.length ? Math.min(1, good.length / body.length / 0.8) : 0;

  // The median forgives vibrato and the first scratch of the bow.
  const settled = good.filter(f => f.t >= soundFrom + (level.settle ? Math.min(level.settle, dur * 0.4) : Math.min(0.04, dur * 0.15)));
  let cents = median((settled.length ? settled : win.filter(matches)).map(f => off(f) * 100));

  let vibrato = null;
  if (level.vibratoBonus) {
    vibrato = findVibrato(good.filter(f => f.t >= soundFrom + 0.1).map(f => ({ t: f.t, x: off(f) })));
    if (vibrato) cents = vibrato.center * 100;   // judge the middle of the wave, not its edges
  }
  if (Math.abs(cents) > REACH * 100) return { ...miss(), heard: mostHeard(win.filter(f => f.t >= start)) };

  const pitch = ramp(Math.abs(cents), level.centsFull, level.centsZero);
  const rhythm = 0.65 * timeScore + 0.35 * hold;
  // Multiplied, not averaged: good timing can't rescue a note that is out of tune, or the reverse.
  const score = Math.sqrt(pitch * rhythm);
  const keeps = score >= KEEP;
  const grade = !keeps ? 'rough' : score >= 0.95 ? 'perfect' : score >= 0.8 ? 'great' : 'ok';
  return { hit: true, keeps, grade, score, pitch, rhythm, cents, timing, hold, heard: null, vibrato: vibrato !== null && pitch >= 0.5 };
}

const miss = () => ({ hit: false, keeps: false, grade: 'miss', score: 0, pitch: 0, rhythm: 0, cents: null, timing: null, hold: 0, vibrato: false });

function mostHeard(frames) {
  const counts = new Map();
  for (const f of frames) if (f.midi !== null) {
    const m = Math.round(f.midi);
    counts.set(m, (counts.get(m) || 0) + 1);
  }
  let best = null, n = frames.length * 0.3;
  for (const [m, c] of counts) if (c >= n) { best = m; n = c; }
  return best;
}

/** Feeds frames in, hands judged notes out as each one ends. */
export class Judge {
  constructor(notes, level) {
    this.notes = notes;
    this.level = level;
    this.frames = [];
    this.results = [];
    this.points = 0;
    this.streak = 0;
    this.bestStreak = 0;
  }

  get multiplier() { return Math.min(4, 1 + Math.floor(this.streak / 8)); }
  get done() { return this.results.length === this.notes.length; }

  push(frame) {
    this.frames.push(frame);
    const fresh = [];
    while (!this.done && this.notes[this.results.length].end < frame.t) {
      const i = this.results.length;
      const r = judgeNote(this.notes[i], this.notes[i - 1], this.frames, this.level);
      this.results.push(r);
      this.streak = r.keeps ? this.streak + 1 : 0;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      this.points += (Math.round(100 * r.score) + (r.vibrato ? this.level.vibratoBonus : 0)) * this.multiplier;
      fresh.push({ index: i, result: r });
      const next = this.notes[i + 1];
      if (next) this.frames = this.frames.filter(f => f.t >= next.start - 0.35);
    }
    return fresh;
  }

  summary() {
    const n = this.notes.length, avg = k => this.results.reduce((s, r) => s + r[k], 0) / n;
    const hits = this.results.filter(r => r.hit);
    return {
      accuracy: avg('score'), pitch: avg('pitch'), rhythm: avg('rhythm'),
      vibrato: hits.filter(r => r.vibrato).length,
      hits: hits.length, total: n, points: this.points, bestStreak: this.bestStreak,
      cents: median(hits.map(r => r.cents)),
      timing: median(hits.filter(r => r.timing !== null).map(r => r.timing)),
      timedNotes: hits.filter(r => r.timing !== null).length,
    };
  }
}

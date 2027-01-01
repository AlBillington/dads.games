// Keeps the drawn pitch line steady. Pitch detection now and then slips for a moment, often by
// an octave, so a jump is drawn only once it has lasted. Scoring doesn't use any of this.
import { octaveShift } from './judge.js';

const JUMP = 0.8;          // semitones between looks that count as a jump
const HOLD = 0.06;         // seconds a new pitch must last
const HOLD_OCTAVE = 0.15;  // longer for the slips detectors make: octaves and twelfths
const BREAK = 0.25;        // after this much silence the line starts afresh

export class SteadyLine {
  constructor(anyOctave) { Object.assign(this, { anyOctave, shift: null, shown: null, waiting: [] }); }

  /** Semitones to take off a heard pitch to draw it by the written note. Changes octave only
   *  when that puts it on the note, so holding the last note late doesn't flip the line. */
  octave(midi, target) {
    if (!this.anyOctave || !target) return this.shift ?? 0;
    const shift = octaveShift(midi, target.midi);
    if (this.shift === null || Math.abs(midi - shift - target.midi) < 1) this.shift = shift;
    return this.shift;
  }

  /** Add a point { t, midi, ... }. Returns the points that are now safe to draw, oldest first. */
  push(p) {
    const old = this.shown && p.t - this.shown.t > BREAK, jump = this.shown && !old ? Math.abs(p.midi - this.shown.midi) : null;
    if (jump !== null && jump <= JUMP) { this.waiting = []; this.shown = p; return [p]; }
    const last = this.waiting[this.waiting.length - 1];
    if (last && (Math.abs(p.midi - last.midi) > JUMP || p.t - last.t > 0.05)) this.waiting = [];
    this.waiting.push(p);
    const slip = jump !== null && [12, 19, 24].some(x => Math.abs(jump - x) < 0.6);
    if (p.t - this.waiting[0].t < (slip ? HOLD_OCTAVE : HOLD)) return [];
    const ready = this.waiting;
    this.waiting = []; this.shown = p;
    return ready;
  }
}

/** Uses open strings as buttons: notices one being bowed and held.
 *  A string left ringing doesn't count, as it fades, nor does one already sounding at the start. */
export class StringKeys {
  /** `holds` is { midi: seconds to hold it }. */
  constructor(holds) {
    Object.assign(this, { holds, midis: Object.keys(holds).map(Number), wait: 0, began: null, loud: 0, at: null, last: -1, used: null, usedAt: 0, repeats: false });
    this.start(0, 0);
  }

  start(t, rms) { Object.assign(this, { from: t, peak: rms, low: Infinity }); }

  /** Feed { t, midi, rms }. Returns { midi, repeat } once a string has been held, and again, with
   *  `repeat` true, for as long as the same bowing goes on. Otherwise null. */
  push({ t, midi, rms }) {
    this.began ??= t;
    this.loud = Math.max(rms, this.loud * 0.995);
    const hit = midi === null || rms < this.loud * 0.2 ? null : this.midis.find(m => Math.abs(midi - m) < 0.6) ?? null;
    // `used` is a string that has had its say. It counts again after a gap or a new bow stroke.
    if (hit !== null && t - this.began < 0.25) this.used = hit;
    if (hit === this.used) this.usedAt = t;
    else if (t - this.usedAt > 0.25) this.used = null;

    if (hit !== this.at) {
      if (this.at !== null && t - this.last < 0.08) return null;   // a flicker, not a change
      this.at = hit; this.repeats = false;
      this.start(t, rms);
    }
    this.last = t;
    if (hit === null) return null;
    this.peak = Math.max(this.peak, rms);
    const fading = rms < this.peak * 0.7;
    if (hit === this.used) {
      if (fading) { this.repeats = false; this.low = Math.min(this.low, rms); }
      if (rms > this.low * 1.6) { this.used = null; this.start(t, rms); }   // bowed again while still ringing
      else if (this.repeats && t - this.from >= this.wait) { this.from = t; this.wait = 0.35; return { midi: hit, repeat: true }; }
      return null;
    }
    if (rms < this.peak * 0.8) this.start(t, rms);
    // Something much softer than the bowing so far is another string ringing on.
    if (t - this.from < this.holds[hit] || rms < this.loud * 0.35) return null;
    Object.assign(this, { used: hit, usedAt: t, from: t, wait: 0.9, repeats: true });   // a long pause first, so one stroke is one step
    return { midi: hit, repeat: false };
  }
}

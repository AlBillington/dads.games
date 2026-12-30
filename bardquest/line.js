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

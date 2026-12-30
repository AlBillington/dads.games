// The arcade rules on top of the scoring: health, note runs and letter grades.
export const WORDS = { perfect: 'PERFECT!', great: 'GREAT!', ok: 'GOOD', rough: 'ALMOST', miss: 'MISS' };
const GAIN = { perfect: 0.04, great: 0.03, ok: 0.015 };
const MISS = { relaxed: -0.06, standard: -0.09, strict: -0.13 };
export const RUN_BONUS = 25;   // points per note

/** Quick passages: four or more notes in a row of half a beat or less. Keyed by last note. */
export function noteRuns(notes) {
  const runs = new Map();
  let first = 0;
  for (let i = 0; i <= notes.length; i++) {
    const n = notes[i], prev = notes[i - 1];
    const joined = n && n.beats <= 0.5 && prev && prev.beats <= 0.5 && Math.abs(prev.beat + prev.beats - n.beat) < 1e-6;
    if (joined) continue;
    if (i - first >= 4) runs.set(i - 1, { from: first, length: i - first });
    first = i;
  }
  return runs;
}

/** What happens when health runs out. */
export const DEATHS = { end: 'End the song', finish: "Let me finish, but it's a fail", never: "Nothing, I can't fail" };

/** Starts half full. Good notes fill it, broken combos drain it. Once empty it stays empty,
 *  unless you can't fail. Shared by everyone singing, so each person's notes move it less. */
export class Health {
  constructor(level, singers = 1, canFail = true) { Object.assign(this, { value: 0.5, dead: false, level, singers, canFail }); }
  take(grade) {
    if (this.dead) return 0;
    const change = grade === 'miss' ? MISS[this.level] : grade === 'rough' ? MISS[this.level] / 2 : GAIN[grade];
    this.value = Math.max(0, Math.min(1, this.value + change / this.singers));
    if (this.value < 1e-6) { this.value = 0; this.dead = this.canFail; }
    return this.value;
  }
}

/** Best to worst: A++ (every note perfect), AAA (full combo), AA, A+, A, B, C, D, F (out of health). */
export function letterGrade(accuracy, { fullCombo = false, allPerfect = false, failed = false } = {}) {
  if (failed) return 'F';
  if (allPerfect) return 'A++';
  if (fullCombo && accuracy >= 0.97) return 'AAA';
  return accuracy >= 0.92 ? 'AA' : accuracy >= 0.88 ? 'A+' : accuracy >= 0.84 ? 'A' : accuracy >= 0.7 ? 'B' : accuracy >= 0.5 ? 'C' : 'D';
}

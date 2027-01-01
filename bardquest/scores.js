// The speeds, and one high score per song at each of them. Practice waits for every note and keeps no score.
import { letterGrade } from './arena.js';

export const SPEEDS = { practice: { label: 'Practice', rate: 1, waits: true }, slow: { label: 'Slow', rate: 0.6 }, full: { label: 'Full speed', rate: 1 }, fast: { label: 'Fast', rate: 1.25 } };
export const bpmAt = (song, speed) => Math.round(song.bpm * SPEEDS[speed].rate);
const LETTERS = ['F', 'D', 'C', 'B', 'A', 'A+', 'AA', 'AAA', 'A++'];

/**
 * Add a finished run to the high scores. Points, accuracy and grade each keep their own best.
 * A failed run (F) changes nothing.
 */
export function addRun(scores, key, speed, { points, accuracy, letter }) {
  const old = scores[key]?.[speed];
  if (letter === 'F') return { scores, record: false, entry: old };
  const entry = {
    points: Math.max(points, old?.points ?? 0),
    accuracy: Math.max(accuracy, old?.accuracy ?? 0),
    letter: old && LETTERS.indexOf(old.letter) > LETTERS.indexOf(letter) ? old.letter : letter,
  };
  return { scores: { ...scores, [key]: { ...scores[key], [speed]: entry } }, record: points > (old?.points ?? 0), entry };
}

/** Bring over bests from before there were speeds: accuracy only, filed under the
 *  fastest speed they reached. Songs used to start at 80% of their written tempo. */
export function fromOldBests(best, tempos, songs) {
  let scores = {};
  for (const [name, accuracy] of Object.entries(best)) {
    const [, id, singers = ''] = name.match(/^(.*?)(?::-?\d+)?(?::8va)?(:x\d)?$/), song = songs.find(s => s.id === id);
    const rate = song && tempos[id] ? tempos[id] / song.bpm : 0.8;
    const speed = Object.keys(SPEEDS).filter(s => !SPEEDS[s].waits && SPEEDS[s].rate <= rate + 0.01).pop() ?? 'slow';
    scores = addRun(scores, id + singers, speed, { points: 0, accuracy, letter: letterGrade(accuracy / 100) }).scores;
  }
  return scores;
}

/** Failed runs used to be saved. Leave out the speeds that have only ever been failed. */
export const dropFails = scores => Object.fromEntries(Object.entries(scores).map(([key, speeds]) => [key, Object.fromEntries(Object.entries(speeds).filter(([, s]) => s.letter !== 'F'))]));

/** There used to be a Moderate speed. It was faster than Slow, so its scores count there. */
export function dropModerate(scores) {
  const better = (a, b) => (LETTERS.indexOf(a) > LETTERS.indexOf(b) ? a : b);
  return Object.fromEntries(Object.entries(scores).map(([key, { moderate: m, ...rest }]) => {
    const s = rest.slow;
    if (m) rest.slow = s ? { points: Math.max(s.points, m.points), accuracy: Math.max(s.accuracy, m.accuracy), letter: better(s.letter, m.letter) } : m;
    return [key, rest];
  }));
}

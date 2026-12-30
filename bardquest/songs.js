import { harmonise } from './piano.js';

// Songs as text: `F#3:1.5` is a pitch and a length in beats (1 if left out, 1/3 for a triplet),
// `R` is a rest, `|` ends a bar. As written, everything sits in first position;
// arrange() moves a song to another key or up an octave.
// `chords` is the piano's harmony in the same bars: `G D7` splits a bar evenly, `G:3 D7:1` doesn't.

const LETTERS = 'CDEFGAB';
const SEMIS = [0, 2, 4, 5, 7, 9, 11];
const SHARP_ORDER = 'FCGDAEB', FLAT_ORDER = 'BEADGCF';
const SHARP_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const FLAT_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

/** Name a pitch, spelled to suit a key (sharps < 0 means a flat key). */
export const midiName = (m, sharps = 0) => (sharps < 0 ? FLAT_NAMES : SHARP_NAMES)[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);

// Major keys: letter index, semitones above C, and key signature.
export const KEYS = [
  ['C', 0, 0, 0], ['D♭', 1, 1, -5], ['D', 1, 2, 2], ['E♭', 2, 3, -3], ['E', 2, 4, 4], ['F', 3, 5, -1],
  ['G♭', 4, 6, -6], ['G', 4, 7, 1], ['A♭', 5, 8, -4], ['A', 5, 9, 3], ['B♭', 6, 10, -2], ['B', 6, 11, 5],
].map(([name, letter, semis, sharps]) => ({ name, letter, semis, sharps }));
export const keyOf = sharps => KEYS.find(k => k.sharps === sharps);
const MINOR = { 0: 'A', 1: 'E', 2: 'B', 3: 'F♯', 4: 'C♯', 5: 'G♯', '-1': 'D', '-2': 'G', '-3': 'C', '-4': 'F', '-5': 'B♭', '-6': 'E♭' };
// minor: true, or 'mixolydian' for a tune centred on the fifth note of its key signature.
export const keyLabel = (sharps, minor) => minor === 'mixolydian' ? `${KEYS.find(k => k.semis === (keyOf(sharps).semis + 7) % 12).name} Mixolydian` : minor ? `${MINOR[sharps]} minor` : `${keyOf(sharps).name} major`;
const LOWEST = 36;   // open C string

/** How the key signature alters a letter. sharps < 0 means flats. */
export const keyAlter = (letter, sharps) =>
  sharps > 0 && SHARP_ORDER.indexOf(letter) < sharps ? 1
  : sharps < 0 && FLAT_ORDER.indexOf(letter) < -sharps ? -1 : 0;

const STRINGS = [['A', 57], ['D', 50], ['G', 43], ['C', 36]];
const FINGERS = ['0', '1', '1', '2', '3', '4', '4'];
const FOURTH = ['1', '2', '3', '4'];   // fourth position, a fifth above the open string
export function fingering(midi) {
  for (const [string, open] of STRINGS) {
    const up = midi - open;
    if (up < 0) continue;
    if (up < FINGERS.length) return { string, finger: FINGERS[up], position: '' };
    // Higher than this, fingerings vary too much to suggest one.
    return { string, finger: FOURTH[up - 7] ?? '', position: FOURTH[up - 7] ? 'IV' : '' };
  }
  return null;
}

const bach = (a, b, c, d) => {
  const half = `${a}:.25 ${b}:.25 ${c}:.25 ${d}:.25 ${c}:.25 ${b}:.25 ${c}:.25 ${b}:.25`;
  return `${half} ${half}`;
};

const RAW = [
  {
    id: 'open', style: 'block',
    chords: `F | Dm | G | C | F:1 Dm:1 G:2 | C G | F Dm | G C`,
    title: 'Open strings', by: 'Warm-up', level: 1, bpm: 72, beatsPerBar: 4, sharps: 0,
    text: `A3:2 A3:2 | D3:2 D3:2 | G2:2 G2:2 | C2:2 C2:2 | A3 D3 G2:2 | C2 G2 D3:2 | A3 A3 D3 D3 | G2 G2 C2:2`,
  },
  {
    id: 'dscale', style: 'block',
    chords: `D A7 D G | D G A7 D | D A7 G D | G D A7 D | D A7 D G | D G A7 D | D | D`,
    title: 'D major scale', by: 'Warm-up', level: 1, bpm: 72, beatsPerBar: 4, sharps: 2,
    text: `D3 E3 F#3 G3 | A3 B3 C#4 D4 | D4 C#4 B3 A3 | G3 F#3 E3 D3 |
           D3:.5 D3:.5 E3 F#3:.5 F#3:.5 G3 | A3:.5 A3:.5 B3 C#4:.5 C#4:.5 D4 | D4 A3 F#3 A3 | D3:4`,
  },
  {
    id: 'twinkle', style: 'broken',
    chords: `D | G D | G D | A7 D | D A7 | D A7 | D A7 | D A7 | D | G D | G D | A7 D`,
    title: 'Twinkle, Twinkle', by: 'Traditional', level: 1, bpm: 84, beatsPerBar: 4, sharps: 2,
    text: `D3 D3 A3 A3 | B3 B3 A3:2 | G3 G3 F#3 F#3 | E3 E3 D3:2 |
           A3 A3 G3 G3 | F#3 F#3 E3:2 | A3 A3 G3 G3 | F#3 F#3 E3:2 |
           D3 D3 A3 A3 | B3 B3 A3:2 | G3 G3 F#3 F#3 | E3 E3 D3:2`,
  },
  {
    id: 'frere', style: 'pulse',
    chords: `G:1 D7:1 G:2 | G:1 D7:1 G:2 | G:1 D7:1 G:2 | G:1 D7:1 G:2 | G:1 D7:1 G:2 | G:1 D7:1 G:2 | G:1 D7:1 G:2 | G:1 D7:1 G:2`,
    title: 'Frère Jacques', by: 'Traditional', level: 2, bpm: 88, beatsPerBar: 4, sharps: 1,
    text: `G2 A2 B2 G2 | G2 A2 B2 G2 | B2 C3 D3:2 | B2 C3 D3:2 |
           D3:.5 E3:.5 D3:.5 C3:.5 B2 G2 | D3:.5 E3:.5 D3:.5 C3:.5 B2 G2 | G2 D2 G2:2 | G2 D2 G2:2`,
  },
  {
    id: 'ode', style: 'pulse',
    chords: `D A7 | D A7 D A7 | D:2 A7:1 D:1 | D A7 | D A7 | D A7 D A7 | D:2 A7:1 D:1 | A7 D | A7 D | A7 D | A7:2 D:1 A7:1 | Bm:1 E7:1 A:2 | D A7 | D A7 D A7 | D:2 A7:1 D:1 | A7 D`,
    title: 'Ode to Joy', by: 'Beethoven', level: 2, bpm: 92, beatsPerBar: 4, sharps: 2,
    text: `F#3 F#3 G3 A3 | A3 G3 F#3 E3 | D3 D3 E3 F#3 | F#3:1.5 E3:.5 E3:2 |
           F#3 F#3 G3 A3 | A3 G3 F#3 E3 | D3 D3 E3 F#3 | E3:1.5 D3:.5 D3:2 |
           E3 E3 F#3 D3 | E3 F#3:.5 G3:.5 F#3 D3 | E3 F#3:.5 G3:.5 F#3 E3 | D3 E3 A2:2 |
           F#3 F#3 G3 A3 | A3 G3 F#3 E3 | D3 D3 E3 F#3 | E3:1.5 D3:.5 D3:2`,
  },
  {
    id: 'jingle', style: 'pulse',
    chords: `D | D | D | D | G | G:1 D:3 | D:1 E7:3 | A7 | D | D | D | D | G | G:1 D:3 | A7 | D`,
    title: 'Jingle Bells', by: 'Pierpont', level: 2, bpm: 104, beatsPerBar: 4, sharps: 2,
    text: `F#3 F#3 F#3:2 | F#3 F#3 F#3:2 | F#3 A3 D3:1.5 E3:.5 | F#3:4 |
           G3 G3 G3:1.5 G3:.5 | G3 F#3 F#3 F#3:.5 F#3:.5 | F#3 E3 E3 F#3 | E3:2 A3:2 |
           F#3 F#3 F#3:2 | F#3 F#3 F#3:2 | F#3 A3 D3:1.5 E3:.5 | F#3:4 |
           G3 G3 G3:1.5 G3:.5 | G3 F#3 F#3 F#3:.5 F#3:.5 | A3 A3 G3 E3 | D3:4`,
  },
  {
    id: 'minuet', style: 'waltz',
    chords: `G | G | C | G | Am | G | D7 | D | G | G | C | G | Am | G | D7 | G`,
    title: 'Minuet in G', by: 'Petzold (attr. Bach)', level: 3, bpm: 92, beatsPerBar: 3, sharps: 1,
    text: `D3 G2:.5 A2:.5 B2:.5 C3:.5 | D3 G2 G2 | E3 C3:.5 D3:.5 E3:.5 F#3:.5 | G3 G2 G2 |
           C3 D3:.5 C3:.5 B2:.5 A2:.5 | B2 C3:.5 B2:.5 A2:.5 G2:.5 | F#2 G2:.5 A2:.5 B2:.5 G2:.5 | A2:3 |
           D3 G2:.5 A2:.5 B2:.5 C3:.5 | D3 G2 G2 | E3 C3:.5 D3:.5 E3:.5 F#3:.5 | G3 G2 G2 |
           C3 D3:.5 C3:.5 B2:.5 A2:.5 | B2 C3:.5 B2:.5 A2:.5 G2:.5 | A2 B2:.5 A2:.5 G2:.5 F#2:.5 | G2:3`,
  },
  {
    id: 'cancan', style: 'pulse',
    chords: `D | A7 | D | D | A7 | A7 | D | A7 | D | A7 | D | D | A7 | A7 | D:1 A7:1 | D`,
    title: 'Can-Can', by: 'Offenbach', level: 3, bpm: 96, beatsPerBar: 2, sharps: 2,
    text: `D3:2 | E3:.5 G3:.5 F#3:.5 E3:.5 | A3 A3 | A3:.5 B3:.5 F#3:.5 G3:.5 | E3 E3 |
           E3:.5 G3:.5 F#3:.5 E3:.5 | D3:.5 D4:.5 C#4:.5 B3:.5 | A3:.5 G3:.5 F#3:.5 E3:.5 |
           D3:2 | E3:.5 G3:.5 F#3:.5 E3:.5 | A3 A3 | A3:.5 B3:.5 F#3:.5 G3:.5 | E3 E3 |
           E3:.5 G3:.5 F#3:.5 E3:.5 | D3:.5 A3:.5 E3:.5 F#3:.5 | D3:2`,
  },
  {
    // BWV Anh. 116, after the public-domain Mutopia edition, two octaves down, no repeats.
    id: 'minuet2', style: 'waltz',
    chords: `G | G | G | G | C | G/B | D7 | D | G | G | G | G | C | G/B | Am:1 D7:2 | G |
             Em | Em | Em | B7 | Em | B7 | B7 | Em | G/B | C | Am | D | D7/F# | G | D7/F# | D |
             G | G | G | G | C | G/B | Am:1 D7:2 | G`,
    title: 'Minuet 2 in G', by: 'attr. J. S. Bach', level: 3, bpm: 92, beatsPerBar: 3, sharps: 1,
    text: `G2:.5 B2:.5 D3:.5 G3:.5 A2:.5 F#3:.5 | G3 G2 G2 | G2:.5 B2:.5 D3:.5 G3:.5 A2:.5 F#3:.5 | G3 G2 G2 |
           E3 E3 E3:.5 G3:.5 | D3 D3 D3:.5 G3:.5 | C3 D3:.5 C3:.5 B2:.5 C3:.5 | A2:3 |
           G2:.5 B2:.5 D3:.5 G3:.5 A2:.5 F#3:.5 | G3 G2 G2 | G2:.5 B2:.5 D3:.5 G3:.5 A2:.5 F#3:.5 | G3 G2 G2 |
           E3 D3:.5 C3:.5 B2:.5 A2:.5 | D3 C3:.5 B2:.5 A2:.5 G2:.5 | A2:1/3 B2:1/3 C3:1/3 D2 F#2 | G2:3 |
           G2:.5 A2:.5 B2:.5 A2:.5 G2:.5 F#2:.5 | G2 E2 E2 | G3:.5 F#3:.5 E3:.5 G3:.5 F#3:.5 E3:.5 | F#3 B2 B2 |
           G3:.5 F#3:.5 E3:.5 G3:.5 F#3:.5 E3:.5 | F#3 B2 E3 | F#3:1/3 G3:1/3 A3:1/3 B2 D#3 | E3 D#3:.5 E3:.5 F#3 |
           G3 G3:.5 F#3:.5 E3:.5 D3:.5 | E3 E3:.5 D3:.5 C3:.5 B2:.5 | C3 C3:.5 B2:.5 A2:.5 G2:.5 | F#2 E2:.5 F#2:.5 D2 |
           A2 D2 D2 | B2 D2 D2 | C3 D3:.5 C3:.5 B2:.5 C3:.5 | A2:3 |
           G2:.5 B2:.5 D3:.5 G3:.5 A2:.5 F#3:.5 | G3 G2 G2 | G2:.5 B2:.5 D3:.5 G3:.5 A2:.5 F#3:.5 | G3 G2 G2 |
           E3 D3:.5 C3:.5 B2:.5 A2:.5 | D3 C3:.5 B2:.5 A2:.5 G2:.5 | A2:.5 B2:.5 D2 F#2 | G2:3`,
  },
  {
    id: 'prelude', style: 'block',
    chords: `G G | C/G C/G | D7/G D7/G | G G | G`,
    title: 'Cello Suite No. 1, opening', by: 'J. S. Bach', level: 4, bpm: 50, beatsPerBar: 4, sharps: 1,
    text: `${bach('G2', 'D3', 'B3', 'A3')} | ${bach('G2', 'E3', 'C4', 'B3')} |
           ${bach('G2', 'F#3', 'C4', 'B3')} | ${bach('G2', 'G3', 'B3', 'A3')} | G2:4`,
  },
];

// How far to move a song: staff steps and semitones, by the shorter route,
// but never below the open C string.
function movement(raw, sharps, octaveUp) {
  const from = keyOf(raw.sharps), to = keyOf(sharps);
  let steps = to.letter - from.letter, semis = to.semis - from.semis;
  if (semis > 6) { semis -= 12; steps -= 7; }
  if (semis < -6) { semis += 12; steps += 7; }
  const written = [...raw.text.matchAll(/([A-G])([#b]?)(\d)/g)].map(m =>
    12 * (Number(m[3]) + 1) + SEMIS[LETTERS.indexOf(m[1])] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0)), lowest = Math.min(...written);
  if (raw.range) {   // an instrument with a set range: use the octave that fits, nearest to how it's written (moved by raw.shift)
    const [low, high] = raw.range, highest = Math.max(...written);
    const up = [0, 1, -1, 2, -2, 3].sort((a, b) => Math.abs(semis + 12 * a - (raw.shift ?? 0)) - Math.abs(semis + 12 * b - (raw.shift ?? 0))).find(o => lowest + semis + 12 * o >= low && highest + semis + 12 * o <= high) ?? 0;
    return { steps: steps + 7 * up, semis: semis + 12 * up };
  }
  if (lowest + semis < LOWEST) { semis += 12; steps += 7; }
  if (octaveUp) { semis += 12; steps += 7; }
  return { steps, semis };
}

/** The same song in another major key and/or an octave up. sharps null keeps its key. */
export const arrange = (song, sharps, octaveUp) => compile(song.raw, sharps ?? song.raw.sharps, octaveUp);

export function compile(raw, sharps = raw.sharps, octaveUp = false) {
  const move = movement(raw, sharps, octaveUp);
  const notes = [], rests = [], bars = [0];
  let beat = 0;
  for (const bar of raw.text.split('|')) {
    const altered = {};   // accidentals already written in this bar
    for (const token of bar.trim().split(/\s+/)) {
      const m = /^(?:R|~|([A-G])([#b]?)(\d))(?::([\d.]+)(?:\/(\d))?)?$/.exec(token);
      if (!m) throw new Error(`Bad note "${token}" in ${raw.title}`);
      const beats = m[4] ? Number(m[4]) / Number(m[5] || 1) : 1;
      if (token[0] === '~') {   // tied: the last note is held on, and drawn as joined heads
        const n = notes[notes.length - 1];
        n.heads ??= [{ ...n, of: n }];
        n.heads.push({ beat, beats, step: n.step, midi: n.midi, name: n.name, accidental: null, of: n });
        n.beats += beats;
      } else if (!m[1]) rests.push({ beat, beats });
      else {
        const written = LETTERS.indexOf(m[1]);
        const midi = 12 * (Number(m[3]) + 1) + SEMIS[written] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + move.semis;
        let step = Number(m[3]) * 7 + written + move.steps;
        const natural = () => 12 * (Math.floor(step / 7) + 1) + SEMIS[step % 7];
        while (midi - natural() > 1) step++;   // a plain note reads better than a double sharp
        while (midi - natural() < -1) step--;
        const li = step % 7, octave = Math.floor(step / 7), letter = LETTERS[li], alter = midi - natural();
        const shown = altered[step] ?? keyAlter(letter, sharps);
        if (shown !== alter) altered[step] = alter;
        notes.push({
          midi, step, beat, beats, name: letter + (alter > 0 ? '♯' : alter < 0 ? '♭' : '') + octave, fingering: fingering(midi),
          accidental: shown === alter ? null : alter === 1 ? '♯' : alter === -1 ? '♭' : '♮',
        });
      }
      beat = Math.round((beat + beats) * 12) / 12;   // keeps thirds of a beat exact
    }
    bars.push(beat);
  }

  // Beam short notes that share a beat.
  const beams = [];
  let group = [];
  const flush = () => { if (group.length > 1) { beams.push(group); group.forEach(n => (n.beamed = true)); } group = []; };
  for (const n of notes.flatMap(n => n.heads ?? [n])) {
    const last = group[group.length - 1];
    if (n.beats > 0.8 || Math.abs(n.beats - 2 / 3) < 0.01) { flush(); continue; }   // 2/3 is a triplet quarter
    if (last && (Math.floor(last.beat) !== Math.floor(n.beat) || Math.abs(last.beat + last.beats - n.beat) > 1e-6)) flush();
    group.push(n);
  }
  flush();
  return { ...raw, raw, sharps, semis: move.semis, notes, rests, bars, beams, totalBeats: beat };
}

export const SONGS = RAW.map(raw => compile(raw));

/** A fresh eight-bar tune in D major, moving mostly by step. */
export function sightReading(rand = Math.random) {
  const scale = ['G2', 'A2', 'B2', 'C#3', 'D3', 'E3', 'F#3', 'G3', 'A3', 'B3', 'C#4', 'D4'];
  const rhythms = [[1, 1, 1, 1], [2, 1, 1], [1, 1, 2], [2, 2], [1, .5, .5, 1, 1], [1.5, .5, 2], [1, 1, .5, .5, 1]];
  const pick = a => a[Math.floor(rand() * a.length)];
  const moves = [-3, -2, -1, -1, -1, 0, 1, 1, 1, 2, 3];
  let at = 4;
  const bars = [];
  for (let b = 0; b < 7; b++) {
    bars.push(pick(rhythms).map((len, i) => {
      if (b || i) {
        const next = at + pick(moves);
        at = next < 0 || next >= scale.length ? at + (next < 0 ? 1 : -1) : next;
      }
      return `${scale[at]}:${len}`;
    }).join(' '));
  }
  bars.push('D3:4');
  const tune = {
    id: 'sight', style: 'pulse', title: 'Sight-reading', by: 'A new tune every time', level: 3, bpm: 72,
    beatsPerBar: 4, sharps: 2, text: bars.join(' | '),
  };
  const { notes, totalBeats } = compile(tune);
  return compile({ ...tune, chords: harmonise(notes, totalBeats) });
}

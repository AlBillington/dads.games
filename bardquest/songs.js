import { harmonise } from './piano.js';

// Songs as text: `F#3:1.5` is a pitch and a length in beats (1 if left out, 1/3 for a triplet),
// `R` is a rest, `|` ends a bar. As written, everything sits in first position;
// arrange() moves a song to another key or up an octave.
// `dotted` marks 6/8: three quarter beats a bar, counted as two dotted ones.
// `C#4@2` is played in second position; the mark is dropped when the song changes key.
// `phrases` is where each phrase begins: see phrases.js.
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
const HIGHEST = 83;   // as far up the A string as songs go

/** How the key signature alters a letter. sharps < 0 means flats. */
export const keyAlter = (letter, sharps) =>
  sharps > 0 && SHARP_ORDER.indexOf(letter) < sharps ? 1
  : sharps < 0 && FLAT_ORDER.indexOf(letter) < -sharps ? -1 : 0;

const STRINGS = [['A', 57], ['D', 50], ['G', 43], ['C', 36]];
const FINGERS = ['0', '1', '1', '2', '3', '4', '4'];
const FOURTH = ['1', '2', '3', '4'];   // fourth position, a fifth above the open string
const SECOND = ['1', '1', '2', '3', '4'];   // second position: first finger a major third above the open string, or reaching back a semitone
export function fingering(midi, position = null) {
  if (position === 2) {
    const [string, open] = STRINGS.find(([, o]) => midi - o >= 3 && midi - o <= 7) ?? [];
    if (string) return { string, finger: SECOND[midi - open - 3], position: 'II' };
  }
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
    phrases: '1 5',
    text: `A3:2 A3:2 | D3:2 D3:2 | G2:2 G2:2 | C2:2 C2:2 | A3 D3 G2:2 | C2 G2 D3:2 | A3 A3 D3 D3 | G2 G2 C2:2`,
  },
  {
    id: 'dscale', style: 'block',
    chords: `D A7 D G | D G A7 D | D A7 G D | G D A7 D | D A7 D G | D G A7 D | D | D`,
    title: 'D major scale', by: 'Warm-up', level: 2, bpm: 72, beatsPerBar: 4, sharps: 2,
    phrases: '1 3 5 7',
    text: `D3 E3 F#3 G3 | A3 B3 C#4 D4 | D4 C#4 B3 A3 | G3 F#3 E3 D3 |
           D3:.5 D3:.5 E3 F#3:.5 F#3:.5 G3 | A3:.5 A3:.5 B3 C#4:.5 C#4:.5 D4 | D4 A3 F#3 A3 | D3:4`,
  },
  {
    id: 'twinkle', style: 'broken',
    chords: `D | G D | G D | A7 D | D A7 | D A7 | D A7 | D A7 | D | G D | G D | A7 D`,
    title: 'Twinkle, Twinkle', by: 'Traditional', level: 2, bpm: 84, beatsPerBar: 4, sharps: 2,
    phrases: '1 5 9',
    text: `D3 D3 A3 A3 | B3 B3 A3:2 | G3 G3 F#3 F#3 | E3 E3 D3:2 |
           A3 A3 G3 G3 | F#3 F#3 E3:2 | A3 A3 G3 G3 | F#3 F#3 E3:2 |
           D3 D3 A3 A3 | B3 B3 A3:2 | G3 G3 F#3 F#3 | E3 E3 D3:2`,
  },
  {
    id: 'frere', style: 'pulse',
    chords: `G:1 D7:1 G:2 | G:1 D7:1 G:2 | G:1 D7:1 G:2 | G:1 D7:1 G:2 | G:1 D7:1 G:2 | G:1 D7:1 G:2 | G:1 D7:1 G:2 | G:1 D7:1 G:2`,
    title: 'Frère Jacques', by: 'Traditional', level: 3, bpm: 88, beatsPerBar: 4, sharps: 1,
    phrases: '1 3 5 7',
    text: `G2 A2 B2 G2 | G2 A2 B2 G2 | B2 C3 D3:2 | B2 C3 D3:2 |
           D3:.5 E3:.5 D3:.5 C3:.5 B2 G2 | D3:.5 E3:.5 D3:.5 C3:.5 B2 G2 | G2 D2 G2:2 | G2 D2 G2:2`,
  },
  {
    id: 'ode', style: 'pulse',
    chords: `D A7 | D A7 D A7 | D:2 A7:1 D:1 | D A7 | D A7 | D A7 D A7 | D:2 A7:1 D:1 | A7 D | A7 D | A7 D | A7:2 D:1 A7:1 | Bm:1 E7:1 A:2 | D A7 | D A7 D A7 | D:2 A7:1 D:1 | A7 D`,
    title: 'Ode to Joy', by: 'Beethoven', level: 3, bpm: 92, beatsPerBar: 4, sharps: 2,
    phrases: '1 5 9 13',
    text: `F#3 F#3 G3 A3 | A3 G3 F#3 E3 | D3 D3 E3 F#3 | F#3:1.5 E3:.5 E3:2 |
           F#3 F#3 G3 A3 | A3 G3 F#3 E3 | D3 D3 E3 F#3 | E3:1.5 D3:.5 D3:2 |
           E3 E3 F#3 D3 | E3 F#3:.5 G3:.5 F#3 D3 | E3 F#3:.5 G3:.5 F#3 E3 | D3 E3 A2:2 |
           F#3 F#3 G3 A3 | A3 G3 F#3 E3 | D3 D3 E3 F#3 | E3:1.5 D3:.5 D3:2`,
  },
  {
    id: 'jingle', style: 'pulse',
    chords: `D | D | D | D | G | G:1 D:3 | D:1 E7:3 | A7 | D | D | D | D | G | G:1 D:3 | A7 | D`,
    title: 'Jingle Bells', by: 'Pierpont', level: 3, bpm: 104, beatsPerBar: 4, sharps: 2,
    phrases: '1 5 9 13',
    text: `F#3 F#3 F#3:2 | F#3 F#3 F#3:2 | F#3 A3 D3:1.5 E3:.5 | F#3:4 |
           G3 G3 G3:1.5 G3:.5 | G3 F#3 F#3 F#3:.5 F#3:.5 | F#3 E3 E3 F#3 | E3:2 A3:2 |
           F#3 F#3 F#3:2 | F#3 F#3 F#3:2 | F#3 A3 D3:1.5 E3:.5 | F#3:4 |
           G3 G3 G3:1.5 G3:.5 | G3 F#3 F#3 F#3:.5 F#3:.5 | A3 A3 G3 E3 | D3:4`,
  },
  {
    // BWV Anh. 114, no repeats.
    id: 'minuet', suzuki: 4, style: 'waltz',
    chords: `G | G | C | G | Am | G | D7 | D | G | G | C | G | Am | G | D7 | G | G | D | Em | A7 | A7 | A7 | D:2 A7:1 | D |
             G | C | G | D7 | D7 | D7 | G:2 D7:1 | G`,
    title: 'Minuet 3 in G', by: 'Petzold (attr. Bach)', level: 5, bpm: 92, beatsPerBar: 3, sharps: 1,
    phrases: '1 5 9 13 17 21 25 29',
    text: `D3 G2:.5 A2:.5 B2:.5 C3:.5 | D3 G2 G2 | E3 C3:.5 D3:.5 E3:.5 F#3:.5 | G3 G2 G2 | C3 D3:.5 C3:.5 B2:.5 A2:.5 |
           B2 C3:.5 B2:.5 A2:.5 G2:.5 | F#2 G2:.5 A2:.5 B2:.5 G2:.5 | A2:3 | D3 G2:.5 A2:.5 B2:.5 C3:.5 | D3 G2 G2 |
           E3 C3:.5 D3:.5 E3:.5 F#3:.5 | G3 G2 G2 | C3 D3:.5 C3:.5 B2:.5 A2:.5 | B2 C3:.5 B2:.5 A2:.5 G2:.5 |
           A2 B2:.5 A2:.5 G2:.5 F#2:.5 | G2:3 | B3 G3:.5 A3:.5 B3:.5 G3:.5 | A3 D3:.5 E3:.5 F#3:.5 D3:.5 |
           G3 E3:.5 F#3:.5 G3:.5 D3:.5 | C#3 B2:.5 C#3:.5 A2 | A2:.5 B2:.5 C#3:.5 D3:.5 E3:.5 F#3:.5 | G3 F#3 E3 |
           F#3 A2 C#3 | D3:3 | D3 G2:.5 F#2:.5 G2 | E3 G2:.5 F#2:.5 G2 | D3 C3 B2 | A2:.5 G2:.5 F#2:.5 G2:.5 A2 |
           D2:.5 E2:.5 F#2:.5 G2:.5 A2:.5 B2:.5 | C3 B2 A2 | B2:.5 D3:.5 G2 F#2 | G2:3`,
    // Petzold's left hand, from the public-domain Mutopia edition.
    piano: [
      `G1+G2+B2+D3:2 A2 | B1+B2:3 | C2+C3:3 | B1+B2:3 | A1+A2:3 | G1+G2:3 | D2+D3 B1+B2 G1+G2 |
       D2+D3 D2+D3:.5 C2+C3:.5 B1+B2:.5 A1+A2:.5 | B1+B2:2 A2 | G2 B1+B2 G1+G2 | C2+C3:3 |
       B2 C2+C3:.5 B1+B2:.5 A1+A2:.5 G1+G2:.5 | A2:2 F#2 | G2:2 B1+B2 | C2+C3 D2+D3 D2+D3 | G1+G2:2 G1+G2 | G2:3 | F#2:3 |
       E2 G2 E2 | A2:2 A1+A2 | A1+A2:3 | B2 D3 C#3 | D3 F#2 A2 | D2+D3 D2+D3 C3 | B1+B2:2 B1+B2 | C2+C3:2 C2+C3 |
       B2 A2 G2 | D2+D3:2 R | D2+D3:3 | E2 G2 F#2 | G2 B1+B2 D2+D3 | G1+G2 D2+D3 G1+G2`,
      `R:3 | R:3 | R:3 | R:3 | R:3 | R:3 | R:3 | R:3 | R:3 | R:3 | R:3 | R:3 | R:3 | R:3 | R:3 | R:3 | R:3 | R:3 | R:3 |
       R:3 | R:3 | R:3 | R:3 | R:3 | R D3:2 | R E3:2 | R:3 | R:3 | R:2 F#2 | R:3 | R:3 | R:3`,
    ],
  },
  {
    id: 'cancan', style: 'pulse',
    chords: `D | A7 | D | D | A7 | A7 | D | A7 | D | A7 | D | D | A7 | A7 | D:1 A7:1 | D`,
    title: 'Can-Can', by: 'Offenbach', level: 5, bpm: 96, beatsPerBar: 2, sharps: 2,
    phrases: '1 5 9 13',
    text: `D3:2 | E3:.5 G3:.5 F#3:.5 E3:.5 | A3 A3 | A3:.5 B3:.5 F#3:.5 G3:.5 | E3 E3 |
           E3:.5 G3:.5 F#3:.5 E3:.5 | D3:.5 D4:.5 C#4:.5 B3:.5 | A3:.5 G3:.5 F#3:.5 E3:.5 |
           D3:2 | E3:.5 G3:.5 F#3:.5 E3:.5 | A3 A3 | A3:.5 B3:.5 F#3:.5 G3:.5 | E3 E3 |
           E3:.5 G3:.5 F#3:.5 E3:.5 | D3:.5 A3:.5 E3:.5 F#3:.5 | D3:2`,
  },
  {
    // BWV Anh. 116, after the public-domain Mutopia edition, moved to C, no repeats.
    id: 'minuet2', style: 'waltz',
    chords: `C | C | C | C | F | C/E | G7 | G | C | C | C | C | F | C/E | Dm:1 G7:2 | C |
             Am | Am | Am | E7 | Am | E7 | E7 | Am | C/E | F | Dm | G | G7/B | C | G7/B | G |
             C | C | C | C | F | C/E | Dm:1 G7:2 | C`,
    title: 'Minuet 2 in C', by: 'attr. J. S. Bach', level: 5, bpm: 92, beatsPerBar: 3, sharps: 0,
    phrases: '1 5 9 13 17 21 25 29 33 37',
    text: `C3:.5 E3:.5 G3:.5 C4:.5 D3:.5 B3:.5 | C4 C3 C3 | C3:.5 E3:.5 G3:.5 C4:.5 D3:.5 B3:.5 | C4 C3 C3 |
           A3 A3 A3:.5 C4:.5 | G3 G3 G3:.5 C4:.5 | F3 G3:.5 F3:.5 E3:.5 F3:.5 | D3:3 |
           C3:.5 E3:.5 G3:.5 C4:.5 D3:.5 B3:.5 | C4 C3 C3 | C3:.5 E3:.5 G3:.5 C4:.5 D3:.5 B3:.5 | C4 C3 C3 |
           A3 G3:.5 F3:.5 E3:.5 D3:.5 | G3 F3:.5 E3:.5 D3:.5 C3:.5 | D3:1/3 E3:1/3 F3:1/3 G2 B2 | C3:3 |
           C3:.5 D3:.5 E3:.5 D3:.5 C3:.5 B2:.5 | C3 A2 A2 | C4:.5 B3:.5 A3:.5 C4:.5 B3:.5 A3:.5 | B3 E3 E3 |
           C4:.5 B3:.5 A3:.5 C4:.5 B3:.5 A3:.5 | B3 E3 A3 | B3:1/3 C4:1/3 D4:1/3 E3 G#3 | A3 G#3:.5 A3:.5 B3 |
           C4 C4:.5 B3:.5 A3:.5 G3:.5 | A3 A3:.5 G3:.5 F3:.5 E3:.5 | F3 F3:.5 E3:.5 D3:.5 C3:.5 | B2 A2:.5 B2:.5 G2 |
           D3 G2 G2 | E3 G2 G2 | F3 G3:.5 F3:.5 E3:.5 F3:.5 | D3:3 |
           C3:.5 E3:.5 G3:.5 C4:.5 D3:.5 B3:.5 | C4 C3 C3 | C3:.5 E3:.5 G3:.5 C4:.5 D3:.5 B3:.5 | C4 C3 C3 |
           A3 G3:.5 F3:.5 E3:.5 D3:.5 | G3 F3:.5 E3:.5 D3:.5 C3:.5 | D3:.5 E3:.5 G2 B2 | C3:3`,
    // Bach's left hand, from the same edition.
    piano: [
      `C2+C3:2 G2 | C2+C3:.5 E2:.5 G2:.5 C2+C3:.5 G2:.5 E2:.5 | C2+C3:2 G2 | C2+C3:.5 E2:.5 G2:.5 C2+C3:.5 G2:.5 E2:.5 |
       F2 C3 F2 | E2 C3 E2 | D2+D3 B2 C3 | G2:.5 A2:.5 B2:.5 G2:.5 A2:.5 B2:.5 | C2+C3:2 G2 |
       C2+C3:.5 E2:.5 G2:.5 C2+C3:.5 G2:.5 E2:.5 | C2+C3:2 G2 | C2+C3:.5 E2:.5 G2:.5 C2+C3:.5 G2:.5 E2:.5 | F2 A2 C3 |
       E2 G2 C2+C3 | F2 F2 G2 | C2+C3 G2 C2+C3 | A2 G#2 E2 | A2 E2 A1+A2 | A2 C3 E3 |
       E2:.5 G#2:.5 B2:.5 E2+E3:.5 B2:.5 G#2:.5 | A2 C3 E3 | E2 D3 C3 | D3 E2+E3 E2 | A2:3 | E2 G2 C3 | F2 G2 A2 |
       D2+D3 E2 F2 | G2 D2+D3 G1+G2 | B2:.5 G2:.5 B1+B2:.5 G1+G2:.5 B1+B2:.5 G1+G2:.5 |
       C3:.5 G2:.5 C2+C3:.5 G1+G2:.5 C2+C3:.5 G1+G2:.5 | B2 G2 C3 | G2:.5 A2:.5 B2:.5 G2:.5 A2:.5 B2:.5 | C2+C3:2 G2 |
       C2+C3:.5 E2:.5 G2:.5 C2+C3:.5 G2:.5 E2:.5 | C2+C3:2 G2 | C2+C3:.5 E2:.5 G2:.5 C2+C3:.5 G2:.5 E2:.5 | F2 A2 C3 |
       E2 G2 C2+C3 | F2:2 G2 | C2+C3 G2 C2+C3`,
    ],
  },
  {
    id: 'prelude', style: 'block',
    chords: `G G | C/G C/G | D7/G D7/G | G G | G`,
    title: 'Cello Suite No. 1, opening', by: 'J. S. Bach', level: 8, bpm: 50, beatsPerBar: 4, sharps: 1,
    phrases: '1 2 3 4',
    text: `${bach('G2', 'D3', 'B3', 'A3')} | ${bach('G2', 'E3', 'C4', 'B3')} |
           ${bach('G2', 'F#3', 'C4', 'B3')} | ${bach('G2', 'G3', 'B3', 'A3')} | G2:4`,
  },
  {
    // The cello part of Mary's song for voice and cello, with a violin taking the voice. The sung one is in vocals.js.
    id: 'nomine', real: true, title: 'Nomine Dicto (cello part)', by: 'Mary Billington', level: 2, bpm: 160, beatsPerBar: 3, sharps: 1, minor: true,
    phrases: '1 5 9 13',
    text: `E3:3 | ~:3 | D3:3 | E3:3 | ~:3 | A2:3 | B2:3 | E2:3 | G2:3 | D3:3 | ~:3 | C3:3 | ~:3 | A2:3 | G2:3 | E2:3`,
    score: [{ on: 'violin', gain: 1, keys: true, line: `f B4 A4 G4 | F#4 E4:2 | F#4:1.5 E4:.5 F#4 | G4:3 | E4 F#4 G4 | A4:3 | F#4 F#4:.5 E4:.5 B3 | E4 E4:2 |
           E4:2 D5 | B4 A4:2 | A4:1.5 G4:.5 F#4 | G4 A4:2 | E4:2 E4 | G4 F#4 E4 | D4:1.5 B3:.5 D4 | E4:3` }],
  },
  {
    // The id is from when this was an added song, so its high scores carry on.
    id: 'my-once-upon-a-december', style: 'waltz',
    title: 'Once Upon a December', by: 'Flaherty and Ahrens', level: 5, bpm: 124, beatsPerBar: 3, sharps: 2, minor: true,
    chords: `Bm | F#7/C# | B7/D# | Em | Em/G | Bm/F# | Em/G | Bm/F# |
           Bm | F#7/C# | B7/D# | E | Em/G | Bm/F# | F#7/A# | Bm |
           D/E:2 Em:1 | D/B:2 Em/B:1 | G/B | Bm/F# | Em/C# | F#7 | G/B | B7/D# |
           D/E:2 Em:1 | D/B:2 Em/B:1 | G/B | Bm/D | C#7/G# | C#7/G# | F#7 | F#7 |
           Bm | F#7/C# | B7/D# | Em | Em/G | Bm/F# | Em/G | F#7 |
           Bm | F#7/C# | B7/D# | E | Em/G | Bm/F# | C#7/E# | F#7 |
           Bm | F#7/C# | B7/D# | E | Em/G | Bm/F# | F#7/A# | Bm |
           D/E:2 Em:1 | D/B:2 Em/B:1 | G/B | Bm/F# | Em/C# | F#7 | G/B | B7/D# |
           D/E:2 Em:1 | D/B:2 Em/B:1 | G/B | Bm/D | C#7/G# | C#7/G# | F#7 | F#7 |
           Bm | F#7/C# | B7/D# | Em | Em/G | Bm/F# | Em/G | F#7 |
           Bm | F#7/C# | B7/D# | E | Em/G | Bm/F# | F#7/A# | B7/A |
           Em | Em/B | G/B | Bm/G# | Bm/G# | Em/G | Bm/F# | F#7 | F#7 | Bm`,
    phrases: '1 9 17 25 33 41 49 57 65 73 81 89',
    text: `F#3:2 G3 | F#3:3 | A3:2 G3 | E3:3 | G3:2 E3 | F#3 D3:1.5 B2:.5 | E3:3 | F#3:3 |
           F#3:2 G3 | F#3:3 | F#3:2 B3 | E3:3 | G3:2 E3 | F#3:1.5 D3:.5 B2 | C#3:2 D3 | B2:3 |
           A3:2 G3 | A3:2 G3 | G3:2 F#3 | F#3:3 | G3:2 F#3 | F#3 A3 G3 | G3:2 F#3 | F#3:3 |
           A3:2 G3 | A3:2 G3 | G3:2 F#3 | F#3:2 D3 | C#3:2 D3 | C#3:2 D3 | F#3:3 | R:3 |
           F#3:2 G3 | F#3:3 | A3:2 G3 | E3:3 | G3:2 E3 | F#3:1.5 D3:.5 B2 | E3:3 | F#3:3 |
           F#3:2 G3 | F#3:3 | F#3:2 B3 | E3:3 | G3:2 E3 | F#3:1.5 D3:.5 B2 | C#3:3 | F#3:3 |
           F#3:2 G3 | F#3:3 | F#3:2 B3 | E3:3 | G3:2 E3 | F#3:1.5 D3:.5 B2 | C#3:2 D3 | B2:3 |
           A3:2 G3 | A3:2 G3 | G3:2 F#3 | F#3:3 | G3:2 F#3 | F#3 A3 G3 | G3:2 F#3 | F#3:3 |
           A3:2 G3 | A3:2 G3 | G3:2 F#3 | F#3:2 D3 | C#3:2 D3 | C#3:2 D3 | F#3:3 | R:3 |
           F#3:2 G3 | F#3:3 | A3:2 G3 | E3:3 | G3:2 E3 | F#3:1.5 D3:.5 B2 | E3:3 | F#3:3 |
           F#3:2 G3 | F#3:3 | F#3:2 B3 | E3:3 | G3:2 E3 | F#3:1.5 D3:.5 B2 | C#3:2 D3 | F#3:3 |
           G3:2 A3 | G3:3 | G3:2 F#3 | B3:3 | R:3 | G3:2 E3 | F#3:1.5 D3:.5 B2 | C#3:3 | A#3:3 | B3:3`,
  },
  // Christmas carols, all long out of copyright. Each has a real piano part, tune included, credited below.
  {
    id: 'godrest', christmas: true, style: 'pulse',
    title: 'God Rest Ye Merry, Gentlemen', by: 'Traditional English', level: 4, bpm: 112, beatsPerBar: 4, sharps: -1, minor: true,
    phrases: '1 5+3 9+3 13+2 17+2',
    text: `R:3 D3 | D3 A3 A3 G3 | F3 E3 D3 C3 | D3 E3 F3 G3 | A3:3 D3 | D3 A3 A3 G3 | F3 E3 D3 C3 | D3 E3 F3 G3 | A3:3 A3 |
           Bb3 G3 A3 Bb3 | C4 D4 A3 G3 | F3 D3 E3 F3 | G3:2 F3 G3 | A3:2 Bb3 A3 | A3 G3 F3 E3 |
           D3:2 F3:.5 E3:.5 D3 | G3:2 F3 G3 | A3 Bb3 C4 D4 | A3 G3 F3 E3 | D3:4`,
    // The four-part setting in "Carols Old and Carols New" (1916), from the public-domain Open Hymnal, moved to D minor.
    piano: [
      `R:3 D4 | D4 A4 A4 G4 | F4 E4 D4 C4 | D4 E4 F4 G4 |
       A4:3 D4 | D4 A4 A4 G4 | F4 E4 D4 C4 | D4 E4 F4 G4 |
       A4:2 R A4 | Bb4 G4 A4 Bb4 | C5 D5 A4 G4 | F4 D4 E4 F4 |
       G4:2 F4 G4 | A4:2 Bb4 A4 | A4 G4 F4 E4 | D4:2 F4:.5 E4:.5 D4 |
       G4:2 F4 G4 | A4 Bb4 C5 D5 | A4 G4 F4 E4 | D4:3 R`,
      `R:3 D4 | D4 F4 E4 Db4 | D4 C4 Bb3 A3 | D4 Db4 D4 D4 |
       Db4:3 D4 | D4 F4 E4 Db4 | D4 C4 Bb3 A3 | D4 Db4 D4 D4 |
       Db4:2 R D4 | D4 C4 C4 F4 | Eb4 D4 C4 Db4 | D4 B3 C4 F4 |
       E4:2 F4 C4 | C4:2 D4 C4 | F4 E4 D4 Db4 | D4:2 A3:.5 A3:.5 B3 |
       C4:2 D4 E4 | F4:2 F4 F4 | F4 E4 D4 Db4 | D4:3 R`,
      `R:3 D3 | F3 D3 E3 A3 | A3 A3 F3 F3 | F3 A3 A3 D3 |
       E3:3 D3 | F3 D3 E3 A3 | A3 A3 F3 F3 | F3 A3 A3 D3 |
       E3:2 R Gb3 | G3 G3 F3 F3 | F3 F3 F3 E3 | F3 F3 G3 C4 |
       C4 Bb3 A3 G3 | F3:2 F3 F3 | C4 Bb3 A3 A3 | F3:2 F3:.5 F3:.5 F3 |
       E3 G3 C4 Bb3 | A3 F3 C4 Bb3 | C4 Bb3 A3 A3 | F3:3 R`,
      `R:3 D3 | D3 D3 Db3 A2 | D3 A2 Bb2 F2 | Bb2 A2 D3 Bb2 |
       A2:3 D3 | D3 D3 Db3 A2 | D3 A2 Bb2 F2 | Bb2 A2 D3 Bb2 |
       A2:2 R D3 | G3 E3 F3 D3 | A2 Bb2 F2 A2 | D3 D3 C3 A2 |
       C3:2 D3 E3 | F3:2 Bb2 F3 | F2 G2 A2 A2 | D3:2 D3:.5 D3:.5 D3 |
       C3 Bb2 A2 G2 | F2 D3 A2 Bb2 | F2 G2 A2 A2 | D3:3 R`,
    ],
  },
  {
    id: 'hark', christmas: true, style: 'pulse',
    title: 'Hark! The Herald Angels Sing', by: 'Mendelssohn', level: 5, bpm: 104, beatsPerBar: 4, sharps: -1,
    phrases: '1 5 9 13 17',
    text: `C3 F3 F3:1.5 E3:.5 | F3 A3 A3 G3 | C4 C4 C4:1.5 Bb3:.5 | A3 G3 A3:2 |
           C3 F3 F3:1.5 E3:.5 | F3 A3 A3 G3 | C4 G3 G3:1.5 E3:.5 | E3 D3 C3:2 |
           C4 C4 C4 F3 | Bb3 A3 A3 G3 | C4 C4 C4 F3 | Bb3 A3 A3 G3 |
           D4 D4 D4 C4 | Bb3 A3 Bb3:2 | G3 A3:.5 Bb3:.5 C4:1.5 F3:.5 | F3 G3 A3:2 |
           D4:1.5 D4:.5 D4 C4 | Bb3 A3 Bb3:2 | G3 A3:.5 Bb3:.5 C4:1.5 F3:.5 | F3 G3 F3:2`,
    // W. H. Cummings's 1857 setting, from the public-domain Open Hymnal.
    piano: [
      `C4 F4 F4:1.5 E4:.5 | F4 A4 A4 G4 | C5 C5 C5:1.5 Bb4:.5 | A4 G4 A4:2 |
       C4 F4 F4:1.5 E4:.5 | F4 A4 A4 G4 | C5 G4 G4:1.5 E4:.5 | E4 D4 C4:2 |
       C5 C5 C5 F4 | Bb4 A4 A4 G4 | C5 C5 C5 F4 | Bb4 A4 A4 G4 |
       D5 D5 D5 C5 | Bb4 A4 Bb4:2 | G4 A4:.5 Bb4:.5 C5:1.5 F4:.5 | F4 G4 A4:2 |
       D5:1.5 D5:.5 D5 C5 | Bb4 A4 Bb4:2 | G4 A4:.5 Bb4:.5 C5:1.5 F4:.5 | F4 G4 F4:2`,
      `C4 C4 C4:1.5 C4:.5 | C4 F4 F4 E4 | F4 E4 D4 G4 | F4 E4 F4:2 |
       C4 C4 C4:1.5 C4:.5 | A3 F4 F4:2 | E4 D4 E4:1.5 C4:.5 | C4 B3 C4:2 |
       C4 C4 C4 F4 | G4 F4 F4 E4 | C4 C4 C4 F4 | G4 F4 F4 E4 |
       Bb4 Bb4 Bb4 A4 | G4 Gb4 G4:2 | E4 E4 F4:1.5 C4:.5 | C4 E4 F4:2 |
       Bb4 Bb4 Bb4 A4 | G4 Gb4 G4:2 | C4 E4 F4:1.5 F4:.5 | C4 C4 C4:2`,
      `A3 A3 A3:1.5 G3:.5 | F3 C4 C4:2 | C4 C4 D4 D4 | C4 C4 C4:2 |
       A3 A3 A3:1.5 G3:.5 | F3 C4 D4:2 | C4 D4 C4:1.5 G3:.5 | A3 F3 E3:2 |
       C4 C4 C4 C4 | C4 C4 C4:2 | C4 C4 C4 C4 | C4 C4 C4:2 |
       D4 D4 D4 D4 | D4 D4 D4:2 | C4 C4 C4:1.5 A3:.5 | A3 C4 C4:2 |
       D4 D4 D4 C4 | Bb3 A3 Bb3:2 | C4 C4 C4:1.5 A3:.5 | A3 Bb3 A3:2`,
      `F3 F3 F3 C3 | A2 F2 C3:2 | A2 A2 Bb2 Bb2 | C3 C3 F3:2 |
       F3 F3 F3 C3 | D3 C3 B2:1.5 G2:.5 | A2 B2 C3 E3 | F3 G2 C3:2 |
       C4 C4 C4 A3 | E3 F3 C3:2 | C4 C4 C4 A3 | E3 F3 C3:2 |
       Bb2 Bb2 Bb2 Bb2 | Bb2 D3 G3:2 | Bb3 Bb3 A3 F3 | C3 C3 F3:2 |
       Bb3 Bb3 Bb3 A3 | G3 Gb3 G3 F3 | E3 Bb3 A3 F3 | C3 C3 F3:2`,
    ],
  },
  {
    id: 'angels', christmas: true, style: 'pulse',
    title: 'Angels We Have Heard on High', by: 'Traditional French', level: 5, bpm: 104, beatsPerBar: 4, sharps: -1,
    phrases: '1 5 9 15',
    text: `A3 A3 A3 C4 | C4:1.5 Bb3:.5 A3:2 | A3 G3 A3 C4 | A3:1.5 G3:.5 F3:2 |
           A3 A3 A3 C4 | C4:1.5 Bb3:.5 A3:2 | A3 G3 A3 C4 | A3:1.5 G3:.5 F3:2 |
           C4:2 D4:.5 C4:.5 Bb3:.5 A3:.5 | Bb3:2 C4:.5 Bb3:.5 A3:.5 G3:.5 | A3:2 Bb3:.5 A3:.5 G3:.5 F3:.5 |
           G3:1.5 C3:.5 C3:2 | F3 G3 A3 Bb3 | A3:2 G3:2 |
           C4:2 D4:.5 C4:.5 Bb3:.5 A3:.5 | Bb3:2 C4:.5 Bb3:.5 A3:.5 G3:.5 | A3:2 Bb3:.5 A3:.5 G3:.5 F3:.5 |
           G3:1.5 C3:.5 C3:2 | F3 G3 A3 Bb3 | A3:2 G3:2 | F3:4`,
    // Edward S. Barnes's setting (before 1916), from the public-domain Open Hymnal.
    piano: [
      `A4 A4 A4 C5 | C5:1.5 Bb4:.5 A4:2 | A4 G4 A4 C5 | A4:1.5 G4:.5 F4:2 |
       A4 A4 A4 C5 | C5:1.5 Bb4:.5 A4:2 | A4 G4 A4 C5 | A4:1.5 G4:.5 F4:2 |
       C5:2 D5:.5 C5:.5 Bb4:.5 A4:.5 | Bb4:2 C5:.5 Bb4:.5 A4:.5 G4:.5 | A4:2 Bb4:.5 A4:.5 G4:.5 F4:.5 | G4:1.5 C4:.5 C4:2 |
       F4 G4 A4 Bb4 | A4:2 G4 R | C5:2 D5:.5 C5:.5 Bb4:.5 A4:.5 | Bb4:2 C5:.5 Bb4:.5 A4:.5 G4:.5 |
       A4:2 Bb4:.5 A4:.5 G4:.5 F4:.5 | G4:1.5 C4:.5 C4:2 | F4 G4 A4 Bb4 | A4:2 G4:2 |
       F4:4`,
      `F4 F4 E4 E4 | G4 E4 F4:2 | F4 E4 F4 F4 | F4 E4 F4:2 |
       F4 F4 E4 E4 | G4 E4 F4:2 | F4 E4 F4 F4 | F4 E4 F4:2 |
       F4 A4:.5 G4:.5 F4:2 | F4 G4:.5 F4:.5 E4:2 | E4 F4:.5 E4:.5 D4:2 | C4:1.5 C4:.5 C4:2 |
       C4 E4 F4 F4 | F4:2 E4 R | F4 A4:.5 G4:.5 F4:2 | F4 G4:.5 F4:.5 E4:2 |
       E4 F4:.5 E4:.5 D4:2 | C4:1.5 C4:.5 C4:2 | C4 E4 F4 F4 | F4:2 E4:2 |
       C4:4`,
      `C4 C4 C4 C4 | D4 C4 C4:2 | C4 C4 C4 C4 | C4:1.5 Bb3:.5 A3:2 |
       C4 C4 C4 C4 | D4 C4 C4:2 | C4 C4 C4 C4 | C4:1.5 Bb3:.5 A3:2 |
       A3:2 D4:2 | D4:2 C4:2 | C4:2 Bb3:2 | G3 F3 E3:2 |
       F3 C4 C4 D4 | C4:2 C4 R | A3:2 D4:2 | D4:2 C4:2 |
       C4:2 Bb3:2 | G3 F3 E3:2 | F3 C4 C4 D4 | C4:3 Bb3 |
       A3:4`,
      `F3 F3 A3 A3 | G3 C3 F3:2 | F3 C3 F3 A3 | C4 C3 F3:2 |
       F3 F3 A3 A3 | D3 E3 F3:2 | F3 C3 F3 A2 | C3 C3 F3:2 |
       F3:2 D3 F3 | G3:2 C3 E3 | F3:2 Bb2 D3 | E3 D3 C3 Bb2 |
       A2 C3 F3 Bb2 | C3:2 C3 R | F3:2 D3 F3 | G3:2 C3 E3 |
       F3:2 Bb2 D3 | E3 D3 C3 Bb2 | A2 C3 F3 Bb2 | C3:4 |
       F3:4`,
    ],
  },
  {
    id: 'deckhalls', christmas: true, style: 'pulse',
    title: 'Deck the Halls', by: 'Traditional Welsh', level: 5, bpm: 112, beatsPerBar: 4, sharps: 2,
    phrases: '1 5 9 13',
    text: `A3:1.5 G3:.5 F#3 E3 | D3 E3 F#3 D3 | E3:.5 F#3:.5 G3:.5 E3:.5 F#3:1.5 E3:.5 | D3 C#3 D3:2 |
           A3:1.5 G3:.5 F#3 E3 | D3 E3 F#3 D3 | E3:.5 F#3:.5 G3:.5 E3:.5 F#3:1.5 E3:.5 | D3 C#3 D3:2 |
           E3:1.5 F#3:.5 G3 E3 | F#3:1.5 G3:.5 A3 E3 | F#3:.5 G3:.5 A3 B3:.5 C#4:.5 D4 | C#4 B3 A3:2 |
           A3:1.5 G3:.5 F#3 E3 | D3 E3 F#3 D3 | B3:.5 B3:.5 B3:.5 B3:.5 A3:1.5 G3:.5 | F#3 E3 D3:2`,
    // Piano setting by Peter Gerloff, released as CC0 on Wikimedia Commons (Deck the Halls.mid).
    piano: [
      `A4:1.5 G4:.5 F#4 E4 | D4 E4 F#4 D4 | E4:.5 F#4:.5 G4:.5 E4:.5 F#4:1.5 E4:.5 | D4 C#4 D4:1.5 R:.5 |
       A4:1.5 G4:.5 F#4 E4 | D4 E4 F#4 D4 | E4:.5 F#4:.5 G4:.5 E4:.5 F#4:1.5 E4:.5 | D4 C#4 D4:1.5 R:.5 |
       E4:1.5 F#4:.5 G4 E4 | F#4:1.5 G4:.5 A4 E4 | F#4:.5 G4:.5 A4 B4:.5 C#5:.5 D5 | C#5 B4 A4:1.5 R:.5 |
       A4:1.5 G4:.5 F#4 E4 | D4 E4 F#4 D4 | B4:.5 B4:.5 B4:.5 B4:.5 A4:1.5 G4:.5 | F#4 E4 D4:2`,
      `F#4:1.5 E4:.5 D4 C#4 | G3 A3 D4 A3 | C#4:.5 D4:.5 E4:.5 C#4:.5 D4:1.5 C#4:.5 | B3 A3 A3:.5 G3:.5 F#3:.5 R:.5 |
       F#4:1.5 E4:.5 D4:.5 A3:.5 B3:.5 C#4:.5 | G3 A3 D4 A3 | C#4:.5 D4:.5 E4:.5 C#4:.5 D4:1.5 A#3:.5 | B3 A3 A3:.5 G3:.5 F#3:.5 R:.5 |
       B3:1.5 C#4:.5 D4 B3 | C#4:1.5 B3:.5 A3 C#4 | D4:.5 E4:.5 F#4 G4:.5 A4:.5 B4 | A4 G#4 A4:.5 G4:.5 F#4:.5 E4:.5 |
       D4:.5 C#4:.5 C4:.5 B3:.5 D4:.5 C#4:.5 C4 | B3:.5 D4:.5 C#4:.5 B3:.5 A#3:.5 F#3:.5 F#3 | D4:.5 D4:.5 D4:.5 D4:.5 C#4:.5 F4:.5 F#4:.5 E4:.5 | D4 C#4 A3:.5 G3:.5 F#3`,
      `D3:.5 A3:.5 C#3:.5 A3:.5 D3:.5 A3:.5 A2:.5 A3:.5 | B2:.5 G3:.5 C#3:.5 A3:.5 D3:.5 A3:.5 F#3:.5 A3:.5 | A2:.5 A3:.5 C#3:.5 A3:.5 B2:.5 D4:.5 B3:.5 F#3:.5 | G3:.5 E3:.5 A3:.5 G3:.5 F#3:.5 E3:.5 D3:.5 R:.5 |
       D3:.5 A3:.5 C#3:.5 A3:.5 D3:.5 F#3:.5 G#3:.5 A3:.5 | B2:.5 G3:.5 C#3:.5 A3:.5 D3:.5 A3:.5 F#3:.5 A3:.5 | A2:.5 A3:.5 C#3:.5 A3:.5 B2:.5 A#3:.5 B3:.5 F#3:.5 | G3:.5 E3:.5 A3:.5 G3:.5 F#3:.5 E3:.5 D3:.5 R:.5 |
       G3:1.5 A3:.5 B3 G3 | A3:1.5 G3:.5 F#3 A3 | D3:.5 A3:.5 F#3:.5 A3:.5 G3:.5 E4:.5 G#3:.5 E4:.5 | A3:.5 E4:.5 E3:.5 D4:.5 C#4:.5 B3:.5 A3:.5 G3:.5 |
       F#3:.5 A3:.5 D3:.5 G3:.5 A3:.5 D3:.5 F#3:.5 D3:.5 | G3:.5 B3:.5 A3:.5 G3:.5 F#3:.5 A#2:.5 B2:.5 A3:.5 | G3:.5 G3:.5 G#3:.5 G#3:.5 A3:.5 C#3:.5 D3:.5 G2:.5 | A2:.5 A3:.5 A2:.5 G3:.5 F#3:.5 E3:.5 D3`,
    ],
  },
  {
    id: 'emmanuel', christmas: true, style: 'broken',
    title: 'O Come, O Come, Emmanuel', by: 'Traditional', level: 4, bpm: 84, beatsPerBar: 4, sharps: 1, minor: true,
    phrases: '1 4+3 7+3 10+3 13+3 17+3',
    text: `R:3 E3 | G3 B3 B3 B3 | A3 C4 B3 A3 | G3:3 A3 | B3 G3 E3 G3 | A3 F#3 E3 D3 | E3:3 A3 |
           A3 E3 E3 F#3 | G3:2 F#3 E3 | D3:3 G3 | A3 B3 B3 B3 | A3 C4 B3 A3 | G3:3 D4 |
           D4:3 B3 | B3:3 B3 | A3 C4 B3 A3 | G3:3 A3 | B3 G3 E3 G3 | A3 F#3 E3 D3 | E3:4`,
    // The setting in the "Common Service Book" (1917), from the public-domain Open Hymnal.
    piano: [
      `R:3 E4 | G4 B4 B4 B4 | A4 C5 B4 A4 | G4:3 A4 |
       B4 G4 E4 G4 | A4 F#4 E4 D4 | E4:3 A4 | A4 E4 E4 F#4 |
       G4:2 F#4 E4 | D4:3 G4 | A4 B4 B4 B4 | A4 C5 B4 A4 |
       G4:3 D5 | D5:3 B4 | B4:3 B4 | A4 C5 B4 A4 |
       G4:3 A4 | B4 G4 E4 G4 | A4 F#4 E4 D4 | E4:3 R`,
      `R:3 E4 | E4 B3 D4 G4 | G4:3 F#4 | D4:3 D4 |
       D4 D4 C4 D4 | E4 C4 B3 B3 | B3:3 E4:.5 D4:.5 | C4 A3 E4 D#4 |
       E4 D4 D4 C#4 | D4:3 B3 | D4 D4 D4 G4 | G4:3 F#4 |
       G4:3 G4 | F#4:3 G4 | F#4:3 G4 | G4:3 F#4 |
       G4:3 F#4 | G4 D4 C4 D4 | E4 C4 B3 B3 | B3:3 R`,
      `R:3 G3 | B3 F#3 G3 D4 | E4:2 D4 C4 | B3:3 F#3 |
       G3 G3 G3 B3 | A3:2 G3 F#3 | G3:3 A3 | A3 C4 B3 A3 |
       G3:2 A3 G3 | F#3:3 G3 | F#3 F#3 G3 D4 | E4:2 D4 C4 |
       B3:3 B3 | A3:3 E4 | D4:3 D4 | E4:2 D4 C4 |
       B3:3 D4 | D4 G3 G3 B3 | A3:2 G3 F#3 | G3:3 R`,
      `R:3 E3 | E3 D3 B2 G2 | C3 A2 B2 D3 | G3:3 D3 |
       G2 B2 C3 B2 | C3 A2 B2 B2 | E3:3 C3:.5 B2:.5 | A2 A3 G3 F#3 |
       E3 B2 A2 A2 | D3:3 E3 | D3 B2 G2 B2 | C3 A2 B2 D3 |
       G2:3 G3 | D3:3 E3 | B2:3 G2 | C3 A2 B2 D3 |
       E3:3 D3 | G2 B2 C3 B2 | C3 A2 B2 B2 | E3:3 R`,
    ],
  },
  {
    id: 'joyworld', christmas: true, style: 'pulse',
    title: 'Joy to the World', by: 'Lowell Mason, after Handel', level: 6, bpm: 72, beatsPerBar: 2, sharps: 2,
    phrases: '1 4+1.5 7+1.5 11+1.5 15+1.5',
    text: `D4 C#4:.75 B3:.25 | A3:1.5 G3:.5 | F#3 E3 | D3:1.5 A3:.5 | B3:1.5 B3:.5 | C#4:1.5 C#4:.5 | D4:1.5 D4:.5 |
           D4:.5 C#4:.5 B3:.5 A3:.5 | A3:.75 G3:.25 F#3:.5 D4:.5 | D4:.5 C#4:.5 B3:.5 A3:.5 | A3:.75 G3:.25 F#3:.5 F#3:.5 |
           F#3:.5 F#3:.5 F#3:.5 F#3:.25 G3:.25 | A3:1.5 G3:.25 F#3:.25 | E3:.5 E3:.5 E3:.5 E3:.25 F#3:.25 | G3:1.5 F#3:.25 E3:.25 |
           D3:.5 D4 B3:.5 | A3:.75 G3:.25 F#3:.5 G3:.5 | F#3 E3 | D3:2`,
    // Lowell Mason's 1836 setting, from the public-domain Open Hymnal.
    piano: [
      `D5 C#5:.75 B4:.25 | A4:1.5 G4:.5 | F#4 E4 | D4:1.5 A4:.5 |
       B4:1.5 B4:.5 | C#5:1.5 C#5:.5 | D5:1.5 D5:.5 | D5:.5 C#5:.5 B4:.5 A4:.5 |
       A4:.75 G4:.25 F#4:.5 D5:.5 | D5:.5 C#5:.5 B4:.5 A4:.5 | A4:.75 G4:.25 F#4:.5 F#4:.5 | F#4:.5 F#4:.5 F#4:.5 F#4:.25 G4:.25 |
       A4:1.5 G4:.25 F#4:.25 | E4:.5 E4:.5 E4:.5 E4:.25 F#4:.25 | G4:1.5 F#4:.25 E4:.25 | D4:.5 D5 B4:.5 |
       A4:.75 G4:.25 F#4:.5 G4:.5 | F#4 E4 | D4:2`,
      `F#4 A4:.75 G4:.25 | F#4:1.5 E4:.5 | D4 C#4 | D4:1.5 D4:.5 |
       G4:1.5 G4:.5 | E4:1.5 E4:.5 | F#4:1.5 F#4:.5 | F#4:.5 A4:.5 G4:.5 F#4:.5 |
       F#4:.75 E4:.25 D4:.5 F#4:.5 | F#4:.5 A4:.5 G4:.5 F#4:.5 | F#4:.75 E4:.25 D4:.5 D4:.5 | D4:.5 D4:.5 D4:.5 D4:.25 E4:.25 |
       F#4:1.5 E4:.25 D4:.25 | C#4:.5 C#4:.5 C#4:.5 C#4:.25 D4:.25 | E4:1.5 D4:.25 C#4:.25 | D4:.5 F#4 G4:.5 |
       F#4:.75 E4:.25 D4:.5 E4:.5 | D4 C#4 | D4:2`,
      `D4 D4:.75 D4:.25 | D4:1.5 B3:.5 | A3:1.5 G3:.5 | F#3:1.5 D4:.5 |
       D4:1.5 D4:.5 | A3:1.5 A3:.5 | A3:1.5 A3:.5 | A3 D4 |
       D4:1.5 A3:.5 | A3 D4 | D4:1.5 R:.5 | R:1.5 A3:.5 |
       A3:.5 A3:.5 A3:.5 A3:.5 | A3:2 | A3:1.5 A3:.25 G3:.25 | F#3:.5 A3 D4:.5 |
       D4:1.5 B3:.5 | A3 A3:.5 G3:.5 | F#3:2`,
      `D3 D3:.75 D3:.25 | D3:1.5 G2:.5 | A2 A2 | D3:1.5 F#3:.5 |
       G3:1.5 G3:.5 | A3:1.5 A3:.5 | D3:1.5 D3:.5 | D3 D3 |
       D3:1.5 D3:.5 | D3 D3 | D3:1.5 R:.5 | R:1.5 D3:.5 |
       D3:.5 D3:.5 D3:.5 D3:.5 | A3:1.5 A2:.5 | A2:.5 A2:.5 A2:.5 A2:.5 | D3:1.5 D3:.5 |
       D3:1.5 G2:.5 | A2 A2 | D3:2`,
    ],
  },
  // The rest of Suzuki Cello Book 2's pieces, taken from public-domain scores of the originals, not from the book.
  // `suzuki` is a piece's place in that book, for the song list.
  {
    // After an old public-domain melody.
    id: 'longago', suzuki: 1, style: 'pulse',
    chords: `G | G | D7 | D7 G | G | G | D7 | G | D7 | D7 G | D7 | D7 G | G | G | D7 | G`,
    title: 'Long, Long Ago', by: 'T. H. Bayly', level: 4, bpm: 92, beatsPerBar: 4, sharps: 1,
    phrases: '1 5 9 13',
    text: `G2 G2:.5 A2:.5 B2 B2:.5 C3:.5 | D3 E3:.5 D3:.5 B2:2 | D3 C3:.5 B2:.5 A2:2 | C3 B2:.5 A2:.5 G2:2 |
           G2 G2:.5 A2:.5 B2 B2:.5 C3:.5 | D3 E3:.5 D3:.5 B2:2 | D3 C3:.5 B2:.5 A2 B2:.5 A2:.5 | G2:3 R |
           D3 C3:.5 B2:.5 A2 D2:.5 D2:.5 | C3 B2:.5 A2:.5 G2:2 | D3 C3:.5 B2:.5 A2 D2:.5 D2:.5 | C3 B2:.5 A2:.5 G2:2 |
           G2 G2:.5 A2:.5 B2 B2:.5 C3:.5 | D3 E3:.5 D3:.5 B2:2 | D3 C3:.5 B2:.5 A2 B2:.5 A2:.5 | G2:3 R`,
    // Bayly's piano part, from an 1845 printing.
    piano: [
      `B3:.5 D4:.5 G4:.5 D4:.5 B3:.5 D4:.5 G4:.5 D4:.5 | B3:.5 D4:.5 G4:.5 D4:.5 B3:.5 D4:.5 G4:.5 D4:.5 |
       C4:.5 D4:.5 F#4:.5 D4:.5 C4:.5 D4:.5 F#4:.5 D4:.5 | B3:.5 D4:.5 G4:.5 D4:.5 B3:.5 D4:.5 G4:.5 D4:.5 |
       B3:.5 D4:.5 G4:.5 D4:.5 B3:.5 D4:.5 G4:.5 D4:.5 | B3:.5 D4:.5 G4:.5 D4:.5 B3:.5 D4:.5 G4:.5 D4:.5 |
       C4:.5 D4:.5 F#4:.5 D4:.5 C4:.5 D4:.5 F#4:.5 D4:.5 | B3:.5 D4:.5 G4:.5 D4:.5 B4:.5 G4:.5 D4:.5 B3:.5 |
       R:.5 A3:.5 C4+D4+F#4:.5 A3:.5 R:.5 A3:.5 C4+D4+F#4:.5 A3:.5 | R:.5 B3:.5 D4+G4:.5 B3:.5 R:.5 B3:.5 D4+G4:.5 B3:.5 |
       R:.5 A3:.5 C4+D4+F#4:.5 A3:.5 R:.5 A3:.5 C4+D4+F#4:.5 A3:.5 |
       R:.5 B3:.5 D4+G4:.5 B3:.5 R:.5 B3:.5 D4+B4:.5 C4+A4:.5 | B3+G4 B3+G4:.5 D4+A4:.5 G4+B4 G4+B4:.5 A4+C5:.5 |
       B4+D5 C5+E5:.5 B4+D5:.5 G4+B4 R | C4+F#4+A4 R C4+F#4+A4 R | B3+G4:2 R:2`,
      `G1+G2+G3 R G2+G3 R | G2+G3 R G2+G3 R | D2+D3 R D2+D3 R | G2+G3 R G1+G2+G3 R | G1+G2+G3 R G2+G3 R |
       G2+G3 R G2+G3 R | D2+D3 R D2+D3 R | G1+G2+G3:2 R:2 | D2+D3 R D2+D3 R | G2+G3 R G1+G2+G3 R | D2+D3 R D2+D3 R |
       G2+G3 R G1+G2+G3 R | G1+G2:.5 D2+D3:.5 G2+G3:.5 D2+D3:.5 G2:.5 D2+D3:.5 G2+G3:.5 D2+D3:.5 |
       G2:.5 D2+D3:.5 G2+G3:.5 D2+D3:.5 G2:.5 D2+D3:.5 B1+B2:.5 G2:.5 | D2+D3 R D2+D3 R |
       G1+G2:.5 B1+B2:.5 D2+D3:.5 G2+G3:.5 G1+G2 R`,
    ],
  },
  {
    // "Komm, lieber Mai", K. 596, two octaves down.
    id: 'maytime', suzuki: 2, style: 'lilt',
    chords: `G | G | G | D7 | G | G | G | D7 | G | Am | G | Em:1.5 A7:1.5 | D | G | C:1.5 Am:1.5 | G:1.5 D7:1.5 | G`,
    title: 'May Time', by: 'Mozart', level: 4, bpm: 84, beatsPerBar: 3, dotted: true, sharps: 1,
    phrases: '1 5+2.5 9+2.5 13+2.5',
    text: `R:2.5 G2:.5 | G2 B2:.5 D3 G3:.5 | D3:2 B2:.5 G2:.5 | C3 C3:.5 C3:.5 D3:.5 C3:.5 | B2:1.5 R G2:.5 |
           G2 B2:.5 D3 G3:.5 | D3:2 B2:.5 G2:.5 | A2 A2:.5 A2:.5 B2:.5 A2:.5 | G2:1.5 R B2:.5 |
           C3 G#2:.5 A2:.5 B2:.5 C3:.5 | D3 B2:.5 G3:.5 R:.5 G3:.5 | G3:.5 F#3:.5 E3:.5 E3:.5 D3:.5 C#3:.5 |
           D3:1.5 R G2:.5 | G2 B2:.5 D3 G3:.5 | G3:.5 E3:.5 C3:.5 A2 E3:.5 | D3:.5 B2:.5 D3:.5 C3:.5 B2:.5 A2:.5 | G2 R:2`,
  },
  {
    // Minuet III of the Suite in G minor, BWV 822, no repeats, in C so its top E is in second position.
    id: 'minuet1', suzuki: 3, style: 'waltz',
    chords: `C | C | G | C:2 G7:1 | C/E | F | G7 | C | Am | D7 | G | D7 | G | Am | D7 | G | C:2 G7:1 | C | Dm | G |
             C/E | F | G7 | C`,
    title: 'Minuet 1 in C', by: 'J. S. Bach', level: 5, bpm: 96, beatsPerBar: 3, sharps: 0,
    phrases: '1 5 9 13 17 21',
    text: `G3 G3 G3 | E3 D3:.5 E3:.5 C3 | D3 G3 F3 | E3:2 D3 |
           G3 F3:.5 E3:.5 D3:.5 C3:.5 | A3 F3:.5 E3:.5 D3:.5 C3:.5 | B2 A2:.5 G2:.5 B2 | C3:3 |
           E3 A3:2 | F#3 E3:.5 F#3:.5 D3 | G3 A3 B3 | A3:.5 G3:.5 F#3:.5 E3:.5 D3 |
           D4 C4:.5 B3:.5 A3:.5 G3:.5 | E4@2 C4:.5@2 B3:.5 A3:.5 G3:.5 | F#3 D3 F#3 | G3:3 |
           G3 F3:.5 E3:.5 D3 | E3 D3:.5 E3:.5 C3 | F3:2 F3:.5 E3:.5 | D3:3 |
           G3 F3:.5 E3:.5 D3:.5 C3:.5 | A3 F3:.5 E3:.5 D3:.5 C3:.5 | B2 A2:.5 G2:.5 B2 | C3:3`,
    // Bach's left hand.
    piano: [
      `C3 B2 G2 | C3:4 | R B2:.5 A2:.5 B2:.5 G2:.5 | C3 C2+C3 G2:.5 F2:.5 | E2 R:2 | F2 R:2 | G1+G2:3 |
       C2+C3 E2:.5 F2:.5 G2 | C3:2 A2 | D3:2 D2+D3 | B2 A2 G2 | D2:3 | B2 R:2 | C3 R:2 | D2+D3:2 D2+D3 |
       G2 G2+G3:.5 F3:.5 E3:.5 D3:.5 | C3:2 B2 | C3:2 C2+C3 | D3 B2 C3 | G2 G1+G2 G2:.5 F2:.5 | E2 R:2 | F2 R:2 |
       G1+G2:2 G1+G2 | C2+C3:3`,
      `R:3 | R G2 C2 | R:3 | R:3 | R:3 | R:3 | R:3 | R:3 | R:3 | R A2 R | R:3 | R A2 D3:.5 C3:.5 | R:3 | R:3 | R:3 | R:3 |
       R:3 | R G2 R | R:3 | R:3 | R:3 | R:3 | R:3 | R:3`,
    ],
  },
  {
    // "See, the conquering hero comes", trills written out plainly.
    id: 'conquering', suzuki: 5, style: 'pulse',
    chords: `G | G | D7 | D | G | G | Am:1 G:1 D7:2 | G | G | D7:2 G:2 | Am:1 G:1 D7:1 Em:1 | D | Em:3 B7:1 | Em | D A7 |
             D | G | G | D7 | D | G | G | Am:1 G:1 D7:2 | G`,
    title: 'Chorus from Judas Maccabaeus', by: 'Handel', level: 4, bpm: 92, beatsPerBar: 4, sharps: 1,
    phrases: '1 5 9 13 17 21',
    text: `D3:2 B2:1.5 C3:.5 | D3:2 G2:2 | A2:.5 B2:.5 C3:.5 D3:.5 C3 B2 | A2:4 | B2:.5 C3:.5 D3:.5 E3:.5 D3 D3 |
           G3:2 D3:2 | C3 B2:.5 A2:.5 A2:1.5 G2:.5 | G2:4 | B2:.5 A2:.5 B2:.5 C3:.5 B2 B2 | A2 B2:.5 A2:.5 G2 G2 |
           C3 B2 A2 G2 | F#2:4 | E3:.5 D#3:.5 E3:.5 F#3:.5 E3 F#3 | G3:2 E3:2 | F#3 E3:.5 D3:.5 C#3:1.5 D3:.5 | D3:4 |
           D3:2 B2:1.5 C3:.5 | D3:2 G2:2 | A2:.5 B2:.5 C3:.5 D3:.5 C3 B2 | A2:4 | B2:.5 C3:.5 D3:.5 E3:.5 D3 D3 |
           G3:2 D3:2 | C3 B2:.5 A2:.5 A2:1.5 G2:.5 | G2:4`,
    // Handel's second voice, over a plain bass.
    piano: [
      `B3:2 G3:1.5 A3:.5 | B3:2 G3:2 | F#3:.5 G3:.5 A3:.5 B3:.5 A3 G3 | D3:4 | G3:.5 A3:.5 B3:.5 C4:.5 B3 B3 | B3:2 G3:2 |
       A3 G3:.5 D3:.5 F#3:1.5 G3:.5 | G3:4 | G3:.5 D3:.5 G3:.5 A3:.5 G3 G3 | F#3 G3:.5 F#3:.5 E3 E3 | A3 G3 F#3 E3 |
       D#3:4 | G3:.5 F#3:.5 G3:.5 A3:.5 G3 A3 | B3:2 G3:2 | A3 G3:.5 F#3:.5 E3:1.5 F#3:.5 | F#3:4 | B3:2 G3:1.5 A3:.5 |
       B3:2 G3:2 | F#3:.5 G3:.5 A3:.5 B3:.5 A3 G3 | D3:4 | G3:.5 A3:.5 B3:.5 C4:.5 B3 B3 | B3:2 G3:2 |
       A3 G3:.5 D3:.5 F#3:1.5 G3:.5 | G3:4`,
      `G2:4 | G1+G2:4 | D2+D3:4 | D2+D3:4 | G2:4 | G2:4 | A2 G2 D2+D3:2 | G1+G2:4 | G2:4 | D2+D3:2 G1+G2:2 |
       A2 G2 D2+D3 E2 | D2+D3:4 | E2:3 B2 | E2:4 | D2+D3:2 A2:2 | D2+D3:4 | G2:4 | G1+G2:4 | D2+D3:4 | D2+D3:4 | G2:4 |
       G2:4 | A2 G2 D2+D3:2 | G1+G2:4`,
    ],
  },
  {
    // From Der Freischütz.
    id: 'hunters', suzuki: 6, style: 'pulse',
    chords: `D | D | D | A7 | D | D | D | E7 | A | D | D | G | A7 | D | D | D:1.5 A7:.5 | D | D | D | D | D | A7 | A7 | D | D | D |
             D`,
    title: "Hunters' Chorus", by: 'Weber', level: 6, bpm: 96, beatsPerBar: 2, sharps: 2,
    phrases: '1 5+1.5 9+1.5 14 17+1.5 22',
    text: `R:1.5 A2:.5 | D3 D3:.25 E3:.25 F#3:.25 G3:.25 | A3 F#3:.5 F#3:.5 | E3:.5 A3:.5 E3:.5 A3:.5 |
           F#3:.25 G3:.25 F#3:.25 E3:.25 D3:.5 A2:.5 | D3 D3:.25 E3:.25 F#3:.25 G3:.25 | A3 F#3:.5 F#3:.5 |
           E3 A3:.5 G#3:.5 | A3:1.5 E3:.5 | F#3 F#3:.5 F#3:.5 | D3 D3:.5 D3:.5 | G3 G3:.5 G3:.5 | E3 E3:.5 E3:.5 |
           F#3 F#3:.5 F#3:.5 | A3:.5 G3:.5 F#3:.5 F#3:.5 | F#3:.25 E3:.25 D3:.25 E3:.25 F#3:.5 E3:.5 |
           D3:1.5 A2:.25 A2:.25 | A2:.5 A2:.25 A2:.25 A2:.5 A2:.25 A2:.25 | A2:.5 A2:.25 A2:.25 A2:.5 A2:.25 A2:.25 |
           D3 A2:.5 F#3:.5 | D3 A2:.5 F#3:.5 | A3:.25 G3:.25 E3:.5 A3:.25 G3:.25 E3:.5 |
           A3:.25 G3:.25 E3:.5 A3:.25 G3:.25 E3:.5 | F#3:.5 D3:.25 F#3:.25 A3 | F#3:.5 D3:.25 F#3:.25 A3 |
           F#3:.5 D3:.25 D3:.25 D3:.5 D3:.25 D3:.25 | D3:1.5 R:.5`,
    // Weber's lower horns, over a plain bass.
    piano: [
      `R:2 | F#3 F#3:.5 F#3+D4:.25 A3+E4:.25 | D4+F#4 A3+D4:.5 A3+D4:.5 | C#4 C#4 | A3:.5 G3:.5 F#3:.5 R:.5 |
       F#3 F#3:.5 F#3+D4:.25 A3+E4:.25 | D4+F#4 A3+D4:.5 A3+D4:.5 | A3+C#4 C#4+E4:.5 B3+D4:.5 |
       A3+C#4:1.25 R:.25 A3+C#4:.5 | A3+C#4 A3+C#4:.5 A3+C#4:.5 | F#3+B3 F#3+B3:.5 F#3+B3:.5 | B3+E4 B3+E4:.5 B3+E4:.5 |
       A3+C#4 A3+C#4:.5 A3+C#4:.5 | A3+D4 A3+D4:.5 A3+D4:.5 | B3+D4 A3+D4 | A3+C#4 A3+D4:.5 G3+C#4:.5 |
       F#3+A3:1.25 R:.75 | R:2 | R:2 | F#3+D4:.5 F#3+D4:.5 F#3+D4:.5 F#3+D4:.5 | F#3+D4:.5 F#3+D4:.5 F#3+D4:.5 F#3+D4:.5 |
       A3+E4:.5 A3+E4:.5 A3+E4:.5 A3+E4:.5 | A3+E4:.5 A3+E4:.5 A3+E4:.5 A3+E4:.5 | F#3+D4:.5 F#3+D4:.5 A3+E4 |
       F#3+D4:.5 F#3+D4:.5 A3+E4 | F#3+A3:.5 F#3+A3:.5 F#3+A3:.5 F#3+A3:.5 | F#3+A3:1.5 R:.5`,
      `R:2 | R F#3:.25 A3:.25 R:.5 | R:2 | A3:.5 E3:.5 A3:.5 E3:.5 | A3:.25 B3:.25 A3:.25 G3:.25 R |
       R F#3:.25 A3:.25 R:.5 | R:2 | R:2 | R:2 | R:2 | R:2 | R:2 | R:2 | R:2 | R:2 | R:2 | R:2 | R:2 | R:2 | R:2 | R:2 |
       R:2 | R:2 | R:2 | R:2 | R:2 | R:2`,
      `D2+D3:2 | D2+D3:2 | D2+D3:2 | A2:2 | D2+D3:2 | D2+D3:2 | D2+D3:2 | E2:2 | A2:2 | D2+D3:2 | D2+D3:2 | G2:2 | A2:2 |
       D2+D3:2 | D2+D3:2 | D2+D3:1.5 A2:.5 | D2+D3:2 | D2+D3:2 | D2+D3:2 | D2+D3:2 | D2+D3:2 | A2:2 | A2:2 | D2+D3:2 |
       D2+D3:2 | D2+D3:2 | D2+D3:2`,
    ],
  },
  {
    // Gavotte II, BWV 808, over its drone.
    id: 'musette', suzuki: 7, style: 'block',
    chords: `D | D:3 A7/D:1 | D:3 A7/D:1 | D:3 A7/D:1 | D | D A7/D D A7/D | D | G/D:1 D:2 A7/D:1 | A7/D:3 D:1 | G/D D G/D D |
             A7/D | A7/D | D | D:3 A7/D:1 | D | D | D`,
    title: 'Musette from English Suite No. 3', by: 'J. S. Bach', level: 6, bpm: 104, beatsPerBar: 4, sharps: 2,
    phrases: '1 5+2 9+2 13+2',
    text: `R:2 A2 B2:.5 G2:.5 | A2 D3:.5 E3:.5 F#3 E3:.5 C#3:.5 | D3 A2 D3 E3:.5 C#3:.5 |
           D3:.5 E3:.5 F#3:.5 G3:.5 A3:.5 F#3:.5 G3:.5 E3:.5 | F#3:2 A3 B3:.5 G3:.5 |
           A3 G3:.5 E3:.5 F#3:.5 D3:.5 E3:.5 C#3:.5 | D3 A2 B2:.5 A2:.5 D3:.5 A2:.5 |
           B2:.5 A2:.5 D3:.5 A2:.5 B2:.5 A2:.5 E3 | E3:2 E3 F#3:.5 D3:.5 | G3 F#3:.5 D3:.5 B3:.5 G3:.5 A3:.5 F#3:.5 |
           G3:.5 F#3:.5 E3:.5 D3:.5 E3:.5 F#3:.5 G3:.5 F#3:.5 | E3:.5 D3:.5 C#3:.5 D3:.5 E3:.5 D3:.5 C#3:.5 B2:.5 |
           A2:2 A2 B2:.5 G2:.5 | A2 D3:.5 E3:.5 F#3 E3:.5 C#3:.5 | D3 A2 F#3:.5 C#3:.5 D3:.5 A2:.5 |
           A3:.5 C#3:.5 D3:.5 A2:.5 F#3:.5 C#3:.5 D3:.5 A2:.5 | D3:2 R:2`,
    // Bach's other two voices.
    piano: [
      `R:2 F#3 E3 | F#3 G3 A3 G3 | F#3 G3 F#3 E3 | F#3 G3 F#3 E3 | D3:2 F#3 E3 | F#3 B3 A3 G3 | F#3 E3:.5 F#3:.5 G3 F#3 |
       G3 F#3 G3 G3:.5 E3:.5 | G3+C#4:2 G3 A3 | B3 A3 G3 F#3 | E3 F#3 G3 A3 | G3 B3 A3 G3 | F#3 G3 F#3 E3 | F#3 G3 A3 G3 |
       F#3 R A3 R | F#3 R A3 R | F#3:2 R:2`,
      `R:2 D2+D3:2 | D2+D3:4 | D2+D3:4 | D2+D3:4 | D2+D3:4 | D2+D3:4 | D2+D3:4 | D2+D3:4 | D2+D3:4 | D2+D3:4 | D2+D3:4 |
       D2+D3:4 | D2+D3:4 | D2+D3:4 | D2+D3:4 | D2+D3:4 | D2+D3:2 R:2`,
    ],
  },
  {
    // BWV Anh. 124, from the Anna Magdalena notebook. One low B is raised to stay on the cello.
    id: 'march', suzuki: 8, style: 'pulse',
    chords: `G | G | G | D | G | A7 | D A7 | D | D | D | D | D7 | G | G | G | G7 | C | Am D7 | G:3 D7:1 | Am:1 G:1 D7:2 |
             G | G`,
    title: 'March in G', by: 'C. P. E. Bach (attr. J. S.)', level: 6, bpm: 100, beatsPerBar: 4, sharps: 1,
    phrases: '1 5 10 14 18',
    text: `D3:.5 G2:.5 G2:.5 G2:.5 G2:.5 F#3:.5 G3:.5 E3:.5 | D3:.5 G2:.5 G2:.5 G2:.5 G2:.5 D3:.5 E3:.5 C3:.5 |
           B2:.5 G2:.5 B2:.5 D3:.5 G3:.5 D3:.5 G3:.5 A3:.25 B3:.25 | A3:.5 G3:.5 F#3:.5 E3:.5 D3 C3 |
           B2:.5 G2:.5 G2:.5 G3:.5 G3:.5 G2:.5 G2:.5 G3:.5 | G3:.5 C#3:.5 C#3:.5 G3:.5 G3:.5 A2:.5 A2:.5 G3:.5 |
           F#3 E3:.5 D3:.5 C#3:1.5 D3:.5 | D3:.5 A2:.5 A2:.5 F#2:.5 F#2:.5 A2:.5 A2:.5 F#2:.5 | D2:4 |
           D3:.5 A2:.5 A2:.5 A2:.5 D3:.5 F#2:.5 F#2:.5 F#2:.5 | D3:.5 D2:.5 D2:.5 D2:.5 D2:.5 E2:.5 F#2:.5 G2:.5 |
           A2:.5 G2:.5 A2:.5 B2:.5 C3:.5 B2:.5 C3:.5 D3:.5 | B2 A2:.5 B2:.5 G2:.5 D3:.5 E3:.5 F#3:.5 |
           G3:.5 D3:.5 D3:.5 D3:.5 G3:.5 B2:.5 B2:.5 B2:.5 | G3:.5 G2:.5 G2:.5 G2:.5 G2:.5 A2:.5 B2:.5 C3:.5 |
           D3:.5 C3:.5 D3:.5 E3:.5 F3:.5 E3:.5 F3:.5 G3:.5 | E3 D3:.5 E3:.5 C3:.5 B2:.5 C3:.5 D3:.5 |
           E3:.5 C3:.5 C3:.5 A2:.5 A2:.5 F#3:.5 F#3:.5 G3:.5 | D3:.5 B2:.5 B2:.5 G2:.5 G2:.5 F#3:.5 F#3:.5 G3:.5 |
           C3 B2:.5 A2:.5 A2:1.5 G2:.5 | G2:.5 D2:.5 D2:.5 B2:.5 B2:.5 D2:.5 D2:.5 B2:.5 | G2:4`,
    // C. P. E. Bach's left hand.
    piano: [
      `R:.5 G1+G2:.5 G1+G2:.5 G1+G2:.5 G1+G2:.5 R:1.5 | R:.5 G1+G2:.5 G1+G2:.5 G1+G2:.5 G1+G2:.5 R:1.5 |
       R G1+G2 B1+B2 G1+G2 | D2+D3 E2 F#2 D2+D3 | G1+G2 G1+G2:2 F#2 | E2 A1+A2:2 C#2+C#3 | D2+D3 F#2 A2 A1+A2 |
       D2+D3:.5 A1+A2:.5 A1+A2:.5 F#1+F#2:.5 F#1+F#2:.5 A1+A2:.5 A1+A2:.5 F#1+F#2:.5 | D2+D3:4 | D2+D3 D2+D3 D2+D3 D2+D3 |
       D2+D3:.5 D2+D3:.5 D2+D3:.5 D2+D3:.5 D2+D3 E1+E2 | F#1+F#2 D2+D3:2 E1+E2:.5 F#1+F#2:.5 | G1+G2 D2+D3 G1+G2 D2+D3 |
       G1+G2 G1+G2 G1+G2 G1+G2 | G1+G2:.5 G1+G2:.5 G1+G2:.5 G1+G2:.5 G1+G2 A1+A2 | B1+B2 G1+G2:2 A1+A2:.5 B1+B2:.5 |
       C2+C3 G2 C2+C3 G2 | C2+C3:2 R C2+C3 | B1+B2 R:2 B1+B2 | A1+A2 G1+G2 D2+D3 D2+D3 |
       G1+G2:.5 D2+D3:.5 D2+D3:.5 B1+B2:.5 B1+B2:.5 D2+D3:.5 D2+D3:.5 B1+B2:.5 | G1+G2:4`,
    ],
  },
  {
    // The theme of Le Streghe, after the 1903 Schirmer edition. Where it has chords, the top note.
    id: 'witches', suzuki: 9, style: 'pulse',
    chords: `D | D | A7 | A7 | D | E7 | A | A | D | D | A7 | A7 | D | G A7 | D | D | A | A | D | D | E7 | E7 | A | A | F |
             F | Gm | Gm A7 | Dm | Dm A7 | A7 | D | D | A7 | A7 | D | G A7 | D | D`,
    title: "Theme from Witches' Dance", by: 'Paganini', level: 7, bpm: 66, beatsPerBar: 2, sharps: 2,
    phrases: '1 4+1 9 12+1 17 21 25 29 32 35+1',
    text: `F#3:.5 R:.25 E3:.25 D3:.5 R:.25 C#3:.25 | D3:.5 R:.5 A2 | G3:.5 R:.25 F#3:.25 E3:.5 R:.25 D#3:.25 |
           E3:.5 R:.5 A2 | F#3:.5 R:.25 E3:.25 D3:.5 R:.25 C#3:.25 | B2:.5 R:.5 E3 |
           A2:1/3 C#3:1/3 E3:1/3 A3:1/3 E3:1/3 C#3:1/3 | A2 R | F#3:.5 R:.25 E3:.25 D3:.5 R:.25 C#3:.25 | D3:.5 R:.5 A2 |
           G3:.5 R:.25 F#3:.25 E3:.5 R:.25 D#3:.25 | E3:.5 R:.5 A2 | F#3:.5 R:.25 E3:.25 D3:.5 R:.25 C#3:.25 |
           B2:.5 R:.5 C#3 | D3:1/3 F#3:1/3 A3:1/3 D4:1/3 A3:1/3 F#3:1/3 | D3 R |
           A3:1/3 E3:1/3 C#3:1/3 A2:1/3 E2:1/3 C#2:1/3 | A2:.5 R:.5 A3:.5 R:.5 |
           D4:1/3 A3:1/3 F#3:1/3 D3:1/3 A2:1/3 F#2:1/3 | D2:.5 R:.5 D4:.5 R:.5 |
           B3:1/3 G#3:1/3 E3:1/3 D3:1/3 B2:1/3 G#2:1/3 | E2:.5 R:.5 G#3:.5 R:.5 |
           A3:1/3 E3:1/3 C#3:1/3 A2:1/3 E2:1/3 C#2:1/3 | A2 R | A3:.75 G3:.25 F3:.75 E3:.25 | F3 C3 |
           Bb3:.75 A3:.25 G3:.75 F#3:.25 | G3 A3 | F3:.75 E3:.25 D3:.75 C#3:.25 | D3 E3 | A2:2 |
           F#3:.5 R:.25 E3:.25 D3:.5 R:.25 C#3:.25 | D3:.5 R:.5 A2 | G3:.5 R:.25 F#3:.25 E3:.5 R:.25 D#3:.25 |
           E3:.5 R:.5 A2 | F#3:.5 R:.25 E3:.25 D3:.5 R:.25 C#3:.25 | B2:.5 R:.5 C#3 |
           D3:1/3 F#3:1/3 A3:1/3 D4:1/3 A3:1/3 F#3:1/3 | D3 R`,
    // The orchestra as a piano reduction, from the same edition.
    piano: [
      `A3+D4+F#4:.5 R:.5 A3+D4+F#4:.5 R:.5 | A3+D4+F#4:.5 R:1.5 | A3+E4+G4:.5 R:.5 A3+E4+G4:.5 R:.5 | A3+E4+G4:.5 R:1.5 |
       A3+D4+F#4:.5 R:.5 A4:2 | R G#4 | A4:.5 R:1.5 | R:2 | F#4+F#5:.5 R:.25 E4+E5:.25 D4+D5:.5 R:.25 C#4+C#5:.25 |
       D4+D5:.5 R:.5 A4 | G4+G5:.5 R:.25 F#4+F#5:.25 E4+E5:.5 R:.25 D#4+D#5:.25 | E4+E5:.5 R:.5 A4 |
       F#4+F#5:.75 E4+E5:.25 D4+D5:.75 C#4+C#5:.25 | B3+B4:.5 R:.5 C#4+C#5 |
       D4+D5:1/3 F#5:1/3 A5:1/3 D6:1/3 A5:1/3 F#5:1/3 | D5 R | E5+A5+C#6:.5 R:1.5 | R E5+A5+C#6:.5 R:.5 |
       F#5+A5+D6:.5 R:1.5 | R F#5+A5+D6:.5 R:.5 | D5+E5+G#5+B5:.5 R:1.5 | R B4+D5+E5+G#5:.5 R:.5 | A4+C#5+E5+A5 R | R:2 |
       C4+F4+A4:.5 R:.5 C4+F4+A4:.5 R:.5 | C4+F4+A4:.5 R:1.5 | C4+G4+A#4:.5 R:.5 C4+G4+A#4:.5 R:.5 |
       C4+G4+A#4:.5 R:.5 C#4+A4:.5 R:.5 | D4+F4:.5 R:1.5 | D4+G#4:.5 R:1.5 | C#4+A4 R |
       F#4+F#5:.5 R:.25 E4+E5:.25 D4+D5:.5 R:.25 C#4+C#5:.25 | D4+D5:.5 R:.5 A4 |
       G4+G5:.5 R:.25 F#4+F#5:.25 E4+E5:.5 R:.25 D#4+D#5:.25 | E4+E5:.5 R:.5 A4 |
       F#4+F#5:.75 E4+E5:.25 D4+D5:.75 C#4+C#5:.25 | B3+B4:.5 R:.5 C#4+C#5 |
       D4+D5:1/3 F#5:1/3 A5:1/3 D6:1/3 A5:1/3 F#5:1/3 | D5 R`,
      `D2+D3:.5 R:.5 D2+D3:.5 R:.5 | D2+D3:.5 R:1.5 | C#2+C#3:.5 R:.5 C#2+C#3:.5 R:.5 | C#2+C#3:.5 R:1.5 |
       D2+D3:.5 R:1.5 | E2+E3+B3+D4:.5 R:.5 E2+E3+B3+D4:.5 R:.5 | A2+A3+C#4:.5 R:1.5 | R:2 |
       D3+F#3+A3:.5 R:.5 D2+D3+F#3+A3:.5 R:.5 | D2+D3+F#3+A3:.5 R:1.5 | C#3+G3+A3:.5 R:.5 C#3+G3+A3:.5 R:.5 |
       C#3+G3+A3:.5 R:1.5 | D3+F#3+A3:.5 R:.5 A2+A3 | G#2+G#3 A2+E3+G3 |
       D2+D3+F#3:1/3 D3+F#3+A3:1/3 D3+F#3+A3:1/3 D3+F#3+A3:1/3 D3+F#3+A3:1/3 D3+F#3+A3:1/3 | D2+D3+F#3+A3 R |
       A2+A3:.5 R:1.5 | R A2+A3:.5 R:.5 | D2+D3:.5 R:1.5 | R D2+D3:.5 R:.5 | E2+E3:.5 R:1.5 | R E2+E3:.5 R:.5 | A2+A3 R |
       R:2 | F2+F3:.5 R:.5 F2+F3:.5 R:.5 | F2+F3:.5 R:1.5 | E2+E3:.5 R:.5 E2+E3:.5 R:.5 | E2+E3:.5 R:.5 A2+E3:.5 R:.5 |
       D3:.5 R:1.5 | A#2+A#3:.5 R:1.5 | A1+A2+A3 R | D3+F#3+A3:.5 R:.5 D2+D3+F#3+A3:.5 R:.5 | D2+D3+F#3+A3:.5 R:1.5 |
       C#3+G3+A3:.5 R:.5 C#3+G3+A3:.5 R:.5 | C#3+G3+A3:.5 R:1.5 | D3+F#3+A3:.5 R:.5 A2+A3 | G#2+G#3 A2+E3+G3 |
       D2+D3+F#3:1/3 D3+F#3+A3:1/3 D3+F#3+A3:1/3 D3+F#3+A3:1/3 D3+F#3+A3:1/3 D3+F#3+A3:1/3 | D2+D3+F#3+A3 R`,
    ],
  },
  {
    // Kōjō no Tsuki.
    id: 'moon', suzuki: 10, style: 'broken',
    chords: `Am | Am | Dm | E7 | Am | Am | Dm E7 | Am | Am | Dm Am | Dm | E7 | Am | Am | Dm E7 | Am`,
    title: 'The Moon Over the Ruined Castle', by: 'Rentaro Taki', level: 4, bpm: 72, beatsPerBar: 4, minor: true, sharps: 0,
    phrases: '1 5 9 13',
    text: `E3 E3 A3 B3 | C4 B3 A3:2 | F3 F3 E3 D3 | E3:3 R | E3 E3 A3 B3 | C4 B3 A3:2 | F3 D3 E3:1.5 E3:.5 | A2:3 R |
           C3:1.5 C3:.5 B2 A2 | F3 F3 E3:2 | D3 E3 F3:1.5 F3:.5 | E3:3 R | E3 E3 A3 B3 | C4 B3 A3:2 | F3 D3 E3:1.5 E3:.5 |
           A2:3 R`,
  },
  {
    // Die beiden Grenadiere: the opening, then the Marseillaise.
    id: 'grenadiers', suzuki: 11, style: 'pulse',
    chords: `Gm | Gm:3 D7:1 | Gm | D:1 A7:1 D:2 | D | Gm:3 D7:1 | Gm | D:1 A7:1 D:2 | D | Eb F7 | Bb | Cm D7 | Gm | Cm F7 |
             D7 Gm | Cm C7 | D | G D7 | G | C:2 G:1 D7:1 | G | G D7 | G | C:2 G:1 D7:1 | G | G | D7 | D7 | G | G | G D |
             G D7 | G | C:2 G:1 D7:1 | G`,
    title: 'The Two Grenadiers', by: 'Schumann', level: 7, bpm: 92, beatsPerBar: 4, minor: true, sharps: -2,
    phrases: '1 5+3 9+3 13+3 17+3 21+3 25+3 29+3 31+3',
    text: `R:3 D3 | G3 G3:.5 A3:.5 Bb3:1/3 Bb3:1/3 Bb3:1/3 A3:.75 A3:.25 | G3 R:2 Bb3 | A3 G3:.5 G3:.5 F#3 E3:.75 E3:.25 |
           D3 D3 R D3 | G3:1.5 A3:.5 Bb3:1/3 Bb3:1/3 Bb3:1/3 A3:1/3 A3:1/3 A3:1/3 | G3 R:2 Bb3 |
           A3 G3:.5 G3:.5 F#3:1.5 E3:.5 | D3 D3 R D3 | Eb3 Eb3:.5 Eb3:.5 Eb3 Eb3:.5 Eb3:.5 | D3 D3:.5 D3:.5 F3:1.5 D3:.5 |
           C3 C3:.5 C3:.5 D3 D3:.5 D3:.5 | Bb2 Bb2 R Eb3 | C3 C3:.5 C3:.5 F3 F3:.5 F3:.5 | D3 D3:.5 D3:.5 G3 G3:.5 G3:.5 |
           G3 G3:.5 G3:.5 G3 G3:.5 G3:.5 | F#3 A3 R D3 | G3 G3 A3 A3:.5 A3:.5 | D4:1.5 B3:.5 G3 G3 |
           E3:1.5 C4:.5 B3 A3:.5 A3:.5 | G3 G3 R D3 | G3 G3 A3 A3:.5 A3:.5 | D4 D4:.5 B3:.5 G3:1.5 G3:.5 |
           E3 C4:.5 C4:.5 B3 A3:.5 A3:.5 | G3 G3 R G3:.5 A3:.5 | B3 B3:.5 B3:.5 C4:.5 B3:.5 A3:.5 G3:.5 |
           A3 A3:.5 A3:.5 A3 A3 | C4:1.5 C4:.5 D4:.5 C4:.5 B3:.5 A3:.5 | B3 B3 R D4 | D4 B3:.5 G3:.5 D4 B3:.5 G3:.5 |
           D4 D3 R D3 | G3 G3:.75 G3:.25 A3 A3:.75 A3:.25 | D4 D4:.5 B3:.5 G3 R:.5 G3:.5 | E3 C4:.5 C4:.5 B3 A3:.5 A3:.5 |
           G3 G3 R:2`,
    // Schumann's piano part.
    piano: [
      `G4:.5 R:.5 A#3:.25 C4:.25 A#3:.25 A3:.25 G3:.5 R:1.5 | R G3+A#3+D4:.75 G3+A#3+D4:.25 G3+A#3+D4 F#3+A3+D4 |
       G3+A#3+D4 R:3 | R C#4+E4+A#4 D4+F#4+A4 G4+A4+C#5 | F#4+A4+D5 D4 R D4 |
       A#3+G4:.5 R:.5 G3+A#3+D4:.75 G3+A#3+D4:.25 G3+A#3+D4 F#3+A3+D4 | G3+A#3+D4 R:3 | R C#4+E4+A#4 D4+F#4+A4 G4+A4+C#5 |
       F#4+A4+D5 D4 R D4 | A#3+D4+D#4:2 F3+C4+D#4:2 | F3+C4+D4:2 F3+A#3+D4:2 | G3+A#3+C4:2 A3+C4+D4:2 |
       A#3+D4:2 A#3+D4+D#4:2 | C4+D#4:2 C4+D#4+F4:2 | D4+F#4:2 D4+F#4+G4:2 | C4+D#4+G4:2 A#3+E4+G4:2 |
       A3+D4:2 R D4+F#4+A4+D5 | R G3+B3+D4 R A3+D4+F#4+A4 | R D4+G4+B4+D5:2 G3+D4+G4 |
       G3+C4+E4 E4+A4+C5 D4+G4+B4 C4+F#4+A4 | B3+D4+G4 B3:.25 C4:.25 B3:.25 A3:.25 G3:.5 D3:.5 B2:.5 A2:.5 |
       R G3+B3+D4+G4 R A3+D4+F#4+A4 | R D4+G4+B4+D5:2 G3+D4+G4 | G3+C4+E4 E4+A4+C5 D4+G4+B4 C4+D4+F#4+A4 |
       B3+D4+G4 D4:.25 E4:.25 D4:.25 B3:.25 G3:.5 D3:.5 B2:.5 A2:.5 | R D4+G4+B4 R D4+G4+B4 | R D4+G4+A4:2 D4+F#4+A4 |
       R D4+F#4+A4+C5 R D4+A4+C5 | R D4+G4+B4:2 D5 | D5 B4:.5 G4:.5 D5 B4:.5 G4:.5 | D5 D4 R F#3+A3+C4+D4 |
       R G3+B3+D4+G4 R A3+D4+F#4+A4 | R D4+G4+B4+D5:2 G3+D4+G4 | G3+C4+E4 E4+A4+C5 D4+G4+B4 C4+D4+F#4+A4 | B3+G4:4`,
      `R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | F#4 A4 R:2 | R:4 |
       R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | D4:2 F4:2`,
      `G2:.5 R:.5 A#2:.25 C3:.25 A#2:.25 A2:.25 G2:.5 R:.5 D2+D3 | G1+G2:.5 R:.5 D3:.75 D3:.25 D3 D2+D3 |
       G2+D3 A#2:.25 C3:.25 A#2:.25 A2:.25 G2:.5 R:.5 A#2+A#3 | A2+A3 G2+G3 F#2+F#3 E2+E3 | D2+D3 C2+C3 A#1+A#2 A1+A2 |
       G1+G2:.5 R:.5 D3:.75 D3:.25 D3 D2+D3 | G2+D3 A#2:.25 C3:.25 A#2:.25 A2:.25 G2:.5 R:.5 A#2+A#3 |
       A2+A3 G2+G3 F#2+F#3 E2+E3 | D2+D3 C2+C3 A#1+A#2 A1+A2 | G1+G2:2 A1+A2:2 | A#1+A#2:2 D2+D3:2 | E2+E3:2 F#2+F#3:2 |
       G2+G3:2 D#3:4 | R:2 F3:4 | R:2 G3:4 | R:2 C#2+C#3:2 | D2+D3 C2+C3 A#1+A#2 A1+A2 | G1+G2 D3 D2+D3 D3 |
       G1+G2 D3:2 B1+B2 | C2+C3 F#1+F#2 D2+D3 D2+D3 | G1+G2 B2:.25 C3:.25 B2:.25 A2:.25 G2:.5 D2+D3:.5 B1+B2:.5 A1+A2:.5 |
       G1+G2 D3 D2+D3 D3 | G1+G2 D3:2 B1+B2 | C2+C3 F#1+F#2 D2+D3 D2+D3 |
       G1+G2 B2:.25 C3:.25 B2:.25 A2:.25 G2:.5 D2+D3:.5 B1+B2:.5 A1+A2:.5 | G1+G2 D3+G3+B3 B1+B2 D3+G3+B3 |
       D2+D3 D3+G3+A3:2 D3+F3+A3 | D2+D3 D3+A3+C4 F#2+F#3 D3+A3+C4 | G2+G3 D3+G3+B3 G1+G2 D3+D4 |
       D3+D4 B2+B3:.5 G2+G3:.5 D3+D4 B2+B3:.5 G2+G3:.5 | D3+D4 D2+D3:1.5 C2+C3:.5 B1+B2:.5 A1+A2:.5 | G1+G2 D3 D2+D3 D3 |
       G1+G2 D3:2 B1+B2 | C2+C3 A1+A2 D2+D3 D2+D3 | G2+G3:4`,
      `R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:2 G2:2 | A2:2 A2:2 | A#2:2 B2:2 |
       C3:2 R:2 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 |
       R:4 | D3:2 C#3:2`,
    ],
  },
  {
    // Grace notes left out, first strain back at the end.
    id: 'gossec', suzuki: 12, style: 'pulse',
    chords: `D A7 | D | A7 D | A7 | D A7 | D | D:1 Bm:1 E7:2 | A | A7 | A7 | D | D | G D Em D | Em | D A7 | D | D G | D |
             D A7 | D A7 | G | D | A7 D | A | A7 | D | A7 | D | G | D | Em A7 | D | D A7 | D | A7 D | A7 | D A7 | D |
             D:1 Bm:1 E7:2 | A | A7 | A7 | D | D | G D Em D | Em | D A7 | D`,
    title: 'Gavotte', by: 'Gossec', level: 8, bpm: 104, beatsPerBar: 4, sharps: 2,
    phrases: '1 5 9 13 17 21 25 29 33 37 41 45',
    text: `A3:.5 B3:.5 A3:.5 F#3:.5 G3:.5 A3:.5 G3:.5 E3:.5 | D3 D4 D3 R |
           G3:.5 A3:.5 G3:.5 E3:.5 F#3:.5 G3:.5 F#3:.5 D3:.5 | E3 A3 A2 R |
           A3:.5 B3:.5 A3:.5 F#3:.5 G3:.5 A3:.5 G3:.5 E3:.5 | D3 D4 D3 R | F#3 D3:.5 B2:.5 D3 B2:.5 G#2:.5 | A2 A3 A2 R |
           E3:.5 G3:.5 F#3:.5 A3:.5 G3:.5 F#3:.5 E3:.5 D3:.5 | C#3 E3 G3 R |
           F#3:.5 A3:.5 G3:.5 B3:.5 A3:.5 G3:.5 F#3:.5 E3:.5 | D3 F#3 A3 R |
           B3:.5 A3:.5 A3:.5 G3:.5 G3:.5 F#3:.5 F#3:.5 E3:.5 | E3 G3 B3 R |
           A3:.5 F#3:.5 C#3:.5 D3:.5 G3:.5 E3:.5 B2:.5 C#3:.5 | D3 D4 D3 R | F#3 F#3 G3 G3 | A3:.5 D4:.5 C#4:.5 D4:.5 A3 R |
           D3 D3 E3 E3 | F#3:.25 A3:.25 G#3:.25 A3:.25 B3:.25 A3:.25 G3:.25 F#3:.25 E3:.5 A2:.5 C#3:.5 A2:.5 |
           B2 D3:.5 B2:.5 B3 B2 | A2 D3:.5 A2:.5 A3 A2 | G3 A2 F#3 A2 | E3 E3:.25 F#3:.25 G3:.25 F#3:.25 E3:.5 R:1.5 |
           G3 G3:.25 F#3:.25 E3:.25 D3:.25 C#3:.5 R:.5 C#4:.5 R:.5 | D4:.5 R:.5 A2:.5 R:.5 D3 R |
           G3 G3:.25 F#3:.25 E3:.25 D3:.25 C#3:.5 R:.5 C#4:.5 R:.5 | D4:.5 R:.5 D3:.5 R:.5 F#3 R |
           B2 D3:.25 C#3:.25 B2:.25 A2:.25 G2:.5 R:.5 B3:.5 R:.5 | A2 A2:.25 B2:.25 A2:.25 G2:.25 F#2:.5 R:.5 A3:.5 R:.5 |
           G3 B3:.25 A3:.25 G3:.25 F#3:.25 E3:.5 R:.5 C#4:.5 R:.5 | D4 D3 D2:.5 R:1.5 |
           A3:.5 B3:.5 A3:.5 F#3:.5 G3:.5 A3:.5 G3:.5 E3:.5 | D3 D4 D3 R |
           G3:.5 A3:.5 G3:.5 E3:.5 F#3:.5 G3:.5 F#3:.5 D3:.5 | E3 A3 A2 R |
           A3:.5 B3:.5 A3:.5 F#3:.5 G3:.5 A3:.5 G3:.5 E3:.5 | D3 D4 D3 R | F#3 D3:.5 B2:.5 D3 B2:.5 G#2:.5 | A2 A3 A2 R |
           E3:.5 G3:.5 F#3:.5 A3:.5 G3:.5 F#3:.5 E3:.5 D3:.5 | C#3 E3 G3 R |
           F#3:.5 A3:.5 G3:.5 B3:.5 A3:.5 G3:.5 F#3:.5 E3:.5 | D3 F#3 A3 R |
           B3:.5 A3:.5 A3:.5 G3:.5 G3:.5 F#3:.5 F#3:.5 E3:.5 | E3 G3 B3 R |
           A3:.5 F#3:.5 C#3:.5 D3:.5 G3:.5 E3:.5 B2:.5 C#3:.5 | D3 D4 D3:2`,
    // Emil Kross's piano part, 1908.
    piano: [
      `R A3+D4+F#4 R A3+E4+G4 | R A3+D4+F#4 R:.5 A3:.5 D4:.5 F#4:.5 | E4+G4:2 D4+F#4:2 | C#4+E4:2 R:.5 A4:.5 G4:.5 E4:.5 |
       R A3+D4+F#4 R A3+E4+G4 | R A3+D4+F#4 R:.5 F#3:.5 B3:.5 D4:.5 | F#4:2 G#4:2 | A4:2 R:2 | R A3+E4+G4 R A3+C#4+G4 |
       E5+G5:.5 D5+F#5:.5 A3 A4+C#5:.5 G4+B4:.5 A3 | R A3+D4+F#4 R A3+D4+F#4 |
       F#5+A5:.5 E5+G5:.5 A3 B4+D5:.5 A4+C#5:.5 A3 | R B3+D4+E4 R B3+D4+E4 |
       R B3+D4+E4+G4 R:.5 G4+B4:.5 F#4+A4:.5 E4+G4:.5 | D4+F#4:2 E4+G4:2 | R A3+D4+F#4 A3+D4+F#4 R |
       D4+F#4:.5 A3:.5 D4+F#4:.5 A3:.5 C#4+E4:.5 A3:.5 C#4+E4:.5 A3:.5 | A3+D4+A4 R A4:.5 D5:.5 C#5:.5 D5:.5 |
       F#4:.5 A4:.5 F#4:.5 A4:.5 E4:.5 A4:.5 E4:.5 A4:.5 | D4:.5 A4:.5 D4:.5 A4:.5 A3+E4+A4 R |
       B5:.5 A5:.5 B3+D4+E4 G5:.5 F#5:.5 B3+D4+E4 | A5:.5 G5:.5 F#3+A3+D4 F#5:.5 E5:.5 F#3+A3+D4 |
       R:.5 A3:.5 E4+G4:.5 A3:.5 R:.5 A3:.5 D4+F#4:.5 A3:.5 | R:.5 A3:.5 C#4+E4:.5 A3+C#4:.5 C#4+E4 R |
       R E4+G4+A4 R G4+A4+C#5 | R D6:.25 C#6:.25 B5:.25 A5:.25 A5:.5 R:.5 F#5:.5 R:.5 | R E4+G4+A4 R G4+A4+C#5 |
       R D6:.25 C#6:.25 B5:.25 A5:.25 A5:.5 R:.5 F#5:.5 R:.5 | R:.5 D4:.5 G4+B4:.5 D4:.5 R:.5 D4:.5 B4+D5:.5 D4:.5 |
       R:.5 D4:.5 F#4+A4:.5 D4:.5 R:.5 D4:.5 F#4:.5 D4:.5 | R:.5 B3:.5 D4+E4:.5 B3:.5 R:.5 A3:.5 C#4+E4:.5 A3:.5 |
       R:.5 A3:.5 D4+F#4:.5 A3:.5 D4+F#4 R | R A3+D4+F#4 R A3+E4+G4 | R A3+D4+F#4 R:.5 A3:.5 D4:.5 F#4:.5 |
       E4+G4:2 D4+F#4:2 | C#4+E4:2 R:.5 A4:.5 G4:.5 E4:.5 | R A3+D4+F#4 R A3+E4+G4 | R A3+D4+F#4 R:.5 F#3:.5 B3:.5 D4:.5 |
       F#4:2 G#4:2 | A4:2 R:2 | R A3+E4+G4 R A3+C#4+G4 | E5+G5:.5 D5+F#5:.5 A3 A4+C#5:.5 G4+B4:.5 A3 |
       R A3+D4+F#4 R A3+D4+F#4 | F#5+A5:.5 E5+G5:.5 A3 B4+D5:.5 A4+C#5:.5 A3 | R B3+D4+E4 R B3+D4+E4 |
       R B3+D4+E4+G4 R:.5 G4+B4:.5 F#4+A4:.5 E4+G4:.5 | D4+F#4:2 E4+G4:2 | R A3+D4+F#4 A3+D4+F#4 R`,
      `R:4 | R:4 | R A3 R A3 | R A3 R:2 | R:4 | R:4 | R B3+D4 R B3+D4 | R C#4+E4 R:2 | R:4 |
       R C#5+E5:.5 B4+D5:.5 R F#4+A4:.5 E4+G4:.5 | R:4 | R D5+F#5:.5 C#5+E5:.5 R G4+B4:.5 F#4+A4:.5 | R:4 | R:4 |
       R A3 R A3 | R:4 | R:4 | R:4 | R:4 | R:4 | R A5:.5 G5:.5 R F#5:.5 E5:.5 | R G5:.5 F#5:.5 R E5:.5 D5:.5 | R:4 | R:4 |
       R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R A3 R A3 | R A3 R:2 | R:4 | R:4 | R B3+D4 R B3+D4 |
       R C#4+E4 R:2 | R:4 | R C#5+E5:.5 B4+D5:.5 R F#4+A4:.5 E4+G4:.5 | R:4 | R D5+F#5:.5 C#5+E5:.5 R G4+B4:.5 F#4+A4:.5 |
       R:4 | R:4 | R A3 R A3 | R:4`,
      `D2+D3 R A1+A2 R | D2+D3 R D2+D3 R | C#2+C#3 R D2+D3 R | A1+A2 R A1+A2 R | D2+D3 R A1+A2 R | D2+D3 R D2+D3 R |
       D2+D3 R E2+E3 R | A1+A2 R A1+A2 R | C#2+C#3 R E2+E3 R | C#2+C#3 R A2 R | D2+D3 R A1+A2 R | D2+D3 R A2 R |
       G1+G2 R B1+B2 R | E2+E3 R G1+G2 R | A1+A2 R A1+A2 R | D2+D3 R:3 | D2+D3 D2+D3 E2+E3 E2+E3 | F#2+F#3 R:3 |
       D3+D4 D3+D4 A2+A3 A2+A3 | F#2+F#3 F#2+F#3 C#2+C#3 R | G2 R G2 R | F#2 R F#2 R | C#2+C#3 R D2+D3 R |
       A1+A2 A1+A2 A1+A2 R | A2:.5 E3:.5 A2+A3:.5 E2+E3:.5 A2:.5 E3:.5 A3:.5 E3:.5 |
       D3:.5 F#3:.5 A2+A3:.5 F#3:.5 D2+D3:.5 F#2+F#3:.5 A3:.5 F#3:.5 |
       A2:.5 E3:.5 A2+A3:.5 E2+E3:.5 A2:.5 E3:.5 A3:.5 E3:.5 |
       D3:.5 F#3:.5 A2+A3:.5 F#3:.5 D3:.5 F#2+F#3:.5 A3:.5 F#3:.5 | G2+G3 R G1+G2+G3 R | D2+D3 R D2+D3 R |
       G2+G3 R A2+A3 R | D2+D3 D2+D3 D2+D3 R | D2+D3 R A1+A2 R | D2+D3 R D2+D3 R | C#2+C#3 R D2+D3 R | A1+A2 R A1+A2 R |
       D2+D3 R A1+A2 R | D2+D3 R D2+D3 R | D2+D3 R E2+E3 R | A1+A2 R A1+A2 R | C#2+C#3 R E2+E3 R | C#2+C#3 R A2 R |
       D2+D3 R A1+A2 R | D2+D3 R A2 R | G1+G2 R B1+B2 R | E2+E3 R G1+G2 R | A1+A2 R A1+A2 R | D2+D3 R:3`,
    ],
  },
  {
    // From the flute sonata HWV 363, no repeats.
    id: 'bourree', suzuki: 13, style: 'pulse',
    chords: `G | G | C | G D7 | G | G A7 | D A7 | D A7 | D | D | Em | B7 | Em | D7 | D7 G | C D7 | G D7 | G D7 | G D7 |
             G D7 | G D7 | G:3 D7:1 | G`,
    title: 'Bourrée', by: 'Handel', level: 8, bpm: 112, beatsPerBar: 4, sharps: 1,
    phrases: '1 5+3 9+3 13+3 15+3 19+3',
    text: `R:3 D3 | D3 B2 C3:.5 B2:.5 A2:.5 G2:.5 | E3 G3:2 F#3:.5 E3:.5 | D3 C3:.5 B2:.5 A2:.5 B2:.5 C3:.5 A2:.5 |
           B2 G2:2 A2 | B2:.5 C#3:.5 D3:.5 B2:.5 C#3:.5 D3:.5 E3:.5 C#3:.5 |
           D3:.5 E3:.5 F#3:.5 D3:.5 E3:.5 F#3:.5 G3:.5 E3:.5 | F#3:.5 G3:.5 A3 A2 C#3 | D3:3 A3 |
           A3 F#3 G3:.5 F#3:.5 E3:.5 D3:.5 | G3 B3:2 E3 | D#3 E3 F#3 G3:.5 A3:.5 | G3 E3:2 D3 | D3 C3:.5 B2:.5 C3 C3 |
           C3 B2:.5 A2:.5 B2 D3 | E3:.5 F#3:.5 G3:.5 E3:.5 F#3:.5 G3:.5 A3:.5 F#3:.5 |
           G3:.5 A3:.5 B3:.5 G3:.5 A3:.5 B3:.5 C4:.5 A3:.5 | B3 A3:.5 G3:.5 F#3:.5 G3:.5 A3:.5 F#3:.5 |
           G3:.5 A3:.5 B3:.5 G3:.5 A3 C3 | B2 A2:.5 G2:.5 F#2:.5 G2:.5 A2:.5 F#2:.5 |
           G2:.5 A2:.5 B2:.5 G2:.5 A2:.5 B2:.5 C3:.5 A2:.5 | B2:.5 C3:.5 D3 B2 A2:.5 G2:.5 | G2:3 R`,
    // Handel's bass line.
    piano: [
      `R:3 G2 | F#2 G2 D2+D3 E2 | C2+C3 C3 B2 C3 | F#2 G2 C2+C3 D2+D3 | G1+G2:3 D2+D3 | G2 F#2 E2 A2 | F#2 D2+D3 C#3 A2 |
       D3 F#2 A1+A2 A1+A2 | D2+D3 D2+D3:.5 C#3:.5 D2+D3 D2+D3 | D3 A2 D3 C3 | B2 G2:.5 A2:.5 B2 C3 | B2 E2 A2 B2 |
       E2:3 B2 | E2 G#2 A2 A1+A2 | D2+D3 F#2 G2 B1+B2 | C2+C3 A1+A2 D2+D3 C2+C3 | B1+B2 G2 F#2 D2+D3 | G2 B2 D3 D2+D3 |
       E2 G2 F#2 A2 | G2 B1+B2 D2+D3 C2+C3 | B1+B2 G1+G2 F#2 D2+D3 | G2 B1+B2 D2+D3 D2+D3 | G1+G2:3 R`,
    ],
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
  if (octaveUp && Math.max(...written) + semis + 12 <= HIGHEST) { semis += 12; steps += 7; }   // a wide tune the last line raised is already up
  return { steps, semis };
}

/** The same song in another major key and/or an octave up. sharps null keeps its key. */
export const arrange = (song, sharps, octaveUp) => compile(song.raw, sharps ?? song.raw.sharps, octaveUp);

export function compile(raw, sharps = raw.sharps, octaveUp = false) {
  const move = movement(raw, sharps, octaveUp), asWritten = move.semis === 0;
  const notes = [], rests = [], bars = [0];
  let beat = 0;
  for (const bar of raw.text.split('|')) {
    const altered = {};   // accidentals already written in this bar
    for (const token of bar.trim().split(/\s+/)) {
      const m = /^(?:R|~|([A-G])([#b]?)(\d))(?::([\d.]+)(?:\/(\d))?)?(?:@(2))?$/.exec(token);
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
          midi, step, beat, beats, name: letter + (alter > 0 ? '♯' : alter < 0 ? '♭' : '') + octave, fingering: fingering(midi, asWritten ? Number(m[6]) : null),
          accidental: shown === alter ? null : alter === 1 ? '♯' : alter === -1 ? '♭' : '♮',
        });
      }
      beat = Math.round((beat + beats) * 12) / 12;   // keeps thirds of a beat exact
    }
    bars.push(beat);
  }

  // Beam short notes that share a beat (a dotted one in 6/8).
  const beams = [];
  const pulse = raw.dotted ? 1.5 : 1;
  let group = [];
  const flush = () => { if (group.length > 1) { beams.push(group); group.forEach(n => (n.beamed = true)); } group = []; };
  for (const n of notes.flatMap(n => n.heads ?? [n])) {
    const last = group[group.length - 1];
    if (n.beats > 0.8 || Math.abs(n.beats - 2 / 3) < 0.01) { flush(); continue; }   // 2/3 is a triplet quarter
    if (last && (Math.floor(last.beat / pulse) !== Math.floor(n.beat / pulse) || Math.abs(last.beat + last.beats - n.beat) > 1e-6)) flush();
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
    id: 'sight', style: 'pulse', title: 'Sight-reading', by: 'A new tune every time', level: 5, bpm: 72,
    beatsPerBar: 4, sharps: 2, text: bars.join(' | '),
  };
  const { notes, totalBeats } = compile(tune);
  return compile({ ...tune, chords: harmonise(notes, totalBeats) });
}

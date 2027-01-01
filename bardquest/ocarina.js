// Ocarina mode: 12-hole ocarinas in any key, their fingerings and songs.
import { compile, SONGS, KEYS, keyOf } from './songs.js';
import { VOCALS } from './vocals.js';

const RANGE = [69, 89];   // C ocarina: A4 to F6
const NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const nameOf = midi => NAMES[midi % 12] + (Math.floor(midi / 12) - 1);
/** Every ocarina from an octave below a C to an octave above, by id. Same fingerings on each; `shift` is how far
 * it sounds from a C ocarina. maxFreq is a little above its top note. */
export const KINDS = Object.fromEntries(Array.from({ length: 25 }, (_, i) => {
  const shift = i - 12, name = NAMES[(shift + 12) % 12];
  const id = { 0: 'c', '-7': 'f', 5: 'f-high' }[shift] ?? `s${shift}`;   // the first three keep the ids they were saved under
  const where = !shift ? '' : shift % 12 ? `, ${shift < 0 ? 'lower' : 'higher'} than a C` : `, an octave ${shift < 0 ? 'lower' : 'higher'}`;
  return [id, { name, label: name + where, shift, range: `${nameOf(RANGE[0] + shift)} to ${nameOf(RANGE[1] + shift)}`,
    maxFreq: Math.max(1600, 440 * 2 ** ((RANGE[1] + shift - 69) / 12) * 1.15) }];
}));
/** The ocarina that sounds `midi` with the ten big holes covered, and how many cents off it is. Null if there's none. */
export function matchOcarina(midi) {
  const shift = Math.round(midi - 72), kind = Object.keys(KINDS).find(k => KINDS[k].shift === shift);
  return kind ? { kind, cents: Math.round((midi - 72 - shift) * 100) } : null;
}

// Covered holes per note. L/R: hand; 1-4: index to pinky; T: thumb; S: the small hole by the middle finger.
// From the charts at pipersongbook.com and pureocarinas.com. Most sharps are the note above plus the
// right ring finger. Makers differ on D sharp, so the built-in songs avoid it.
const LEFT = 'L1 L2 L3 L4', THUMBS = 'LT RT', TEN = `${LEFT} R1 R2 R3 R4 ${THUMBS}`;
const TABS = [
  `${TEN} LS RS`, `${TEN} LS`, `${TEN} RS`, TEN,                                              // A4 A# B C5
  `${LEFT} R1 R2 R3 ${THUMBS} RS`, `${LEFT} R1 R2 R3 ${THUMBS}`,                              // C# D
  `${LEFT} R1 R2 ${THUMBS} RS`, `${LEFT} R1 R2 ${THUMBS}`, `${LEFT} R1 ${THUMBS}`,            // D# E F
  `${LEFT} R3 ${THUMBS}`, `${LEFT} ${THUMBS}`,                                                // F# G
  `L1 L2 L4 R3 ${THUMBS}`, `L1 L2 L4 ${THUMBS}`, `L1 L4 R3 ${THUMBS}`, `L1 L4 ${THUMBS}`,     // G# A A# B
  `L4 ${THUMBS}`, 'L4 R3 RT', 'L4 RT', 'L4 R3', 'L4', '',                                     // C6 C# D D# E F6
].map(s => new Set(s.split(' ').filter(Boolean)));
/** The covered holes for a pitch, or null if the ocarina can't play it. shift: from KINDS. */
export const tabFor = (midi, shift = 0) => TABS[midi - shift - RANGE[0]] ?? null;

const inRange = song => song.notes.every(n => tabFor(n.midi, song.raw.shift));
/** The keys a song can be played in without running out of notes. */
export const keysFor = song => KEYS.filter(k => inRange(compile(song.raw, k.sharps)));

/** An ocarina version of any song, in its own key or the nearest that fits. Null if none does.
 * On an F ocarina the fingerings stay the same and the song sounds in a different key. */
export function forOcarina(song, kind = 'c') {
  const { shift } = KINDS[kind];
  const raw = { ...song.raw, words: '', harmony: '', singers: 1, round: null, shift, range: RANGE.map(m => m + shift) };
  const from = (keyOf(raw.sharps).semis + shift + 12) % 12, away = k => Math.min((k.semis - from + 12) % 12, (from - k.semis + 12) % 12);
  for (const k of [...KEYS].sort((a, b) => away(a) - away(b))) {
    const moved = compile(raw, k.sharps);
    if (inRange(moved)) return moved;
  }
  return null;
}

const borrow = (list, id, changes) => ({ ...list.find(s => s.id === id).raw, ...changes, id: 'o-' + id.replace('v-', '') });
// Played before and after the bridge.
const EPONA = {
  chords: `D | F#m/C# | D7/C | G/B | Bbaug | D/A | G | A7 | D | F#m/C# | D7/C | G/B | Bbaug | D/A | G:2 A7:1 | D`,
  text: `D6:.5 B5:.5 A5:2 | D6:.5 B5:.5 A5:2 | D6:.5 B5:.5 A5 B5 | A5:3 | F#5 F5 F#5 | C#6:.5 D6:.5 B5:2 | D6:2 D6 | C#6:.5 B5:.5 A5:2 |
         D6:.5 B5:.5 A5:2 | D6:.5 B5:.5 A5:2 | D6:.5 B5:.5 A5 B5 | A5:3 | F#5 F5 F#5 | B5:.5 C#6:.5 D6:2 | D6:2 E6 | D6:3`,
};
const RAW = [
  {
    id: 'o-scale', style: 'block', title: 'C major scale', by: 'Warm-up', level: 1, bpm: 84, beatsPerBar: 4, sharps: 0,
    chords: `C G7 | C F | C F | G7 C | C G7 | F C | F C | G7 C`,
    phrases: '1 5',
    text: `C5:2 D5:2 | E5:2 F5:2 | G5:2 A5:2 | B5:2 C6:2 | C6:2 B5:2 | A5:2 G5:2 | F5:2 E5:2 | D5:2 C5:2`,
  },
  {
    id: 'o-buns', style: 'pulse', title: 'Hot Cross Buns', by: 'Traditional', level: 1, bpm: 92, beatsPerBar: 4, sharps: 0,
    chords: `C | C | C:2 G7:2 | C | C | C | C:2 G7:2 | C`,
    phrases: '1 5',
    text: `E5 D5 C5:2 | E5 D5 C5:2 | C5:.5 C5:.5 C5:.5 C5:.5 D5:.5 D5:.5 D5:.5 D5:.5 | E5 D5 C5:2 |
           E5 D5 C5:2 | E5 D5 C5:2 | C5:.5 C5:.5 C5:.5 C5:.5 D5:.5 D5:.5 D5:.5 D5:.5 | E5 D5 C5:2`,
  },
  borrow(VOCALS, 'v-twinkle', { title: 'Twinkle, Twinkle', by: 'Traditional' }),
  borrow(VOCALS, 'v-joyful', { title: 'Ode to Joy', by: 'Beethoven' }),
  borrow(VOCALS, 'v-jingle', {}),
  borrow(VOCALS, 'v-amazing', { by: 'Traditional' }),
  {
    id: 'o-scarborough', style: 'waltz', title: 'Scarborough Fair', by: 'Traditional', level: 5, bpm: 116, beatsPerBar: 3, sharps: 0,
    chords: `Dm | Dm | C | Dm | Dm | Dm | Dm | Dm | Dm | Dm | F | F | C | Dm | C | C | Dm`,
    phrases: '1 5+1 9+2 14',
    text: `D5:2 D5 | A5:2 A5 | E5:1.5 F5:.5 E5 | D5:3 | R A5 C6 | D6:2 C6 | A5 B5 G5 | A5:3 | R:2 D6 |
           D6:2 D6 | C6:2 A5 | A5 G5 F5 | E5 C5:2 | D5:2 A5 | G5:2 F5 | E5 D5 C5 | D5:3`,
  },
  {
    id: 'o-sailor', style: 'pulse', title: 'Drunken Sailor', by: 'Sea shanty', level: 5, bpm: 132, beatsPerBar: 4, sharps: 0,
    chords: `Dm | Dm | C | C | Dm | Dm | C | Dm | Dm | Dm | C | C | Dm | Dm | C | Dm`,
    phrases: '1 5 9 13',
    text: `A5 A5:.5 A5:.5 A5 A5:.5 A5:.5 | A5 D5 F5 A5 | G5 G5:.5 G5:.5 G5 G5:.5 G5:.5 | G5 C5 E5 G5 |
           A5 A5:.5 A5:.5 A5 A5:.5 A5:.5 | A5 B5 C6 D6 | C6 A5 G5 E5 | D5:2 D5:2 |
           A5:2 A5:1.5 A5:.5 | A5 D5 F5 A5 | G5:2 G5:1.5 G5:.5 | G5 C5 E5 G5 |
           A5:2 A5:1.5 A5:.5 | A5 B5 C6 D6 | C6 A5 G5 E5 | D5:2 D5:2`,
  },
  {
    id: 'o-greensleeves', style: 'waltz', title: 'Greensleeves', by: 'Traditional', level: 6, bpm: 126, beatsPerBar: 3, sharps: -1, minor: true,
    chords: `Dm | Dm | Dm | C | C | Dm | Dm | A | A | Dm | Dm | C | C | Dm | A | Dm | Dm |
             F | F | C | C | Dm | Dm | A | A | F | F | C | C | Dm | A | Dm | Dm`,
    phrases: '1 6 9+2 14 18 22 26 30',
    text: `R:2 D5 | F5:2 G5 | A5:1.5 Bb5:.5 A5 | G5:2 E5 | C5:1.5 D5:.5 E5 | F5:2 D5 | D5:1.5 C#5:.5 D5 | E5:2 C#5 | A4:2 D5 |
           F5:2 G5 | A5:1.5 Bb5:.5 A5 | G5:2 E5 | C5:1.5 D5:.5 E5 | F5:1.5 E5:.5 D5 | C#5:1.5 B4:.5 C#5 | D5:3 | D5:3 |
           C6:3 | C6:1.5 B5:.5 A5 | G5:2 E5 | C5:1.5 D5:.5 E5 | F5:2 D5 | D5:1.5 C#5:.5 D5 | E5:2 C#5 | A4:3 |
           C6:3 | C6:1.5 B5:.5 A5 | G5:2 E5 | C5:1.5 D5:.5 E5 | F5:1.5 E5:.5 D5 | C#5:1.5 B4:.5 C#5 | D5:3 | D5:3`,
  },
  {
    id: 'o-epona', style: 'waltz', title: "Epona's Song", by: 'Koji Kondo', level: 4, bpm: 110, beatsPerBar: 3, sharps: 2,
    chords: `${EPONA.chords} | Bb | C7 | F | Dm | Gm | Bb | Em7b5 | A7 | ${EPONA.chords}`,
    phrases: '1 5 9 13 17 21 25 29 33 37',
    text: `${EPONA.text} |
           Bb5:.5 Bb5:.5 Bb5 Bb5 | Bb5 C6 Bb5 | Bb5:.5 A5:.5 A5 C6 | F5:3 | G5:.5 G5:.5 G5 G5 | G5 A5 Bb5 | A5:3 | ~:3 |
           ${EPONA.text}`,
  },
  {
    id: 'o-lullaby', style: 'waltz', title: "Zelda's Lullaby", by: 'Koji Kondo', level: 5, bpm: 108, beatsPerBar: 3, sharps: -2,
    chords: `Bb | F | Bb | F | Bb | F | Bb | F | Bb | F | Bb | F | Bb | F | Bb | Bb | Bb | Eb | Cm | Gm | Bb | Eb | Cm | Bb`,
    phrases: '1 5 9 13 17 21',
    text: `D5:2 F5 | C5:2 Bb4:.5 C5:.5 | D5:2 F5 | C5:3 | D5:2 F5 | C6:2 Bb5 | F5:2 Eb5:.5 D5:.5 | C5:3 |
           D5:2 F5 | C5:2 Bb4:.5 C5:.5 | D5:2 F5 | C5:3 | D5:2 F5 | C6:2 Bb5 | F6:3 | R:3 |
           F6:2 Eb6:.5 D6:.5 | Eb6:.5 D6:.5 Bb5:2 | Eb6:2 D6:.5 C6:.5 | D6:.5 C6:.5 G5:2 |
           F6:2 Eb6:.5 D6:.5 | Eb6:.5 D6:.5 Bb5:2 | Eb6:3 | Bb5:3`,
  },
  {
    id: 'o-lostwoods', style: 'pulse', title: 'Lost Woods', by: 'Koji Kondo', level: 7, bpm: 138, beatsPerBar: 4, sharps: 0,
    chords: `F | F:2 G:2 | Em | C | F | F:2 G:2 | C | C |
             Dm:2 G:2 | Am | Dm:2 G:2 | C | Dm:2 G:2 | Am | Dm:2 G7:2 | G | G:1 C:3`,
    phrases: '1 5 9 13 15',
    text: `F5:.5 A5:.5 B5 F5:.5 A5:.5 B5 | F5:.5 A5:.5 B5:.5 E6:.5 D6 B5:.5 C6:.5 | B5:.5 G5:.5 E5:2.5 D5:.5 | E5:.5 G5:.5 E5:3 |
           F5:.5 A5:.5 B5 F5:.5 A5:.5 B5 | F5:.5 A5:.5 B5:.5 E6:.5 D6 B5:.5 C6:.5 | E6:.5 B5:.5 G5:2.5 B5:.5 | G5:.5 D5:.5 E5:3 |
           D5:.5 E5:.5 F5 G5:.5 A5:.5 B5 | C6:.5 B5:.5 E5:3 | D5:.5 E5:.5 F5 G5:.5 A5:.5 B5 | C6:.5 D6:.5 E6:3 |
           D5:.5 E5:.5 F5 G5:.5 A5:.5 B5 | C6:.5 B5:.5 E5:3 |
           D5:.5 C5:.5 F5:.5 E5:.5 G5:.5 F5:.5 A5:.5 G5:.5 | B5:.5 A5:.5 C6:.5 B5:.5 D6:.5 C6:.5 E6:.5 F6:.5 | D6 E6:3`,
  },
  {
    id: 'o-kokiri', style: 'forest', title: 'Kokiri Forest', by: 'Koji Kondo', level: 8, bpm: 145, beatsPerBar: 4, sharps: -1, minor: 'mixolydian',
    chords: `C Bb | C Bb | C Bb | C Bb | C Bb | C Bb | C Bb | C Bb |
             F G | F G | F G | Ab Bb | F G | F G | F G | Ab Bb | C Bb | C Bb |
             C Bb | C Bb | C Bb | C Bb | C Bb | C Bb | C Bb | C Bb`,
    phrases: '1 5 9 13 19 23',
    text: `G5:.5 C6:.5 G5:.5 E5:.5 D5:.75 E5:.25 ~:.5 F5:.5 | G5:.25 A5:.25 G5 F5:.25 G5:.25 F5 E5:.5 D5:.5 |
           E5:.5 C5:1.5 Bb5:.5 F5:.5 Bb5:.5 D6:.5 | C6:1.5 G5:.5 ~:2 |
           G5:.5 C6:.5 G5:.5 E5:.5 D5:.75 E5:.25 ~:.5 F5:.5 | G5:.25 A5:.25 G5 F5:.25 G5:.25 F5 E5:.5 D5:.5 |
           E5:.5 C5:1.5 Bb5:.5 F5:.5 Bb5:.5 D6:.5 | C6:4 |
           R:.5 A5:.5 C6:.5 A5:.5 B5:.5 D6:1.5 | R:.5 A5:.5 C6:.5 E6:.5 D6:.25 E6:.25 D6:.5 B5 |
           R:.5 A5:.5 C6:.5 A5:.5 B5:.5 D6:1.5 | R:.5 C6:.5 D6:.5 Eb6:.5 F6 D6 |
           R:.5 A5:.5 C6:.5 A5:.5 B5:.5 D6:1.5 | R:.5 A5:.5 C6:.5 E6:.5 D6:.25 E6:.25 D6:.5 B5 |
           R:.5 A5:.5 C6:.5 A5:.5 B5:.5 D6:1.5 | R:.5 C6:.5 D6:.5 Eb6:.5 F6 D6 | E6:4 | ~:2 R:2 |
           G5:.25 A5:.25 G5 F5:.25 G5:.25 F5 E5:.25 F5:.25 E5:.5 | ~:1.5 D6:.5 C6:.5 Bb5:.5 C6:.5 D6:.5 |
           C6:1.5 G5:.5 ~:2 | F5:1.5 E5:.5 ~:2 |
           C6:.25 D6:.25 C6 Bb5:.25 C6:.25 Bb5 A5:.25 Bb5:.25 A5:.5 | ~:1.5 G5:.5 F5:.5 E5:.5 F5:.5 G5:.5 | E5:4 | ~:4`,
  },
];
const lists = {};
/** The built-in songs, for the chosen ocarina. */
export const ocarinaSongs = (kind = 'c') => (lists[kind] ??= RAW.map(raw => forOcarina({ raw }, kind)));

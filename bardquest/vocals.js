// Songs for singing mode: public-domain tunes and words. Same notation as songs.js, plus
// `words`: one per note, `-` at the end joins syllables, `_` holds the last one.
import { compile } from './songs.js';
import { QUEEN } from './aria.js';

const RAW = [
  {
    id: 'v-duet', singers: 2, style: 'broken', title: 'Twinkle, Twinkle (duet)', by: 'Jane Taylor', level: 2, bpm: 80, beatsPerBar: 4, sharps: 0,
    chords: `C | F C | F C | G7 C | C G7 | C G7 | C G7 | C G7 | C | F C | F C | G7 C`,
    phrases: '1 5 9',
    text: `C4 C4 G4 G4 | A4 A4 G4:2 | F4 F4 E4 E4 | D4 D4 C4:2 |
           G4 G4 F4 F4 | E4 E4 D4:2 | G4 G4 F4 F4 | E4 E4 D4:2 |
           C4 C4 G4 G4 | A4 A4 G4:2 | F4 F4 E4 E4 | D4 D4 C4:2`,
    harmony: `G3 G3 E4 E4 | F4 F4 E4:2 | D4 D4 C4 C4 | B3 B3 G3:2 |
              E4 E4 D4 D4 | C4 C4 B3:2 | E4 E4 D4 D4 | C4 C4 B3:2 |
              G3 G3 E4 E4 | F4 F4 E4:2 | D4 D4 C4 C4 | B3 B3 G3:2`,
    words: `Twin- kle, twin- kle, | lit- tle star, | how I won- der | what you are! |
            Up a- bove the | world so high, | like a dia- mond | in the sky. |
            Twin- kle, twin- kle, | lit- tle star, | how I won- der | what you are!`,
  },
  {
    id: 'v-mary', style: 'pulse', title: 'Mary Had a Little Lamb', by: 'Sarah J. Hale', level: 1, bpm: 96, beatsPerBar: 4, sharps: 0,
    chords: `C | C | G7 | C | C | C | G7 | C`,
    phrases: '1 5',
    text: `E4 D4 C4 D4 | E4 E4 E4:2 | D4 D4 D4:2 | E4 G4 G4:2 | E4 D4 C4 D4 | E4 E4 E4 E4 | D4 D4 E4 D4 | C4:4`,
    words: `Ma- ry had a | lit- tle lamb, | lit- tle lamb, | lit- tle lamb. | Ma- ry had a | lit- tle lamb, its | fleece was white as | snow.`,
  },
  {
    id: 'v-london', style: 'pulse', title: 'London Bridge', by: 'Traditional', level: 1, bpm: 100, beatsPerBar: 4, sharps: 0,
    chords: `C | C | G7 | C | C | C | G7 | C`,
    phrases: '1 5',
    text: `G4:1.5 A4:.5 G4 F4 | E4 F4 G4:2 | D4 E4 F4:2 | E4 F4 G4:2 | G4:1.5 A4:.5 G4 F4 | E4 F4 G4:2 | D4:2 G4:2 | E4 C4:3`,
    words: `Lon- don Bridge is | fall- ing down, | fall- ing down, | fall- ing down. | Lon- don Bridge is | fall- ing down, | my fair | la- dy.`,
  },
  {
    id: 'v-twinkle', style: 'broken', title: 'Twinkle, Twinkle, Little Star', by: 'Jane Taylor', level: 2, bpm: 84, beatsPerBar: 4, sharps: 0,
    chords: `C | F C | F C | G7 C | C G7 | C G7 | C G7 | C G7 | C | F C | F C | G7 C`,
    phrases: '1 5 9',
    text: `C4 C4 G4 G4 | A4 A4 G4:2 | F4 F4 E4 E4 | D4 D4 C4:2 |
           G4 G4 F4 F4 | E4 E4 D4:2 | G4 G4 F4 F4 | E4 E4 D4:2 |
           C4 C4 G4 G4 | A4 A4 G4:2 | F4 F4 E4 E4 | D4 D4 C4:2`,
    words: `Twin- kle, twin- kle, | lit- tle star, | how I won- der | what you are! |
            Up a- bove the | world so high, | like a dia- mond | in the sky. |
            Twin- kle, twin- kle, | lit- tle star, | how I won- der | what you are!`,
  },
  {
    id: 'v-row', round: { bars: 2, chords: 'C' }, style: 'pulse', title: 'Row, Row, Row Your Boat', by: 'Traditional', level: 2, bpm: 80, beatsPerBar: 2, sharps: 0,
    chords: `C | C | C | C | C | C | G7 | C`,
    phrases: '1 5',
    text: `C4 C4 | C4:2/3 D4:1/3 E4 | E4:2/3 D4:1/3 E4:2/3 F4:1/3 | G4:2 |
           C5:1/3 C5:1/3 C5:1/3 G4:1/3 G4:1/3 G4:1/3 | E4:1/3 E4:1/3 E4:1/3 C4:1/3 C4:1/3 C4:1/3 | G4:2/3 F4:1/3 E4:2/3 D4:1/3 | C4:2`,
    words: `Row, row, | row your boat | gent- ly down the | stream. |
            Mer- ri- ly, mer- ri- ly, | mer- ri- ly, mer- ri- ly, | life is but a | dream.`,
  },
  {
    id: 'v-frere', round: { bars: 2, chords: 'G:1 D7:1 G:2' }, style: 'pulse', title: 'Frère Jacques', by: 'Traditional, French', level: 3, bpm: 88, beatsPerBar: 4, sharps: 1,
    chords: `G:1 D7:1 G:2 | G:1 D7:1 G:2 | G:1 D7:1 G:2 | G:1 D7:1 G:2 | G:1 D7:1 G:2 | G:1 D7:1 G:2 | G:1 D7:1 G:2 | G:1 D7:1 G:2`,
    phrases: '1 3 5 7',
    text: `G4 A4 B4 G4 | G4 A4 B4 G4 | B4 C5 D5:2 | B4 C5 D5:2 |
           D5:.5 E5:.5 D5:.5 C5:.5 B4 G4 | D5:.5 E5:.5 D5:.5 C5:.5 B4 G4 | G4 D4 G4:2 | G4 D4 G4:2`,
    words: `Frè- re Jac- ques, | Frè- re Jac- ques, | dor- mez- vous? | Dor- mez- vous? |
            Son- nez les ma- ti- nes, | son- nez les ma- ti- nes, | din, din, don! | Din, din, don!`,
  },
  {
    id: 'v-jingle', style: 'pulse', title: 'Jingle Bells', by: 'James Pierpont', level: 3, bpm: 104, beatsPerBar: 4, sharps: -1,
    chords: `F | F | F | F | Bb | Bb:1 F:3 | F:1 G7:3 | C7 | F | F | F | F | Bb | Bb:1 F:3 | C7 | F`,
    phrases: '1 5 9 13',
    text: `A4 A4 A4:2 | A4 A4 A4:2 | A4 C5 F4:1.5 G4:.5 | A4:4 |
           Bb4 Bb4 Bb4:1.5 Bb4:.5 | Bb4 A4 A4 A4:.5 A4:.5 | A4 G4 G4 A4 | G4:2 C5:2 |
           A4 A4 A4:2 | A4 A4 A4:2 | A4 C5 F4:1.5 G4:.5 | A4:4 |
           Bb4 Bb4 Bb4:1.5 Bb4:.5 | Bb4 A4 A4 A4:.5 A4:.5 | C5 C5 Bb4 G4 | F4:4`,
    words: `Jin- gle bells, | jin- gle bells, | jin- gle all the | way! |
            Oh, what fun it | is to ride in a | one- horse o- pen | sleigh, hey! |
            Jin- gle bells, | jin- gle bells, | jin- gle all the | way! |
            Oh, what fun it | is to ride in a | one- horse o- pen | sleigh!`,
  },
  {
    id: 'v-joyful', style: 'pulse', title: 'Joyful, Joyful, We Adore Thee', by: 'Beethoven, words by Henry van Dyke', level: 3, bpm: 96, beatsPerBar: 4, sharps: -1,
    chords: `F C7 | F C7 F C7 | F:2 C7:1 F:1 | F C7 | F C7 | F C7 F C7 | F:2 C7:1 F:1 | C7 F |
             C7 F | C7 F | C7:2 F:1 C7:1 | Dm:1 G7:1 C:2 | F C7 | F C7 F C7 | F:2 C7:1 F:1 | C7 F`,
    phrases: '1 5 9 13',
    text: `A4 A4 Bb4 C5 | C5 Bb4 A4 G4 | F4 F4 G4 A4 | A4:1.5 G4:.5 G4:2 |
           A4 A4 Bb4 C5 | C5 Bb4 A4 G4 | F4 F4 G4 A4 | G4:1.5 F4:.5 F4:2 |
           G4 G4 A4 F4 | G4 A4:.5 Bb4:.5 A4 F4 | G4 A4:.5 Bb4:.5 A4 G4 | F4 G4 C4:2 |
           A4 A4 Bb4 C5 | C5 Bb4 A4 G4 | F4 F4 G4 A4 | G4:1.5 F4:.5 F4:2`,
    words: `Joy- ful, joy- ful, | we a- dore Thee, | God of glo- ry, | Lord of love; |
            hearts un- fold like | flowers be- fore Thee, | o- pening to the | sun a- bove. |
            Melt the clouds of | sin and _ sad- ness; | drive the _ dark of | doubt a- way. |
            Giv- er of im- | mor- tal glad- ness, | fill us with the | light of day!`,
  },
  {
    id: 'v-amazing', style: 'waltz', title: 'Amazing Grace', by: 'John Newton', level: 4, bpm: 84, beatsPerBar: 3, sharps: 1,
    chords: `G | G | G:2 D7:1 | C | G | G | G:2 D7:1 | D7 | G | G | G:2 D7:1 | C | G | G | G:2 D7:1 | G`,
    phrases: '1 5+2 9+2 13+2',
    text: `R:2 D4 | G4:2 B4:.5 G4:.5 | B4:2 A4 | G4:2 E4 | D4:2 D4 | G4:2 B4:.5 G4:.5 | B4:2 A4 | D5:3 |
           R:2 B4 | D5:2 B4:.5 G4:.5 | B4:2 A4 | G4:2 E4 | D4:2 D4 | G4:2 B4:.5 G4:.5 | B4:2 A4 | G4:3`,
    words: `A- | ma- zing _ | grace! How | sweet the | sound that | saved a _ | wretch like | me! |
            I | once was _ | lost, but | now am | found, was | blind, but _ | now I | see.`,
  },
  {
    id: 'v-auld', style: 'pulse', title: 'Auld Lang Syne', by: 'Robert Burns', level: 5, bpm: 88, beatsPerBar: 4, sharps: -1,
    chords: `F | F | C7 | F | Bb | F | C7 | Dm:3 C7:1 | F`,
    phrases: '1 3+3 5+3 7+3',
    text: `R:3 C4 | F4:1.5 F4:.5 F4 A4 | G4:1.5 F4:.5 G4 A4 | F4:1.5 F4:.5 A4 C5 | D5:3 D5 |
           C5:1.5 A4:.5 A4 F4 | G4:1.5 F4:.5 G4 A4 | F4:1.5 D4:.5 D4 C4 | F4:4`,
    words: `Should | auld ac- quain- tance | be for- got, and | nev- er brought to | mind? Should |
            auld ac- quain- tance | be for- got, and | days of auld lang | syne?`,
  },
  {
    // From Mary's own MuseScore file. `real` keeps the cello a cello, whatever the Instruments option says.
    id: 'v-nomine', real: true, title: 'Nomine Dicto', by: 'Mary Billington', level: 4, bpm: 160, beatsPerBar: 3, sharps: 1, minor: true,
    phrases: '1 5 9 13',
    text: `B4 A4 G4 | F#4 E4:2 | F#4:1.5 E4:.5 F#4 | G4:3 | E4 F#4 G4 | A4:3 | F#4 F#4:.5 E4:.5 B3 | E4 E4:2 |
           E4:2 D5 | B4 A4:2 | A4:1.5 G4:.5 F#4 | G4 A4:2 | E4:2 E4 | G4 F#4 E4 | D4:1.5 B3:.5 D4 | E4:3`,
    words: `no- mi- ne | me- o, | do- na dan- | tur | pul- chri- tu- | do, | gau- di- a pa- | ran- tur |
            sa- pi- | en- tia, | grat- i- a | flo- ret | fe- lix | om- ni- a | mi- hi flo- | ret`,
    score: [{ on: 'cello', gain: 1.25, keys: true, line: `f E3:6 | R:3 | D3:3 | E3:6 | R:3 | A2:3 | B2:3 | E2:3 |
      G2:3 | D3:6 | R:3 | C3:6 | R:3 | A2:3 | G2:3 | E2:3` }],
  },
  {
    // No words, so singers see the note names.
    id: 'my-once-upon-a-december:sung', style: 'waltz',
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
    text: `F#4:2 G4 | F#4:3 | A4:2 G4 | E4:3 | G4:2 E4 | F#4 D4:1.5 B3:.5 | E4:3 | F#4:3 |
           F#4:2 G4 | F#4:3 | F#4:2 B4 | E4:3 | G4:2 E4 | F#4:1.5 D4:.5 B3 | C#4:2 D4 | B3:3 |
           A4:2 G4 | A4:2 G4 | G4:2 F#4 | F#4:3 | G4:2 F#4 | F#4 A4 G4 | G4:2 F#4 | F#4:3 |
           A4:2 G4 | A4:2 G4 | G4:2 F#4 | F#4:2 D4 | C#4:2 D4 | C#4:2 D4 | F#4:3 | R:3 |
           F#4:2 G4 | F#4:3 | A4:2 G4 | E4:3 | G4:2 E4 | F#4:1.5 D4:.5 B3 | E4:3 | F#4:3 |
           F#4:2 G4 | F#4:3 | F#4:2 B4 | E4:3 | G4:2 E4 | F#4:1.5 D4:.5 B3 | C#4:3 | F#4:3 |
           F#4:2 G4 | F#4:3 | F#4:2 B4 | E4:3 | G4:2 E4 | F#4:1.5 D4:.5 B3 | C#4:2 D4 | B3:3 |
           A4:2 G4 | A4:2 G4 | G4:2 F#4 | F#4:3 | G4:2 F#4 | F#4 A4 G4 | G4:2 F#4 | F#4:3 |
           A4:2 G4 | A4:2 G4 | G4:2 F#4 | F#4:2 D4 | C#4:2 D4 | C#4:2 D4 | F#4:3 | R:3 |
           F#4:2 G4 | F#4:3 | A4:2 G4 | E4:3 | G4:2 E4 | F#4:1.5 D4:.5 B3 | E4:3 | F#4:3 |
           F#4:2 G4 | F#4:3 | F#4:2 B4 | E4:3 | G4:2 E4 | F#4:1.5 D4:.5 B3 | C#4:2 D4 | F#4:3 |
           G4:2 A4 | G4:3 | G4:2 F#4 | B4:3 | R:3 | G4:2 E4 | F#4:1.5 D4:.5 B3 | C#4:3 | A#4:3 | B4:3`,
  },
  QUEEN,
];

export function addWords(song) {
  // Count bar by bar, so a slip is caught here and not heard halfway through a song.
  song.words.split('|').forEach((bar, b) => {
    const words = bar.trim().split(/\s+/).filter(Boolean);
    const notes = song.notes.filter(n => n.beat >= song.bars[b] && n.beat < song.bars[b + 1]);
    if (words.length !== notes.length) throw new Error(`${song.title}, bar ${b + 1}: ${notes.length} notes but ${words.length} words`);
    notes.forEach((n, i) => (n.word = words[i] === '_' ? '' : words[i]));
  });
  if (song.words.split('|').length !== song.bars.length - 1) throw new Error(`${song.title}: words don't cover every bar`);
  return song;
}

export const VOCALS = RAW.map(raw => compile(raw));
VOCALS.filter(s => s.words).forEach(addWords);
export const arrangeVocal = (song, sharps) => {
  const moved = compile(song.raw, sharps ?? song.raw.sharps);
  return moved.words ? addWords(moved) : moved;
};

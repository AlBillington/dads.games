// The Queen of the Night's aria from Mozart's The Magic Flute (1791), its first 51 bars: the opening, both
// staccato runs, and the orchestra's close. Mozart's own orchestra parts, from Deborah Lowrey's public-domain
// typesetting at the Mutopia Project. The timpani are left out, and clarinets stand in for the oboes.
// In `score`, `p`, `mf` and `f` say how loud it is from there on, `>` leans on a note, and `x8` plays it eight
// times. A piano plays only the lines marked `keys`.
export const QUEEN = {
  id: 'v-queen', title: 'Queen of the Night (Der Hölle Rache)', by: 'Mozart, abridged', level: 10, bpm: 140, beatsPerBar: 4, sharps: -1, minor: true,
  phrases: '1 5 11 17 24+3 32+2 35+3 43+2',
  text: `R:4 | R:2 R:.5 A4:.5 A4:.5 A4:.5 | D5:1.5 A4:.5 F5:.5 F5:.5 E5:.5 E5:.5 | D5 A4 R:2 | G5:2 R E5:.5 C#5:.5 | A5 D5 R:2 | Eb5:2 F#5:1.5 F#5:.5 | G5 A5
    Bb5:2 | ~ G5 Eb5 D5 | C#5 R R:2 | F4:2 A4 C5 | F5:2 R R:.5 C5:.5 | A5:.5 G5:.5 F5:.5 E5:.5 D5:.5 C5:.5 Bb4:.5 A4:.5 | Bb4 G5 R R:.5 G5:.5 | Bb5:.5
    A5:.5 G5:.5 F5:.5 E5:.5 D5:.5 C5:.5 Bb4:.5 | A4 F5 R:2 | R Bb4 D5 F5 | Bb5:2 A5:2 | Ab5:1.5 F5:.5 Ab5:1.5 F5:.5 | E5:2 R C5 | F5:2 G5:2 | A5:2 R
    C5:.5 C5:.5 | F5:1.5 F5:.5 G5:1.5 G5:.5 | A5:2 R A5:.25 G5:.25 A5:.25 Bb5:.25 | C6:.5 C6:.5 C6:.5 C6:.5 C6:.5 C6:.5 C6:.5 C6:.5 | F5:2 R F5:.25
    E5:.25 F5:.25 G5:.25 | A5:.5 A5:.5 A5:.5 A5:.5 A5:.5 A5:.5 A5:.5 A5:.5 | D5:2 R D5:.25 C5:.25 D5:.25 E5:.25 | F5:.5 F5:.5 F5:.5 C5:.5 G5:.5 G5:.5
    G5:.5 C5:.5 | A5:.5 F5:.5 A5:.5 C6:.5 F6:.5 C6:.5 D6:.5 Bb5:.5 | A5:.5 F5:.5 A5:.5 C6:.5 F6:.5 C6:.5 D6:.5 Bb5:.5 | C6 R F5:1.5 F5:.5 | G5:2 Bb5:2
    | C5:3 D5:.5 E5:.5 | F5:2 R A5:.25 G5:.25 A5:.25 Bb5:.25 | C6:.5 C6:.5 C6:.5 C6:.5 C6:.5 C6:.5 C6:.5 C6:.5 | F5:2 R F5:.25 E5:.25 F5:.25 G5:.25 |
    A5:.5 A5:.5 A5:.5 A5:.5 A5:.5 A5:.5 A5:.5 A5:.5 | D5:2 R D5:.25 C5:.25 D5:.25 E5:.25 | F5:.5 F5:.5 F5:.5 C5:.5 G5:.5 G5:.5 G5:.5 C5:.5 | A5:.5
    F5:.5 A5:.5 C6:.5 F6:.5 C6:.5 D6:.5 Bb5:.5 | C6:.5 F5:.5 A5:.5 C6:.5 F6:.5 C6:.5 D6:.5 Bb5:.5 | C6 R F5:2 | G5:1.5 G5:.5 Ab5:1.5 Ab5:.5 | A5:2
    F5:2 | C5:3 D5:.5 E5:.5 | F5 R R:2 | R:4 | R:4 | R:4 | R:4`,
  words: ` | Der Höl- le | Ra- che kocht in mei- nem | Her- zen, | Tod und Ver- | zweif- lung, | Tod und Ver- | zweif- lung flam- | met um mich | her! | Fühlt
    nicht durch | dich Sa- | ra- _ stro _ To- _ des- _ | schmer- zen, Sa- | ra- _ stro _ To- _ des- _ | schmer- zen, | so bist du | mei- ne | Toch-
    ter nim- mer- | mehr, so | bist du | mein', mei- ne | Toch- ter nim- mer- | mehr, _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _
    _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ mei- ne | Toch- ter | nim- mer- _ | mehr, _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ | _
    _ _ _ _ _ _ _ | _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ so | bist du mei- ne | Toch- ter | nim- mer- _ | mehr! |  |  |
    |`,
  score: [
    { on: 'flute', gain: 0.5, line: `R:4 | >D6:4 p | R:4 | R:2 f A5:2 | R:2 C#6:2 | R:2 D6:2 | R:4 | R:4 | R:4 | R C6 D6 E6 | F6 R R:2 | R:4 | R:4 | R mf Bb5:2 Bb5 | R:4 | R >A5:2 p A5 |
      Bb5 R R:2 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:.5 C6:.5x7 | F6:2 R:2 | R:.5 A5:.5x7 | D6:2 R:2 | R:4 | R:2 C6:.5 R:.5 D6:.5 R:.5 | C6 R
      C6:.5 R:.5 D6:.5 R:.5 | C6 R R:2 | R:4 | R:4 | R:4 | R:.5 C6:.5x7 | F6:2 R:2 | R:.5 A5:.5x7 | D6:2 R:2 | R:4 | R:2 C6:.5 R:.5 D6:.5 R:.5 | C6 R
      C6:.5 R:.5 D6:.5 R:.5 | C6 R R:2 | R:4 | f A5:5 | R A5:.75 A5:.25 C6 C6:.75 C6:.25 | F5 Rx2 E6 | F6 Rx2 E6 | F6 D6:.5 F6:.5 Bb5:.5 D6:.5 G5:.5
      Bb5:.5 | E5 C6 Bb5 G5 | F5 R:3` },
    { on: 'flute', gain: 0.45, line: `R:4 | >D6:4 p | R:4 | R:2 f F5:2 | R:2 Bb5:2 | R:2 A5:2 | R:4 | R:4 | R:4 | R C6 B5 Bb5 | A5 R R:2 | R:4 | R:4 | R mf G5:2 G5 | R:4 | R >F5:2 p F5 |
      F5 R R:2 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:.5 G5:.5x7 | A5:2 R:2 | R:.5 E5:.5x7 | F5:2 R:2 | R:4 | R:2 A5:.5 R:.5 Bb5:.5 R:.5 | A5 R
      A5:.5 R:.5 Bb5:.5 R:.5 | A5 R R:2 | R:4 | R:4 | R:4 | R:.5 G5:.5x7 | A5:2 R:2 | R:.5 E5:.5x7 | F5:2 R:2 | R:4 | R:2 A5:.5 R:.5 Bb5:.5 R:.5 | A5
      R A5:.5 R:.5 Bb5:.5 R:.5 | A5 R R:2 | R:4 | f F5:5 | R A5:.75 A5:.25 G5 G5:.75 G5:.25 | F5 Rx2 Bb5 | A5 Rx2 Bb5 | A5 D6:.5 F6:.5 Bb5:.5 D6:.5
      G5:.5 Bb5:.5 | E5 A5 G5 E5 | F5 R:3` },
    { on: 'clarinet', gain: 0.5, line: `R:4 | >A5:4 p | R:4 | R:2 f D5:2 | R:2 G5:2 | R:2 F5:2 | R:4 | R:4 | R:4 | R C5 D5 E5 | F5 R R:2 | R:4 | R:4 | R mf D5:2 D5 | R:4 | R >C5:2 p C5 | D5
      R R:2 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:.5 E5:.5x7 | D5:2 R:2 | R:.5 C5:.5x7 | Bb4:2 R:2 | R:4 | R:2 F5:.5 R:.5 F5:.5 R:.5 | F5 R
      F5:.5 R:.5 F5:.5 R:.5 | F5 R R:2 | R:4 | R:4 | R:4 | R:.5 E5:.5x7 | D5:2 R:2 | R:.5 C5:.5x7 | Bb4:2 R:2 | R:4 | R:2 F5:.5 R:.5 F5:.5 R:.5 | F5 R
      F5:.5 R:.5 F5:.5 R:.5 | F5 R R:2 | R:4 | f C5:5 | R F5:.75 F5:.25 E5 E5:.75 E5:.25 | F5 Rx2 G5 | F5 Rx2 G5 | F5 D5:.5 F5:.5 Bb4:.5 D5:.5 G4:.5
      Bb4:.5 | E4 C5 D5 E5 | F5 R:3` },
    { on: 'clarinet', gain: 0.45, line: `R:4 | >F5:4 p | R:4 | R:2 f A4:2 | R:2 C#5:2 | R:2 D5:2 | R:4 | R:4 | R:4 | R C5 B4 Bb4 | A4 R R:2 | R:4 | R:4 | R mf Bb4:2 Bb4 | R:4 | R >A4:2 p A4 |
      Bb4 R R:2 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 |
      R:4 | R:4 | R:4 | R:4 | R:4 | f A4:5 | R C5:.75 C5:.25 Bb4 Bb4:.75 Bb4:.25 | A4 Rx2 Bb4 | A4 Rx2 Bb4 | A4 D5:.5 F5:.5 Bb4:.5 D5:.5 G4:.5 Bb4:.5
      | E4 A4 Bb4 G4 | A4 R:3` },
    { on: 'bassoon', gain: 0.5, line: `R:4 | >F4:4 p | R:4 | R:2 f D4:2 | R:2 C#4:2 | R:2 F4:2 | R:4 | R:4 | R:4 | R C4 D4 E4 | F4 R R:2 | R:4 | R:4 | R mf G4:2 G4 | R:4 | R >C4:2 p C4 | D4
      R R:2 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4
      | R:4 | R:4 | R:4 | R:4 | f C4:5 | R C4:.75 C4:.25 C3 C3:.75 C3:.25 | F3 Rx2 C3 | F3 Rx2 C3 | F3 D4:.5 F4:.5 Bb3:.5 D4:.5 G3:.5 Bb3:.5 | E3 F3
      Bb2 C3 | F2 R:3` },
    { on: 'bassoon', gain: 0.45, line: `R:4 | >D4:4 p | R:4 | R:2 f A3:2 | R:2 Bb3:2 | R:2 D4:2 | R:4 | R:4 | R:4 | R C4 B3 Bb3 | A3 R R:2 | R:4 | R:4 | R mf Bb3:2 Bb3 | R:4 | R >A3:2 p A3 |
      Bb3 R R:2 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 |
      R:4 | R:4 | R:4 | R:4 | R:4 | f C4:5 | R C4:.75 C4:.25 C3 C3:.75 C3:.25 | F3 Rx2 C3 | F3 Rx2 C3 | F3 D4:.5 F4:.5 Bb3:.5 D4:.5 G3:.5 Bb3:.5 | E3
      F3 Bb2 C3 | F2 R:3` },
    { on: 'french-horn', gain: 0.5, line: `R:4 | >A4:4 p | R:4 | R:2 f F4:2 | R:2 Bb4:2 | R:2 A4:2 | R:4 | R:4 | R:4 | R:2 R C4 | C4:2 R:2 | R:4 | R:4 | R:4 | R:4 | R >F4:2 p F4 | F4 R R:2 |
      R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 |
      R:4 | R:4 | R:4 | f A4:5 | R A4:.75 A4:.25 G4 G4:.75 G4:.25 | F4 Rx2 G4 | A4 Rx2 G4 | A4 R R:2 | R C5 Bb4 G4 | F4 R:3` },
    { on: 'french-horn', gain: 0.45, line: `R:4 | >A3:4 p | R:4 | R:2 f F3:2 | R:2 G4:2 | R:2 A3:2 | R:4 | R:4 | R:4 | R:2 R C4 | C4:2 R:2 | R:4 | R:4 | R:4 | R:4 | R >F3:2 p F3 | F3 R R:2 | R:4
      | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4
      | R:4 | R:4 | f F4:5 | R F4:.75 F4:.25 C4 C4:.75 C4:.25 | A3 Rx2 C4 | F4 Rx2 C4 | F4 R R:2 | R A4 G4 C4 | A3 R:3` },
    { on: 'trumpet', gain: 0.4, line: `R:4 | >D5:4 p | R:4 | R:2 f A4:2 | R:4 | R:2 D5:2 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 |
      R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 |
      R:4 | R:4 | R:4 | R:4 | R:4` },
    { on: 'trumpet', gain: 0.4, line: `R:4 | >D4:4 p | R:4 | R:2 f D4:2 | R:4 | R:2 D4:2 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 |
      R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 |
      R:4 | R:4 | R:4 | R:4 | R:4` },
    { on: 'violin', gain: 0.8, keys: true, line: `p D4:.25x16 | >D4:.25 D4:.25x15 | D5:.5 R:.5 A4:.5 R:.5 F5:.5 R:.5 E5:.5 R:.5 | D5 R f F5 E5:.25 D5:.25 C#5:.25 D5:.25 | p C#5 R f G5 F5:.25 E5:.25
      D5:.25 E5:.25 | p D5 R f A5 G5:.25 F5:.25 E5:.25 D5:.25 | >Eb5:.5 p Eb5:.5x3 >F#5:.5 F#5:.5x3 | G5:.5x2 A5:.5x2 mf Bb5:.5 Bb5x2 | p R:.5 Bb5:.5
      G5:.5x2 Eb5:.5x2 D5:.5x2 | C#5 f A3 G#3 G3 | >A3+F4:2 p A4 C5 | F5 A4 C5 F5 | A5:.5 G5:.5 F5:.5 E5:.5 D5:.5 C5:.5 Bb4:.5 A4:.5 | mf Bb4:.5 G4:.5
      Bb4:.5 D5:.5 G5:.5 Bb4:.5 D5:.5 G5:.5 | p Bb5:.5 A5:.5 G5:.5 F5:.5 E5:.5 D5:.5 C5:.5 Bb4:.5 | mf A4:.5 F4:.5 A4:.5 C5:.5 F5:.5 A5:.5 C6:.5 F5:.5
      | p Bb5 Bb4 D5 F5 | >Bb5:.5 Bb5:.5x3 >A5:.5 A5:.5x3 | G#5:.5 G#5 F5:.5 G#5:.5 G#5 F5:.5 | E5:.5 >C4:.5 B3:.5 C4:.5 B3:.5 C4:.5 R:.5 C5:.5 |
      F5:1.5 F5:.5 G5:1.5 G5:.5 | A5:.5 >C4:.5 B3:.5 C4:.5 B3:.5 C4:.5 R:.5 C5:.5 | F5:1.5 F5:.5 E5:1.5 E5:.5 | A5:.5x8 | G5:2 R:2 | R:.5 F5:.5x7 |
      E5:2 R:2 | R:.5 D5:.5x7 | C5 R C5 R | C5 R R:2 | R:4 | R:2 >F5:.5 F5:.5x3 | >G5:.5 G5:.5x3 >Bb5:.5 Bb5:.5x3 | f C5:.5 p C5x2 C5:.5 D5:.5 E5:.5 |
      F5:.5 A5:.5x7 | G5:2 R:2 | R:.5 F5:.5x7 | E5:2 R:2 | R:.5 D5:.5x7 | C5 R C5 R | C5 R R:2 | R:4 | R:2 >F5:.5 F5:.5x3 | >G5:.5 G5:.5x3 >G#5:.5
      G#5:.5x3 | mf A5:.5x2 C5:.5x2 F5:.5x2 A5:.5x2 | f C6 R G4+Bb4+E5 R | F5:.25 C5:.25 D5:.25 E5:.25 F5:.25 G5:.25 A5:.25 Bb5:.25 C6:.25 Bb5:.25
      A5:.25 G5:.25 A5:.25 G5:.25 F5:.25 E5:.25 | F5:.25 C5:.25 D5:.25 E5:.25 F5:.25 G5:.25 A5:.25 Bb5:.25 C6:.25 Bb5:.25 A5:.25 G5:.25 A5:.25 G5:.25
      F5:.25 E5:.25 | F5:.25x2 A5:.25x2 D5:.25x2 F5:.25x2 Bb4:.25x2 D5:.25x2 G4:.25x2 Bb4:.25x2 | E4 F4+C5+A5 F4+D5+Bb5 E4+C5+G5 | p F5:.25x4 R:3` },
    { on: 'violin', gain: 0.7, keys: true, line: `p A3:.25x16 | >A3:.25 A3:.25x15 | F4:.5 R:.5 F4:.5 R:.5 D5:.5 R:.5 C#5:.5 R:.5 | D5 R f A3:.25x8 | p G4 R f C#4:.25x8 | p A4 R f D4:.25x8 | >Bb4:.5 p
      Bb4:.5x3 >C5:.5 C5:.5x3 | D5:.5x4 mf D5:.5 D5 D5:.5 | p Eb5:.5x2 Bb4:.5x2 G4:.5x2 F4:.5x2 | E4 f A3 G#3 G3 | >C4:.25 p C4:.25x15 | C4:.25x16 |
      C4:.25x16 | mf D4:.25x16 | p C4:.25x16 | mf C4:.25x16 | p D4 R R:2 | >F5:.5 F5:.5x3 >F5:.5 F5:.5x3 | F4:.5 F4 G#4:.5 F4:.5 F4 G#4:.5 | G4:.5
      >C4:.5 B3:.5 C4:.5 B3:.5 C4:.5 R:.5 E4:.5 | C5 R:.5 A4:.5 Bb4 R:.5 E4:.5 | F4:.5 >C4:.5 B3:.5 C4:.5 B3:.5 C4:.5 R:.5 E4:.5 | C5 R:.5 A4:.5 Bb4
      R:.5 E4:.5 | F4:.5 C5:.5x7 | C5:2 R:2 | R:.5 A4:.5x7 | A4:2 R:2 | R:.5 F4:.5x7 | F4 R G4 R | A4 R R:2 | R:4 | R:2 >A4:.5 A4:.5x3 | >D5:.5
      D5:.5x3 >G5:.5 G5:.5x3 | f G4:.5 p G4x2 G4:.5 A4:.5 Bb4:.5 | A4:.5 C5:.5x7 | C5:2 R:2 | R:.5 A4:.5x7 | A4:2 R:2 | R:.5 F4:.5x7 | F4 R G4 R | A4
      R R:2 | R:4 | R:2 >F5:.5 F5:.5x3 | >F5:.5 F5:.5x3 >F5:.5 F5:.5x3 | mf F5:.5x2 A4:.5x2 C5:.5x2 F5:.5x2 | f A5 R G4+Bb4+E5 R | F5:.25 C5:.25
      D5:.25 E5:.25 F5:.25 G5:.25 A5:.25 Bb5:.25 C6:.25 Bb5:.25 A5:.25 G5:.25 A5:.25 G5:.25 F5:.25 E5:.25 | F5:.25 C5:.25 D5:.25 E5:.25 F5:.25 G5:.25
      A5:.25 Bb5:.25 C6:.25 Bb5:.25 A5:.25 G5:.25 A5:.25 G5:.25 F5:.25 E5:.25 | F5:.25x2 A5:.25x2 D5:.25x2 F5:.25x2 Bb4:.25x2 D5:.25x2 G4:.25x2
      Bb4:.25x2 | E4 F4+C5+A5 F4+D5+Bb5 E4+C5+G5 | F4+C5+F5 R:3` },
    { on: 'cello', gain: 0.7, keys: true, line: `p F3:.25x16 | >F3:.25 F3:.25x15 | A3:.5 R:.5 D4:.5 R:.5 A4:.5 R:.5 G4:.5 R:.5 | F4 R f F4:.25x8 | p E4 R f G4:.25x8 | p F4 R f A4:.25x8 | >G4:.5 p
      G4:.5x3 >A4:.5 A4:.5x3 | Bb4:.5x2 F#4:.5x2 G4:.5 mf G4:.5x3 | p G4:.5x6 B4:.5x2 | A4 f A3 G#3 G3 | >A3:.25 p A3:.25x15 | A3:.25x16 | A3:.25x16 |
      mf G3:.25x8 Bb3:.25x8 | p G3:.25x16 | mf F3:.25x8 A3:.25x8 | p Bb3 R R:2 | >D4:.5 D4:.5x3 >C4:.5 C4:.5x3 | D4:.5x8 | E4:.5 >C4:.5 B3:.5 C4:.5
      B3:.5 C4:.5 Bb3:.5 G3:.5 | A3:.5 C4:.5 A3:.5 F3:.5 E3:.5 G3:.5 E3:.5 C3:.5 | F3:.5 >C4:.5 B3:.5 C4:.5 B3:.5 C4:.5 Bb3:.5 G3:.5 | A3:.5 C4:.5
      A3:.5 F3:.5 E3:.5 G3:.5 E3:.5 C3:.5 | F3:.5 F4:.5x7 | E4:2 R:2 | R:.5 D4:.5x7 | C4:2 R:2 | R:.5 Bb3:.5x7 | A3 R E4 R | F4 R R:2 | R:4 | R:2
      >F4:.5 F4:.5x3 | >Bb4:.5 Bb4:.5x3 >D5:.5 D5:.5x3 | f E4:.5 p E4x2 E4:.5 F4:.5 G4:.5 | F4:.5x8 | E4:2 R:2 | R:.5 D4:.5x7 | C4:2 R:2 | R:.5
      Bb3:.5x7 | A3 R E4 R | F4 R R:2 | R:4 | R:2 >C5:.5 C5:.5x3 | >D5:.5 D5:.5x3 >D5:.5 D5:.5x3 | mf C5:.5x4 A4:.5x2 F4:.5x2 | f C4 R C3+C4 R | F4
      Rx2 C4 | F4 Rx2 C4 | F4 D5:.5 F5:.5 Bb4:.5 D5:.5 G4:.5 Bb4:.5 | E4 F4 Bb3 C4 | F3 R:3` },
    { on: 'cello', gain: 0.8, keys: true, line: `R:4 | f D4 A3 p F3 D3 | D3:.5x8 | D3:.5x4 f D3:.5x4 | p E3:.5x4 f E3:.5x4 | p F3:.5x4 f F3:.5x4 | >G3:.5 p G3:.5x3 >A3:.5 A3:.5x3 | Bb3:.5x2 F#3:.5x2
      G3:.5 mf G3:.5x3 | p G3:.5x6 G#3:.5x2 | A3 f A3 G#3 G3 | >F3:.5 p F3:.5x7 | F3:.5x8 | F3:.5x8 | mf F3:.5x8 | p E3:.5x8 | mf Eb3:.5x8 | p D3 R
      R:2 | >D4:.5 D4:.5x3 >C4:.5 C4:.5x3 | B3:.5x8 | C4:.5 >C4:.5 B3:.5 C4:.5 B3:.5 C4:.5 Bb3:.5 G3:.5 | A3:.5 C4:.5 A3:.5 F3:.5 E3:.5 G3:.5 E3:.5
      C3:.5 | F3:.5 >C4:.5 B3:.5 C4:.5 B3:.5 C4:.5 Bb3:.5 G3:.5 | A3:.5 C4:.5 A3:.5 F3:.5 E3:.5 G3:.5 E3:.5 C3:.5 | F3:.5 F4:.5x7 | E4:2 R:2 | R:.5
      D4:.5x7 | C4:2 R:2 | R:.5 Bb3:.5x7 | A3 R E4 R | F4 R R:2 | R:4 | R:2 >D4:.5 D4:.5x3 | >Bb3:.5 Bb3:.5x3 >G3:.5 G3:.5x3 | >C4:.5 C4:.5x3 C3:.5x4
      | F3:.5 F4:.5x7 | E4:2 R:2 | R:.5 D4:.5x7 | C4:2 R:2 | R:.5 Bb3:.5x7 | A3 R E4 R | F4 R R:2 | R:4 | R:2 >A3:.5 A3:.5x3 | >Bb3:.5 Bb3:.5x3 >B3:.5
      B3:.5x3 | mf C4:.5x4 A3:.5x2 F3:.5x2 | f C3 R C3 R | F3 Rx2 C3 | F3 Rx2 C3 | F3 D4:.5 F4:.5 Bb3:.5 D4:.5 G3:.5 Bb3:.5 | E3 F3 Bb2 C3 | F2 R:3` },
    { on: 'contrabass', gain: 0.8, line: `R:4 | f D3 A2 p F2 D2 | D2:.5x8 | D2:.5x4 f D2:.5x4 | p E2:.5x4 f E2:.5x4 | p F2:.5x4 f F2:.5x4 | >G2:.5 p G2:.5x3 >A2:.5 A2:.5x3 | Bb2:.5x2 F#2:.5x2
      G2:.5 mf G2:.5x3 | p G2:.5x6 G#2:.5x2 | A2 f A2 G#2 G2 | >F2:.5 p F2:.5x7 | F2:.5x8 | F2:.5x8 | mf F2:.5x8 | p E2:.5x8 | mf Eb2:.5x8 | p D2 R
      R:2 | >D3:.5 D3:.5x3 >C3:.5 C3:.5x3 | B2:.5x8 | C3:.5 >C3:.5 B2:.5 C3:.5 B2:.5 C3:.5 Bb2:.5 G2:.5 | A2:.5 C3:.5 A2:.5 F2:.5 E2:.5 G2:.5 E2:.5
      C2:.5 | F2:.5 >C3:.5 B2:.5 C3:.5 B2:.5 C3:.5 Bb2:.5 G2:.5 | A2:.5 C3:.5 A2:.5 F2:.5 E2:.5 G2:.5 E2:.5 C2:.5 | F2 R R:2 | R:4 | R:4 | R:4 | R:4 |
      R:4 | R:4 | R:4 | R:2 >D3:.5 D3:.5x3 | >Bb2:.5 Bb2:.5x3 >G2:.5 G2:.5x3 | >C3:.5 C3:.5x3 C2:.5x4 | F2 R R:2 | R:4 | R:4 | R:4 | R:4 | R:4 | R:4 |
      R:4 | R:2 >A2:.5 A2:.5x3 | >Bb2:.5 Bb2:.5x3 >B2:.5 B2:.5x3 | mf C3:.5x4 A2:.5x2 F2:.5x2 | f C2 R C2 R | F2 Rx2 C2 | F2 Rx2 C2 | F2 D3:.5 F3:.5
      Bb2:.5 D3:.5 G2:.5 Bb2:.5 | E2 F2 Bb1 C2 | F1 R:3` },
  ],
};

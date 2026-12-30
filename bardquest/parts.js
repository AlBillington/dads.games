// Splits a song into parts for two to four singers: written harmony where a song has it,
// a round where the song is one, and otherwise simple harmony built from the chords.
import { compile, keyAlter } from './songs.js';
import { addWords } from './vocals.js';
import { chordsOf } from './piano.js';

const LETTERS = 'CDEFGAB', SEMIS = [0, 2, 4, 5, 7, 9, 11];
const NAMES = { 2: ['Melody', 'Harmony'], 3: ['Melody', 'Middle', 'Low'], 4: ['Soprano', 'Alto', 'Tenor', 'Bass'] };

// Write a pitch the way the key would: scale notes first, then a raised note.
function spell(midi, sharps) {
  for (const extra of [0, 1, -1]) for (let li = 0; li < 7; li++) {
    const alter = keyAlter(LETTERS[li], sharps) + extra, octave = (midi - SEMIS[li] - alter) / 12 - 1;
    if (Math.abs(alter) <= 1 && Number.isInteger(octave)) return LETTERS[li] + (alter > 0 ? '#' : alter < 0 ? 'b' : '') + octave;
  }
}

const barTexts = (song, pitchOf) => song.bars.slice(1).map((end, b) =>
  [...song.notes.map((n, i) => ({ ...n, i })), ...song.rests].filter(x => x.beat >= song.bars[b] && x.beat < end)
    .sort((x, y) => x.beat - y.beat)
    .map(x => (x.midi === undefined ? 'R' : spell(pitchOf(x, x.i), song.sharps)) + ':' + x.beats).join(' '));

function part(song, name, bars, words) {
  const made = compile({ ...song.raw, sharps: song.sharps, text: bars.join(' | '), words: words.join(' | '), chords: '', harmony: undefined });
  return { name, song: made.words.replace(/[|\s]/g, '') ? addWords(made) : made };
}

/** Lines under the tune, moving as little as possible between chord notes. */
function harmonyLines(song, count) {
  const chords = chordsOf(song), lines = Array.from({ length: count - 1 }, () => []);
  song.notes.forEach((n, i) => {
    const chord = chords.findLast(c => c.beat <= n.beat + 1e-6);
    let above = n.midi;
    lines.forEach((line, k) => {
      const isBass = count === 4 && k === 2;
      const options = [];
      for (let m = above - 3; m >= above - (isBass ? 19 : 9); m--) {
        if (isBass ? m % 12 === chord.bass : chord.tones.includes(m % 12)) options.push(m);
      }
      const want = line[i - 1] ?? above - (isBass ? 9 : 4);
      above = options.length ? options.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a)) : above - 4;
      line.push(above);
    });
  });
  return lines;
}

/** `song` is already in its final key. Returns { parts: [{ name, song }], backing } or null. */
export function makeParts(song, count, octaves = []) {
  const words = song.words ? song.words.split('|').map(w => w.trim()) : song.bars.slice(1).map(() => '');
  const bars = barTexts(song, n => n.midi), round = song.raw.round;
  let parts, backing = song;
  if (round) {
    // Each singer starts a phrase after the last, and sings it twice through.
    const quiet = Array(round.bars).fill(`R:${song.beatsPerBar}`), hush = Array(round.bars).fill('');
    const lay = (tune, gap, k) => [...Array(k).fill(gap).flat(), ...tune, ...tune, ...Array(count - 1 - k).fill(gap).flat()];
    parts = Array.from({ length: count }, (_, k) => part(song, `Singer ${k + 1}`, lay(bars, quiet, k), lay(words, hush, k)));
    const { totalBeats, bars: marks } = parts[0].song;
    backing = { ...song, totalBeats, bars: marks, chords: Array(marks.length - 1).fill(round.chords).join(' | ') };
  } else if (count === 2 && song.raw.harmony) {
    const low = compile({ ...song.raw, text: song.raw.harmony }, song.sharps);
    parts = [part(song, NAMES[2][0], bars, words), part(low, NAMES[2][1], barTexts(low, n => n.midi), words)];
  } else if (song.chords) {
    parts = [song.notes.map(n => n.midi), ...harmonyLines(song, count)].map((line, k) =>
      part(song, NAMES[count][k], barTexts(song, (_, i) => line[i]), words));
  } else return null;
  parts.forEach((p, k) => {
    if (octaves[k]) p.song = part(p.song, p.name, barTexts(p.song, n => n.midi + 12 * octaves[k]), p.song.words.split('|').map(w => w.trim())).song;
  });
  return { parts, backing };
}

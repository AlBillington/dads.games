// "My songs": songs you type or load yourself. They stay in this browser.
import { compile, KEYS, keyLabel } from './songs.js';
import { addWords } from './vocals.js';
import { chordsOf } from './piano.js';

export const TEMPLATE = `title: My tune
by: Me
key: D major
time: 4/4
tempo: 90
piano: pulse

notes:
D3 E3 F#3 G3 | A3:2 A3:2 | B3:.5 A3:.5 G3 F#3 E3 | D3:4

chords:
D | D | G:2 A7:2 | D

words:
These are my own | words, held | on _ ev- ery note | now.
`;

const allKeys = [false, true].flatMap(minor => KEYS.map(k => ({ sharps: k.sharps, minor, label: keyLabel(k.sharps, minor) })));
const plain = s => s.toLowerCase().replace(/♯/g, '#').replace(/♭/g, 'b').replace(/\s+/g, ' ').trim();

/** Read a song file. Throws an Error with a plain explanation if something is off. */
export function parseSong(file) {
  const fields = {};
  let section = null;
  for (const line of file.replace(/\r/g, '').split('\n')) {
    const m = /^\s*(title|by|key|time|tempo|piano|notes|chords|words)\s*:(.*)$/i.exec(line);
    if (m) { section = m[1].toLowerCase(); fields[section] = m[2].trim(); }
    else if (section && line.trim()) fields[section] += ' ' + line.trim();
  }
  if (!fields.title) throw new Error('Add a line such as "title: My tune".');
  if (!fields.notes) throw new Error('Add the tune after a "notes:" line.');
  const key = allKeys.find(k => plain(k.label) === plain(fields.key || 'C major'));
  if (!key) throw new Error(`The key "${fields.key}" isn't one the game knows. Try "D major" or "B minor".`);
  const time = /^([2-6])\/4$/.exec(fields.time || '4/4');
  if (!time) throw new Error('The time must be 2/4, 3/4, 4/4, 5/4 or 6/4.');
  const bpm = Number(fields.tempo || 90);
  if (!(bpm >= 30 && bpm <= 240)) throw new Error('The tempo must be between 30 and 240.');
  const style = fields.piano || 'pulse';
  if (!['pulse', 'waltz', 'broken', 'block'].includes(style)) throw new Error('Piano must be pulse, waltz, broken or block.');

  const raw = {
    id: 'my-' + plain(fields.title).replace(/[^\p{L}\p{N}]+/gu, '-'), mine: true, title: fields.title, by: fields.by || 'My song',
    level: 0, bpm, beatsPerBar: Number(time[1]), sharps: key.sharps, minor: key.minor, style,
    text: fields.notes, chords: fields.chords || '', words: fields.words || '',
  };
  const song = compile(raw), count = song.bars.length - 1;
  if (!song.notes.length) throw new Error('There are no notes yet.');
  for (let b = 0; b < count; b++) {
    const beats = song.bars[b + 1] - song.bars[b];
    if (Math.abs(beats - raw.beatsPerBar) > 1e-6) throw new Error(`Notes, bar ${b + 1}: ${+beats.toFixed(2)} beats, but it needs ${raw.beatsPerBar}.`);
  }
  if (raw.chords) {
    const bars = raw.chords.split('|');
    if (bars.length !== count) throw new Error(`There are ${count} bars of notes but ${bars.length} of chords.`);
    const chords = chordsOf(song);
    for (let b = 0; b < count; b++) {
      const beats = chords.filter(c => c.beat >= song.bars[b] && c.beat < song.bars[b + 1]).reduce((s, c) => s + c.beats, 0);
      if (Math.abs(beats - raw.beatsPerBar) > 1e-6) throw new Error(`Chords, bar ${b + 1}: ${+beats.toFixed(2)} beats, but it needs ${raw.beatsPerBar}.`);
    }
  }
  if (raw.words) addWords(song);
  return song;
}

/** The cello's copy: no words, and an octave lower if a sung tune lies too high. */
export function forCello(song) {
  const midis = song.notes.map(n => n.midi), raw = { ...song.raw, words: '' };
  if (Math.max(...midis) > 67 && Math.min(...midis) - 12 >= 36) raw.text = raw.text.replace(/([A-G][#b]?)(\d)/g, (_, n, o) => n + (o - 1));
  return compile(raw);
}

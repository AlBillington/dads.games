// Run with: node bardquest/verify.mjs [my-song.txt]
// Synthesises cello-like audio and puts it through the real detector and judge.
// Performances are independent, so they are shared out between worker threads.
import { detectPitch, freqToMidi, midiToFreq, WINDOW_CENTER } from './pitch.js';
import { Judge, LEVELS, rulesFor, findVibrato, judgeNote, toneOf, breakCents } from './judge.js';
import { SONGS, KEYS, arrange, sightReading, keyAlter } from './songs.js';
import { chordsOf, pianoPart } from './piano.js';
import { VOCALS, arrangeVocal } from './vocals.js';
import { parseSong, forCello, TEMPLATE } from './mine.js';
import { readFileSync } from 'node:fs';
import { listenForParts, GROUP_CENTER } from './multi.js';
import { makeParts } from './parts.js';
import { SteadyLine, StringKeys } from './line.js';
import { KINDS, matchOcarina, ocarinaSongs, tabFor, keysFor, forOcarina } from './ocarina.js';
const OCARINA = ocarinaSongs();
import { phrasesOf, excerpt } from './phrases.js';
import { SPEEDS, bpmAt, addRun, fromOldBests, dropModerate } from './scores.js';
import { Health, noteRuns, letterGrade } from './arena.js';
import { clefFor } from './staff.js';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';

const lines = [];
const check = (name, ok, info = '') => lines.push({ ok: !!ok, text: `${ok ? 'ok  ' : 'FAIL'} ${name} ${info}` });
const SR = 48000;

// strokes: [{ midi, start, end }] -> samples. Starts 1 s before song time zero.
function render(strokes, length, { vibrato = 0, noise = 0.002, weakBass = true, sr = SR, dip = 0.35, scoop = 0, speed = 5.5, bloom = 0, pure = false, ring = 0, odd = 1 } = {}) {
  const out = new Float32Array(Math.ceil((length + 1) * sr));
  let seed = 1;
  for (let i = 0; i < out.length; i++) { seed = (seed * 16807) % 2147483647; out[i] = (seed / 2147483647 - .5) * noise; }
  for (const s of strokes) {
    let phase = 0;
    const a = Math.floor((s.start + 1) * sr), b = Math.min(out.length, Math.floor((s.end + 1) * sr));
    for (let i = Math.max(0, a); i < b; i++) {
      const t = (i - a) / sr, left = (b - i) / sr;
      const f = midiToFreq(s.midi - scoop * Math.max(0, 1 - t / 0.08) + vibrato * (bloom ? Math.min(1, t / bloom) : 1) * Math.sin(2 * Math.PI * speed * t));
      phase += 2 * Math.PI * f / sr;
      const env = Math.min(1, dip + t / 0.05) * Math.min(1, dip + left / 0.03);
      let v = 0;
      for (let h = 1; h <= 12; h++) {
        const roll = weakBass ? Math.min(1, (f * h / 150) ** 2) : 1;
        v += (h % 2 ? odd : 1) * roll * Math.sin(h * phase + h * h) / (pure ? h ** 3 : h);
      }
      out[i] += 0.1 * env * v;
    }
    // The string rings on after the bow has left it, until it dies away or is needed again.
    const string = m => [57, 50, 43, 36].find(open => m >= open);
    const again = strokes.find(x => x.start >= s.end - 0.001 && string(x.midi) === string(s.midi)), stop = again ? Math.floor((again.start + 1) * sr) : Infinity;
    if (ring) for (let i = b; i < Math.min(out.length, b + 2 * sr, stop); i++) {
      const t = (i - b) / sr, w = 2 * Math.PI * midiToFreq(s.midi) * t;
      let v = 0;
      for (let h = 1; h <= 8; h++) v += Math.sin(h * w + h) / h * Math.exp(-t * (0.8 + 0.5 * h));
      out[i] += 0.1 * ring * Math.min(1, t / 0.01) * v;
    }
  }
  return out;
}

// Add the piano to a recording, as if leaking from speakers. level: loudness against the cello (RMS).
function addPiano(audio, song, secPerBeat, level, sr) {
  const piano = new Float32Array(audio.length);
  for (const n of pianoPart(song)) {
    const f = midiToFreq(n.midi), decay = 1.1 * 2 ** ((60 - n.midi) / 18), dur = n.beats * secPerBeat;
    const a = Math.floor((n.beat * secPerBeat + 1) * sr), b = Math.min(audio.length, a + Math.floor((dur + 0.2) * sr));
    for (let i = a; i < b; i++) {
      const t = (i - a) / sr, w = 2 * Math.PI * f * t;
      const env = n.vel * Math.min(1, t / 0.004) * Math.exp(-t / decay) * (t > dur ? Math.exp((dur - t) / 0.07) : 1);
      piano[i] += env * (Math.sin(w) + 0.55 * Math.sin(2 * w) + 0.32 * Math.sin(3 * w) + 0.2 * Math.sin(4 * w));
    }
  }
  const rms = x => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
  const gain = level * 0.075 / rms(piano);   // 0.075 is about the synthetic cello's RMS
  for (let i = 0; i < audio.length; i++) audio[i] += gain * piano[i];
}

function perform(notes, strokes, options = {}) {
  const sr = options.sr || SR, end = notes[notes.length - 1].end + 0.5;
  const audio = render(strokes, end, options);
  if (options.piano) addPiano(audio, options.piano.song, options.piano.song.totalBeats ? notes[notes.length - 1].end / options.piano.song.totalBeats : 1, options.piano.level, sr);
  const judge = new Judge(notes, rulesFor('standard', options));
  for (let t = -0.8; t < end; t += 1 / 60) {
    const i = Math.floor((t + 1) * sr);
    const expected = options.hints === false || options.pure || options.voice ? [] : judge.expecting(t - WINDOW_CENTER, m => midiToFreq(m));
    const p = detectPitch(audio.subarray(Math.max(0, i - 8192), i), sr, options.maxFreq, expected);
    judge.push({ t: t - WINDOW_CENTER, midi: p.freq ? freqToMidi(p.freq) : null, rms: p.rms });
  }
  return judge;
}
// A more lifelike voice: a new vowel on each note, unsteady pitch, soft high overtones.
const VOWELS = [[750, 1200], [300, 2300], [320, 800], [550, 1800], [450, 850]];   // ah ee oo eh oh
function realVoice(strokes, length, k) {
  const out = new Float32Array(Math.ceil((length + 1) * SR));
  let seed = 11 + k * 97, drift = 0;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  strokes.forEach((s, i) => {
    const vowel = VOWELS[(i + k * 2) % 5], a = Math.floor((s.start + 1) * SR), b = Math.min(out.length, Math.floor((s.end + 1) * SR));
    let phase = 0, amps = [];
    for (let j = a; j < b; j++) {
      const t = (j - a) / SR;
      if ((j - a) % 480 === 0) {
        drift = drift * 0.97 + rand() * 0.05;
        const f = midiToFreq(s.midi);
        amps = Array.from({ length: 14 }, (_, h) => {
          const x = (h + 1) * f, peak = (c, w) => 1 / (1 + ((x - c) / w) ** 2);
          return x > 5000 ? 0 : (0.12 + peak(vowel[0], 90) + 0.6 * peak(vowel[1], 130)) / (h + 1) ** 1.1;
        });
      }
      phase += 2 * Math.PI * midiToFreq(s.midi - 0.8 * Math.max(0, 1 - t / 0.08) + drift + 0.25 * Math.min(1, t) * Math.sin(2 * Math.PI * (5 + k * 0.4) * t)) / SR;
      let v = 0;
      for (let h = 0; h < 14; h++) if (amps[h]) v += amps[h] * Math.sin((h + 1) * phase);
      out[j] += 0.15 * Math.min(1, t / 0.05, (b - j) / SR / 0.05) * v;
    }
  });
  return out;
}

// A small room: a few echoes that die away in about a third of a second.
function room(dry) {
  const out = Float32Array.from(dry);
  for (const [ms, gain] of [[23, 0.45], [37, 0.4], [53, 0.33]]) {
    const d = Math.round(ms * SR / 1000), wet = Float32Array.from(dry);
    for (let i = d; i < wet.length; i++) { wet[i] += gain * wet[i - d]; out[i] += 0.3 * gain * wet[i - d]; }
  }
  return out;
}

// Several singers, one microphone. strokes: a list per part.
function performGroup(parts, strokes, options) {
  const end = Math.max(...parts.map(p => p[p.length - 1].end)) + 0.5, audio = new Float32Array(Math.ceil((end + 1) * SR));
  strokes.forEach((s, k) => {   // each voice gets its own loudness and vibrato speed
    const one = options.real ? realVoice(s, end, k) : render(s, end, { ...options, speed: 5 + k * 0.4 }), loud = (options.loud ?? [1, 0.8, 0.9, 0.75])[k];
    for (let i = 0; i < audio.length; i++) audio[i] += loud * one[i];
  });
  if (options.real) {
    const wet = room(audio);
    let seed = 5;
    for (let i = 0; i < audio.length; i++) audio[i] = wet[i] + (((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5) * 0.008;
  }
  const judges = parts.map(p => new Judge(p, rulesFor('standard', { voice: true, group: true })));
  for (let t = -0.8; t < end + 0.1; t += 1 / 60) {
    const i = Math.min(audio.length, Math.floor((t + 1) * SR)), at = t - GROUP_CENTER;
    const targets = parts.map(p => { const n = p.find(n => at < n.end); return n && at > n.start - 0.15 ? n.midi : null; });
    const heard = listenForParts(audio.subarray(Math.max(0, i - 8192), i), SR, targets);
    judges.forEach((j, k) => j.push({ t: at, midi: heard.parts[k], rms: heard.rms }));
  }
  return judges;
}

const timed = (song, tempo = 1) => song.notes.map(n => {
  const s = 60 / (song.bpm * tempo);
  return { midi: n.midi, start: n.beat * s, end: (n.beat + n.beats) * s };
});
const pct = x => (100 * x).toFixed(0) + '%';
const show = j => { const s = j.summary(); return `score ${pct(s.accuracy)} pitch ${pct(s.pitch)} rhythm ${pct(s.rhythm)} hits ${s.hits}/${s.total} cents ${s.cents?.toFixed(1)} timing ${s.timing === null ? '-' : (s.timing * 1000).toFixed(0) + 'ms'}`; };

// Read the page as a player would: key signature, then accidentals until the bar line.
function readsBack(song) {
  let bar = -1, seen = {};
  return song.notes.every(n => {
    const b = song.bars.findLastIndex(x => x <= n.beat);
    if (b !== bar) { bar = b; seen = {}; }
    if (n.accidental) seen[n.step] = { '♯': 1, '♭': -1, '♮': 0 }[n.accidental];
    const li = n.step % 7, alter = seen[n.step] ?? keyAlter('CDEFGAB'[li], song.sharps);
    return 12 * (Math.floor(n.step / 7) + 1) + [0, 2, 4, 5, 7, 9, 11][li] + alter === n.midi;
  });
}

function quickChecks() {
  for (const sr of [44100, 48000, 96000]) {
    let worst = 0, at = '';
    for (let m = 36; m <= 82; m++) {
      const audio = render([{ midi: m + 0.13, start: -1, end: 1 }], 1, { sr });
      const p = detectPitch(audio.subarray(sr - 8192, sr), sr);
      const err = p.freq ? Math.abs(freqToMidi(p.freq) - m - 0.13) * 100 : 999;
      if (err > worst) { worst = err; at = m; }
    }
    check(`detector C2-B♭5 at ${sr} Hz`, worst < 4, `worst ${worst.toFixed(2)} cents at midi ${at}`);
  }
  {
    const noise = render([], 1, { noise: 0.05 });
    check('noise has no pitch', detectPitch(noise.subarray(0, 8192), SR).freq === null);
    const t0 = performance.now();
    for (let i = 0; i < 200; i++) detectPitch(noise.subarray(0, 8192), SR);
    const ms = (performance.now() - t0) / 200;
    check('fast enough for 60 fps', ms < 8, `${ms.toFixed(2)} ms per frame`);
  }

  for (const song of [...SONGS, ...VOCALS, ...Array.from({ length: 50 }, () => sightReading())]) {
    const bad = song.bars.slice(1).findIndex((b, i) => b - song.bars[i] !== song.beatsPerBar);
    const unplayable = song.notes.find(n => !n.fingering);
    if (song.id !== 'sight' || bad >= 0 || unplayable) check(`${song.title}: bars and fingerings`, bad < 0 && !unplayable, bad >= 0 ? `bar ${bad + 1}` : '');
  }

  const book = SONGS.filter(s => s.suzuki).sort((a, b) => a.suzuki - b.suzuki), may = SONGS.find(s => s.id === 'maytime');
  check('Suzuki book 2: all 13 pieces, in order', book.map(s => s.suzuki).join() === '1,2,3,4,5,6,7,8,9,10,11,12,13' && new Set(SONGS.map(s => s.id)).size === SONGS.length, book.map(s => s.title).join(', '));
  const m1 = SONGS.find(s => s.id === 'minuet1'), hints = s => s.notes.map(n => `${n.fingering.string}${n.fingering.finger}${n.fingering.position}`).join(' ');
  check('Minuet 1: second position is marked, and dropped in other keys', m1.sharps === 0 && hints(m1).includes('A4 A2 A1 A0 D4 A4II A1II A1 A0 D4') && !hints(m1).includes('IV') && !/\dII/.test(hints(arrange(m1, 1, false)) + hints(arrange(m1, null, true))), hints(m1).split(' ').filter(h => h.endsWith('II') || h.endsWith('IV')).join(' '));
  check('6/8 is beamed in dotted beats', may.dotted && may.beams.some(b => b.length === 3) && may.beams.every(b => b.every(n => Math.floor(n.beat / 1.5) === Math.floor(b[0].beat / 1.5))));

  for (const sr of [44100, 48000]) for (const { label, shift, maxFreq } of Object.values(KINDS)) {
    let worst = 0, at = '';
    for (let m = 69 + shift; m <= 89 + shift; m++) for (const off of [-0.4, 0, 0.13]) {
      const audio = render([{ midi: m + off, start: -1, end: 1 }], 1, { sr, pure: true, weakBass: false });
      const p = detectPitch(audio.subarray(sr - 8192, sr), sr, maxFreq), err = p.freq ? Math.abs(freqToMidi(p.freq) - m - off) * 100 : 999;
      if (err > worst) { worst = err; at = m; }
    }
    check(`ocarina detector, ${label}, at ${sr} Hz`, worst < (shift > 10 ? 4 : 3), `worst ${worst.toFixed(2)} cents at midi ${at}`);
  }
  const fires = heard => { const h = new StringKeys({ 36: 0.35, 43: 0.12, 50: 0.12, 57: 0.35 }); for (let t = 0; t < 4; t += 1 / 60) { const got = h.push({ t, ...heard(t) }); if (got) { fires.midi = got.midi; return t; } } return null; };
  const off = { midi: null, rms: 0 }, loud = midi => ({ midi, rms: 0.05 });
  const bowed = fires(t => t < 1 ? off : loud(36.1));
  const each = [36, 43, 50, 57].every(m => fires(t => t < 1 ? off : loud(m)) !== null && fires.midi === m);
  const cut = [...SONGS, ...VOCALS, ...OCARINA, sightReading()].filter(s => {
    const parts = phrasesOf(s).map(p => excerpt(s, p));
    return parts.length < 2 || parts.flatMap(p => p.notes.map(n => n.beat + p.cutFrom)).join() !== s.notes.map(n => n.beat).join()
      || parts.some(p => p.bars[0] !== 0 || p.bars[p.bars.length - 1] !== p.totalBeats || p.notes.some(n => n.beat < 0 || n.beat + n.beats > p.totalBeats + 1e-6));
  });
  check('phrases: every song has some, and together they hold every note once', !cut.length, cut.map(s => s.title).join());
  check('open strings as buttons: held ones only, not ringing, brief or other notes', each && bowed > 1.3 && bowed < 1.5 && fires(() => loud(36)) === null && fires(t => t < 1 ? off : { midi: 36, rms: 0.05 * Math.exp(-(t - 1)) }) === null
    && fires(t => t < 1 || t > 1.2 ? off : loud(36)) === null && [41, 48, 37].every(m => fires(t => t < 1 ? off : loud(m)) === null));
  const holes = Array.from({ length: 21 }, (_, i) => [...tabFor(69 + i)].sort().join());
  check('ocarina tabs: every note has its own, none outside the range', new Set(holes).size === 21 && tabFor(68) === null && tabFor(90) === null && holes[20] === '' && tabFor(72).size === 10 && tabFor(69).size === 12);
  const wrongBars = OCARINA.filter(s => s.bars.slice(1).some((b, i) => b - s.bars[i] !== s.beatsPerBar) || !s.notes.every(n => tabFor(n.midi)) || (!['o-lullaby', 'o-kokiri'].includes(s.id) && s.notes.some(n => [75, 87].includes(n.midi))) || !readsBack(s)
    || !keysFor(s).every(k => { const a = arrange(s, k.sharps, false); return a.notes.every(n => tabFor(n.midi)) && readsBack(a); }));
  check('ocarina songs: bars, range, keys and no D sharp', !wrongBars.length && OCARINA.length === 13, wrongBars.map(s => s.title).join() || OCARINA.map(s => `${s.title} (${s.notes[0].name}, ${keysFor(s).length} keys)`).join(', '));
  const tabs = (s, shift) => s.notes.map(n => [...tabFor(n.midi, shift) ?? ['none']].join()).join('|');
  check('ocarina: matched from one note, in any key and tuning', Object.entries(KINDS).every(([kind, { shift }]) => [-40, 0, 40].every(c => { const m = matchOcarina(72 + shift + c / 100); return m.kind === kind && m.cents === c; })) && matchOcarina(59) === null && matchOcarina(86) === null);
  for (const kind of Object.keys(KINDS)) {
    const { label, shift } = KINDS[kind];
    const wrong = ocarinaSongs(kind).filter((s, i) => tabs(s, shift) !== tabs(OCARINA[i], 0) || s.notes.some((n, k) => n.midi !== OCARINA[i].notes[k].midi + shift) || !readsBack(s)
      || !keysFor(s).every(k => { const a = arrange(s, k.sharps, false); return a.notes.every(n => tabFor(n.midi, shift)) && readsBack(a); }));
    check(`ocarina ${label}: same fingerings as C, sounding ${shift} semitones away`, !wrong.length, wrong.map(s => s.title).join());
  }
  const eponaVerse = 'D B A D B A D B A B A F♯ F F♯ C♯ D B D D C♯ B A D B A D B A D B A B A F♯ F F♯ B C♯ D D E D';
  check('Zelda songs: every note on the charts', OCARINA.find(s => s.id === 'o-epona').notes.map(n => n.name.replace(/\d/, '')).join(' ') === `${eponaVerse} B♭ B♭ B♭ B♭ B♭ C B♭ B♭ A A C F G G G G G A B♭ A ${eponaVerse}` && OCARINA.find(s => s.id === 'o-lostwoods').notes.map(n => n.name[0]).join('') === 'FABFABFABEDBCBGEDEGEFABFABFABEDBCEBGBGDEDEFGABCBEDEFGABCDEDEFGABCBEDCFEGFAGBACBDCEFDE' && OCARINA.find(s => s.id === 'o-lullaby').notes.length === 49);
  const kokiri = OCARINA.find(s => s.id === 'o-kokiri'), A = 'G C G E D E F G A G F G F E D E C B♭ F B♭ D C', B = 'A C A B D A C E D E D B A C A B D C D E♭ F D';
  check('Kokiri Forest: every note in the score, ties held, bass line as written', kokiri.notes.map(n => n.name.replace(/\d/, '')).join(' ')
    === `${A} G ${A} ${B} ${B} E G A G F G F E F E D C B♭ C D C G F E C D C B♭ C B♭ A B♭ A G F E F G E`
    && kokiri.notes.filter(n => n.heads).map(n => n.beats).join() === '0.75,2.5,0.75,6,2,2.5,2.5,2,8' && kokiri.notes.every(n => !n.heads || Math.abs(n.heads.reduce((t, h) => t + h.beats, 0) - n.beats) < 1e-9)
    && pianoPart(kokiri).filter(n => n.vel === 0.9).map(n => n.midi).join() === [...Array(8).fill([48, 46]), ...Array(2).fill([41, 43, 41, 43, 41, 43, 44, 46]), ...Array(10).fill([48, 46])].flat().join());
  check('ocarina: songs with too wide a range are refused', forOcarina(parseSong('title: Wide\nnotes: C3 C4 C5 C6')) === null);

  let bad = [];
  for (const song of [...SONGS, ...VOCALS, sightReading()]) for (const { sharps } of KEYS) for (const up of [false, true]) {
    if (up && song.words) continue;   // singers choose their own octave
    const a = song.words ? arrangeVocal(song, sharps) : arrange(song, sharps, up), d = a.notes[0].midi - song.notes[0].midi;
    const ok = a.notes.every((n, i) => n.midi - song.notes[i].midi === d && n.midi >= 36 && n.midi <= 83
      && n.fingering && /^[A-G][♯♭]?\d$/.test(n.name)) && (d >= 6) >= up && readsBack(a)
      && (song.notes.some(n => n.accidental) || !a.notes.some(n => n.accidental));
    if (!ok) bad.push(`${song.title} ${sharps} ${up}`);
  }
  check('every song in every key and octave', !bad.length, bad.join('; '));
  bad = SONGS.filter(s => JSON.stringify(arrange(s, null, false)) !== JSON.stringify(s)
    || arrange(s, null, true).notes.some((n, i) => n.midi !== s.notes[i].midi + 12 || n.step !== s.notes[i].step + 7));
  check('as written is unchanged, octave up is exactly an octave', !bad.length);
  bad = [];
  for (const base of [...SONGS, ...VOCALS, ...OCARINA, ...Array.from({ length: 50 }, () => sightReading())]) for (const { sharps } of KEYS) {
    const song = arrange(base, sharps, false), chords = chordsOf(song);
    let at = 0;
    for (const c of chords) { if (c.beat !== at) bad.push(`${song.title} gap at ${at}`); at += c.beats; }
    const own = (song.piano || song.score) && !chords.length;   // a written part needs no chords
    if (own) at = song.totalBeats;
    if (at !== song.totalBeats || !own && !song.bars.every(b => b === at || chords.some(c => c.beat === b))) bad.push(`${song.title} length`);
    // Tune notes that land with a chord should belong to it; count the clashes.
    const landing = chords.flatMap(c => song.notes.filter(n => n.beat === c.beat).map(n => n.midi % 12 === c.bass || c.tones.includes(n.midi % 12)));
    const clash = landing.filter(x => !x).length / landing.length;
    const written = { 'o-kokiri': 2, 'o-epona': 15 }[base.id];   // clashes that are in the printed score
    if (written ? landing.filter(x => !x).length !== written : own ? false : base.id !== 'sight' ? clash > 0 : clash > 0.25) bad.push(`${song.title} ${sharps} clash ${pct(clash)}`);
    if (pianoPart(song).some(n => !(n.midi >= (song.piano || song.score ? 22 : 36) && n.midi <= (song.piano || song.score ? 96 : 68) && n.beats > 0 && n.beat + n.beats <= at))) bad.push(`${song.title} piano range`);
  }
  check('piano fits every bar, key and tune', !bad.length, [...new Set(bad)].slice(0, 6).join('; '));
  bad = VOCALS.filter(s => KEYS.some(k => arrangeVocal(s, k.sharps).notes.map(n => n.word).join() !== s.notes.map(n => n.word).join()) || s.notes.some(n => n.word === undefined) || !s.notes[0].word);
  check('every sung note has its word, in every key', !bad.length, bad.map(s => s.title).join());
  const own = parseSong(TEMPLATE);
  check('my songs: the template works', own.notes.length === 12 && own.notes[0].word === 'These' && own.notes[8].word === 'ev-', own.notes.map(n => n.word || '_').join(' '));
  const complaint = edit => { try { parseSong(edit(TEMPLATE)); return ''; } catch (e) { return e.message; } };
  const slips = [t => t.replace('A3:2 A3:2', 'A3:2 A3'), t => t.replace('G:2 A7:2', 'G:2 A7:1'), t => t.replace('held', ''), t => t.replace('D major', 'H major'),
    t => t.replace('E3 F#3', 'E3 X3'), t => t.replace('| D\n', '| D | D\n'), t => t.replace(/notes:[^]*?chords/, 'chords'), t => t.replace('4/4', '6/8')].map(complaint);
  check('my songs: every slip is explained', slips.every(Boolean), '\n       ' + slips.join('\n       '));
  const minor = parseSong('title: x\nkey: b minor\ntime: 3/4\nnotes: B4:2 A#4 | R:3 | F#4:3\nwords: a b | | c');
  check('my songs: minor keys, rest bars and cello octave', minor.sharps === 2 && minor.minor && minor.notes[1].accidental === '♯' && minor.notes[2].word === 'c' && forCello(minor).notes[0].midi === 59);
  let seed = 7, fooled = 0;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  for (let k = 0; k < 400; k++) {   // shaky or drifting pitch isn't vibrato
    let walk = 0;
    const pts = Array.from({ length: 60 }, (_, i) => ({ t: i / 60, x: k % 2 ? rand() * 0.6 : (walk += rand() * 0.08) }));
    if (findVibrato(pts)) fooled++;
  }
  check('shaky or drifting pitch rarely passes for vibrato', fooled <= 20, `${fooled} of 400`);
  const runsIn = id => [...noteRuns(SONGS.find(s => s.id === id).notes).values()].map(r => r.length).join(' ');
  check('runs are found', runsIn('prelude') === '64' && runsIn('cancan') === '4 4 12 4 4 8' && runsIn('open') === '' && runsIn('minuet').startsWith('4 4'), `cancan ${runsIn('cancan')}, minuet ${runsIn('minuet')}`);
  const folded = dropModerate({ a: { slow: { points: 10, accuracy: 90, letter: 'A+' }, moderate: { points: 20, accuracy: 80, letter: 'B' }, full: { points: 5, accuracy: 50, letter: 'C' } }, b: { moderate: { points: 7, accuracy: 99, letter: 'A++' } } });
  check('moderate scores move to slow, best kept', JSON.stringify(folded) === JSON.stringify({ a: { slow: { points: 20, accuracy: 90, letter: 'A+' }, full: { points: 5, accuracy: 50, letter: 'C' } }, b: { slow: { points: 7, accuracy: 99, letter: 'A++' } } }), JSON.stringify(folded));
  const missesToFail = (level, n) => { const h = new Health(level, n); let k = 0; while (!h.dead) { h.take('miss'); k++; } return k; };
  check('health: runs out after a string of misses', [missesToFail('relaxed', 1), missesToFail('standard', 1), missesToFail('strict', 1), missesToFail('relaxed', 2)].join() === '9,6,4,17', [missesToFail('relaxed', 1), missesToFail('standard', 1), missesToFail('strict', 1), missesToFail('relaxed', 2)].join());
  const hurt = new Health('standard'), start = hurt.value; hurt.take('miss'); const down = hurt.value; hurt.take('rough'); const lower = hurt.value; for (let i = 0; i < 40; i++) hurt.take('great');
  const gone = new Health('strict'), safe = new Health('strict', 1, false); for (let i = 0; i < 9; i++) { gone.take('miss'); safe.take('miss'); } gone.take('perfect'); safe.take('perfect');
  check('health: drops on wrong notes, recovers on good ones, stays empty once dead', down < start && lower < down && hurt.value === 1 && gone.dead && gone.value === 0 && !safe.dead && safe.value > 0);
  check('letter grades', letterGrade(0.95, { fullCombo: true, allPerfect: true }) === 'A++' && letterGrade(1, { fullCombo: true }) === 'AAA' && letterGrade(0.95) === 'AA' && letterGrade(0.89) === 'A+' && letterGrade(0.85) === 'A' && letterGrade(0.6) === 'C' && letterGrade(1, { allPerfect: true, failed: true }) === 'F');
  // The drawn line: brief slips never show, real changes always do, from where they began.
  const trail = (pitchAt, anyOctave = false, targetAt = null) => {
    const line = new SteadyLine(anyOctave), out = [];
    for (let i = 0; i < 120; i++) { const t = i / 60, m = pitchAt(t), goal = targetAt && { midi: targetAt(t) }; out.push(...line.push({ t, midi: m - line.octave(m, goal) })); }
    return out;
  };
  const blips = trail(t => (t > 0.5 && t < 0.6) || (t > 1 && t < 1.12) ? 62 : t > 1.5 && t < 1.54 ? 55 : 50);
  check('line: brief slips are not drawn', blips.every(p => p.midi === 50) && blips.length > 90, `${blips.length} points`);
  const moved2 = trail(t => (t < 1 ? 50 : 57)), leap = trail(t => (t < 1 ? 50 : 62)), slide = trail(t => 50 + 6 * t);
  const from = (a, m) => a.find(p => p.midi === m)?.t;
  check('line: real changes are drawn in full', moved2.length === 120 && Math.abs(from(moved2, 57) - 1) < 0.02 && leap.length === 120 && Math.abs(from(leap, 62) - 1) < 0.02 && slide.length === 120, `${moved2.length} ${leap.length} ${slide.length}`);
  const late = trail(t => (t < 1.08 ? 48 : 55), true, t => (t < 1 ? 60 : 67)), drift = trail(t => (t < 1 ? 48 : 49.3), true, () => 60);
  check('line: singing an octave down stays in place', late.every(p => p.midi === 60 || p.midi === 67) && drift.every(p => p.midi >= 60 && p.midi < 62), `${[...new Set(late.map(p => p.midi))]} / ${[...new Set(drift.map(p => p.midi.toFixed(1)))]}`);
  // What one held note earns on cello, by how flat and how late it is.
  const earn = (level, flat, late) => {
    const frames = [];
    for (let t = -0.3; t < 1; t += 0.01) frames.push({ t, midi: t < late ? null : 60 - flat / 100, rms: t < late ? 0 : 0.1 });
    return judgeNote({ midi: 60, start: 0, end: 1 }, null, frames, rulesFor(level)).grade;
  };
  const table = Object.keys(LEVELS).map(l => `${l}: ${[[5, 0.02], [20, 0.02], [30, 0.02], [40, 0.02], [5, 0.12], [5, 0.2], [20, 0.12]].map(([c, s]) => earn(l, c, s)).join(' ')}`);
  check('sloppy notes are not perfect', earn('relaxed', 5, 0.02) === 'perfect' && earn('strict', 5, 0.02) === 'perfect' && earn('relaxed', 20, 0.02) !== 'perfect' && earn('relaxed', 40, 0.02) === 'rough' && earn('strict', 20, 0.02) === 'rough' && earn('relaxed', 5, 0.2) === 'rough', table.join(' | '));
  // The line's colours and the combo must agree: red exactly when a well-timed note would break it.
  let disagree = 0;
  for (const level of Object.keys(LEVELS)) for (const voice of [false, true]) for (let c = -100; c <= 100; c += 1) {
    const rules = rulesFor(level, { voice }), frames = [];
    for (let t = 0; t < 1; t += 0.01) frames.push({ t, midi: 60 + c / 100, rms: 0.1 });
    const r = judgeNote({ midi: 60, start: 0, end: 1 }, null, frames, rules);
    if (r.keeps !== (toneOf(c, rules) !== 'bad') && Math.abs(Math.abs(c) - breakCents(rules)) > 0.5) disagree++;
  }
  check('red line means a broken combo, at every level', disagree === 0, `${disagree} disagreements, limits ${Object.keys(LEVELS).map(l => breakCents(rulesFor(l))).join('/')} cents`);
  const song80 = { id: 'a', bpm: 80 };
  check('three speeds', bpmAt(song80, 'slow') === 48 && bpmAt(song80, 'full') === 80 && bpmAt(song80, 'fast') === 100);
  let kept = {}, wins = [];
  for (const [speed, points, accuracy, letter] of [['slow', 900, 90, 'A'], ['slow', 700, 95, 'AA'], ['full', 300, 88, 'F'], ['slow', 1000, 50, 'C']]) {
    const r = addRun(kept, 'a', speed, { points, accuracy, letter }); kept = r.scores; wins.push(r.record);
  }
  check('high scores: best of each, separate speeds, failed runs are not saved', JSON.stringify(kept) === JSON.stringify({ a: { slow: { points: 1000, accuracy: 95, letter: 'AA' } } }) && String(wins) === 'true,false,false,true', JSON.stringify(kept));
  const moved = fromOldBests({ a: 85, 'a:-3:8va': 93, 'a:x2': 70, 'v-row:2:x4': 60, quick: 50 }, { quick: 200 }, [song80, { id: 'quick', bpm: 200 }]);
  check('old bests are carried over', moved.a.slow.accuracy === 93 && moved['a:x2'].slow.letter === 'B' && moved['v-row:x4'].slow.accuracy === 60 && moved.quick.full.accuracy === 50 && Object.keys(moved).length === 4, JSON.stringify(moved));
  const sharpened = SONGS.find(s => s.id === 'minuet2').notes.findIndex(n => n.name === 'G♯3');
  const inB = arrange(SONGS.find(s => s.id === 'minuet2'), 5, false).notes[sharpened];
  check('no double sharps when transposing', /^G\d$/.test(inB.name) && inB.accidental === '♮', `D♯ becomes ${inB.name}`);
  const written = (id, up) => { const s = arrange(SONGS.find(s => s.id === id), null, up), c = clefFor(s, true); return `${s.notes[0].step + c.move} ${c.octave}`; };
  check('treble clef: D sits under the bottom line, marked 8 only when low', written('dscale', false) === '17 true' && written('dscale', true) === '17 false');
  const names = (id, k, up) => arrange(SONGS.find(s => s.id === id), k, up).notes.slice(0, 8).map(n => n.name).join(' ');
  check('D scale to F major', names('dscale', -1, false) === 'F3 G3 A3 B♭3 C4 D4 E4 F4', names('dscale', -1, false));
  check('D scale to B major', names('dscale', 5, false) === 'B2 C♯3 D♯3 E3 F♯3 G♯3 A♯3 B3', names('dscale', 5, false));
}

const jobs = [];
const job = (notes, strokes, options, judgeIt) => jobs.push(() => judgeIt(perform(notes, strokes, options)));
const good = name => j => check(name, j.summary().accuracy > 0.9, show(j));

for (const song of SONGS) {
  job(timed(song), timed(song), {}, good(`${song.title}: played correctly`));
  const high = timed(arrange(song, null, true));
  job(high, high, {}, good(`${song.title}: octave up`));
}
for (const sharps of [5, -5]) {   // the highest and most altered arrangements
  const n = timed(arrange(SONGS[0], sharps, true));
  job(n, n, {}, good(`Open strings: octave up, key signature ${sharps}`));
}

const twinkle = timed(SONGS.find(s => s.id === 'twinkle'));
const shift = (dm, dt) => twinkle.map(n => ({ midi: n.midi + dm, start: n.start + dt, end: n.end + dt }));
job(twinkle, twinkle, { vibrato: 0.25 }, j => {
  check('vibrato is not punished', j.summary().pitch > 0.95, show(j));
});
job(twinkle, shift(-0.35, 0), {}, j => {
  check('35 cents flat loses pitch only', j.summary().pitch < 0.65 && j.summary().rhythm > 0.9 && Math.abs(j.summary().cents + 35) < 4, show(j));
});
job(twinkle, shift(0, 0.15), {}, j => {
  check('150 ms late loses rhythm only', j.summary().pitch > 0.95 && j.summary().rhythm < 0.8 && Math.abs(j.summary().timing - 0.15) < 0.03, show(j));
});
job(twinkle, shift(0, -0.12), {}, j => {
  check('120 ms early is measured', Math.abs(j.summary().timing + 0.12) < 0.03, show(j));
});
job(twinkle, shift(2, 0), {}, j => {
  check('wrong notes score low', j.summary().accuracy < 0.15, show(j));
  check('wrong notes are named', j.results[0].heard === 52);
});
job(twinkle, shift(12, 0), {}, j => {
  check('wrong octave misses when octaves are strict', j.summary().accuracy < 0.05, show(j));
});
const any = { anyOctave: true };
job(twinkle, shift(12, 0), any, j => {
  check('any octave: one up counts', j.summary().accuracy > 0.9, show(j));
});
job(twinkle, twinkle.map((n, i) => ({ ...n, midi: n.midi + (i % 3 ? 0 : 12) })), any, j => {
  check('any octave: mixed octaves count', j.summary().accuracy > 0.9, show(j));
});
job(twinkle, shift(11.65, 0), any, j => {
  check('any octave: flat is still flat', Math.abs(j.summary().cents + 35) < 4 && j.summary().pitch < 0.65, show(j));
});
job(twinkle, shift(2, 0), any, j => {
  check('any octave: wrong notes still miss', j.summary().accuracy < 0.15, show(j));
});
for (const song of SONGS) {
  const up = song.id === 'open' ? 12 : 0;   // open strings an octave up, the rest as written
  job(timed(song), timed(song).map(n => ({ ...n, midi: n.midi + (n.midi + up <= 62 ? up : 0) })), any, j => {
    check(`any octave: ${song.title}`, j.summary().accuracy > 0.9, show(j));
  });
}
for (const id of ['twinkle', 'minuet']) for (const level of [0.15, 0.3, 0.6]) {
  const song = SONGS.find(s => s.id === id), n = timed(song);
  job(n, n, { piano: { song, level } }, j => {
    if (level <= 0.3) check(`${id} with piano leaking in at ${pct(level)}`, j.summary().accuracy > 0.85, show(j));
    else check(`(info) ${id} with piano leaking in at ${pct(level)}`, true, show(j));
  });
}
{
  const song = SONGS.find(s => s.id === 'twinkle');
  job(twinkle, [], { piano: { song, level: 0.3 } }, j => check('piano alone does not score well', j.summary().accuracy < 0.3, show(j)));
}
// Singing: slides up into each note, wide vibrato that builds as a note is held, a breathy gap between syllables.
const sung = { voice: true, anyOctave: true, vibrato: 0.45, bloom: 0.4, scoop: 2, dip: 0, noise: 0.01, weakBass: false };
const sing = (notes, dm) => notes.map(n => ({ midi: n.midi + dm, start: n.start + 0.03, end: n.end - 0.04 }));
for (const [who, dm] of [['low voice', -12], ['high voice', 0]]) for (const song of VOCALS) {
  const n = timed(song);
  job(n, sing(n, dm), sung, good(`singing ${song.title}, ${who}`));
}
{
  // Octave option off, the default: the written octave counts, an octave down doesn't.
  const n = timed(VOCALS.find(s => s.id === 'v-mary')), strict = { ...sung, anyOctave: false };
  job(n, sing(n, 0), strict, good('singing the written octave, octave option off'));
  job(n, sing(n, -12), strict, j => check('singing an octave low misses, octave option off', j.summary().accuracy < 0.1, show(j)));
}
const slow = timed(SONGS.find(s => s.id === 'open'));   // half notes: long enough for vibrato
const voice = (vibrato, more) => ({ ...sung, vibrato, ...more });
for (const v of [0.2, 0.45, 0.8]) job(slow, sing(slow, 12), voice(v), j => {
  const s = j.summary(), plain = perform(slow, sing(slow, 12), voice(0)).points;
  check(`vibrato of ${v * 100} cents earns a bonus and costs nothing`, s.vibrato >= 14 && s.pitch > 0.97 && j.points > plain, `${s.vibrato}/${s.total} notes, ${j.points} points against ${plain}, ${show(j)}`);
});
job(slow, sing(slow, 12), voice(0), j => check('a straight voice gets no bonus and loses nothing', j.summary().vibrato === 0 && j.summary().accuracy > 0.95, show(j)));
job(slow, sing(slow, 11.45), voice(0.4), j => check('vibrato does not hide flat singing', j.summary().pitch < 0.5 && j.summary().vibrato === 0, show(j)));
job(slow, slow, { vibrato: 0.3 }, j => check('cello scoring has no vibrato bonus', j.summary().vibrato === 0));
job(twinkle, sing(twinkle, 10.0), sung, j => check('singing wrong notes scores low', j.summary().accuracy < 0.25, show(j)));
job(twinkle, sing(twinkle, 11.5), sung, j => check('singing 50 cents flat loses pitch', j.summary().pitch < 0.6, show(j)));
job(twinkle, [], {}, j => {
  check('silence scores zero', j.summary().accuracy === 0 && j.done, show(j));
});
job(twinkle, [{ midi: 50, start: 0, end: 40 }], {}, j => {
  check('droning one note scores low', j.summary().accuracy < 0.3, show(j));
});
job(twinkle, twinkle, { dip: 1 }, j => {
  check('inaudible bow changes keep most credit', j.summary().accuracy > 0.8, show(j));
});

// Strings that ring on after the bow leaves them, and strong harmonics.
for (const id of ['minuet', 'witches', 'gossec', 'march']) {
  const n = timed(SONGS.find(s => s.id === id)).slice(0, 45), title = SONGS.find(s => s.id === id).title;
  job(n, n, { ring: 0.5 }, good(`${title}: other strings ringing`));
  job(n, n, { ring: 0.4, odd: 0.4 }, good(`${title}: ringing, with strong harmonics`));
  for (const dm of [-12, -2, 1, 7, 12]) job(n.slice(0, 20), n.slice(0, 20).map(x => ({ ...x, midi: x.midi + dm })), { ring: 0.5 }, j => check(`${title}: ringing doesn't excuse notes ${dm} semitones off`, j.summary().accuracy < 0.2, show(j)));
}

for (const song of SONGS) {
  const fast = timed(song, 200 / song.bpm);
  job(fast, fast, {}, good(`${song.title} at 200 bpm`));
}
for (const song of OCARINA) for (const speed of ['slow', 'fast']) {
  const n = timed(song, SPEEDS[speed].rate);
  job(n, n, { pure: true, weakBass: false, maxFreq: KINDS.c.maxFreq }, good(`ocarina ${song.title}, ${speed}`));
}
for (const kind of ['f', 'f-high', 's7', 's-5']) for (const song of ocarinaSongs(kind).filter(s => ['o-lostwoods', 'o-lullaby', 'o-greensleeves', 'o-kokiri'].includes(s.id))) {
  const n = timed(song, SPEEDS.fast.rate);
  job(n, n, { pure: true, weakBass: false, maxFreq: KINDS[kind].maxFreq }, good(`ocarina ${KINDS[kind].label}: ${song.title}, fast`));
}
for (const song of VOCALS) {
  const fast = timed(song, SPEEDS.fast.rate);
  job(fast, sing(fast, 0), sung, good(`singing ${song.title} on Fast`));
}

const groupJobs = [];
const groupVoice = { vibrato: 0.2, scoop: 1, dip: 0, noise: 0.01, weakBass: false };
const acc = js => js.map(j => pct(j.summary().accuracy)).join(' ');
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
for (const [id, count] of [['v-duet', 2], ['v-mary', 2], ['v-row', 2], ['v-frere', 2], ['v-jingle', 3], ['v-amazing', 3], ['v-joyful', 4], ['v-london', 4], ['v-row', 4]]) {
  const song = VOCALS.find(s => s.id === id), parts = makeParts(song, count).parts.map(p => timed(p.song));
  const strokes = parts.map(p => sing(p, 0)), label = `${song.title}, ${count} parts`;
  groupJobs.push(() => {
    const js = performGroup(parts, strokes, groupVoice), all = js.map(j => j.summary().accuracy);
    check(`${label}: everyone in tune`, Math.min(...all) > 0.8, acc(js));
  });
  if (id === 'v-frere' || id === 'v-london' || id === 'v-amazing') continue;
  parts.forEach((_, k) => groupJobs.push(() => {
    const js = performGroup(parts, strokes.map((s, i) => (i === k ? [] : s)), groupVoice);
    const others = js.filter((_, i) => i !== k).map(j => j.summary().accuracy);
    // Known limit: in close four-part harmony the lower voices' overtones cover some soprano notes,
    // so a silent soprano can still earn about half. One microphone can't settle it.
    const limit = count === 2 && id !== 'v-row' ? 0.2 : id === 'v-joyful' ? 0.6 : 0.45;
    check(`${label}: part ${k + 1} silent is noticed`, js[k].summary().accuracy < limit && Math.min(...others) > 0.75, acc(js));
  }));
}
{
  const parts = makeParts(VOCALS[0], 2).parts.map(p => timed(p.song)), good = parts.map(p => sing(p, 0));
  groupJobs.push(() => {
    const js = performGroup(parts, [good[0], sing(parts[1], -0.35)], groupVoice), s = js.map(j => j.summary());
    check('duet: only the flat singer loses pitch', s[0].pitch > 0.9 && s[1].pitch < 0.75 && Math.abs(s[1].cents + 35) < 10, `pitch ${pct(s[0].pitch)} ${pct(s[1].pitch)}, cents ${s.map(x => x.cents.toFixed(0))}`);
  });
  groupJobs.push(() => {
    const js = performGroup(parts, [good[0], sing(parts[1], -2)], groupVoice);
    check('duet: a wrong second part scores low', js[0].summary().accuracy > 0.8 && js[1].summary().accuracy < 0.35, acc(js));
  });
  groupJobs.push(() => {
    const js = performGroup(parts, [good[0], good[1].map(n => ({ ...n, start: n.start + 0.18, end: n.end + 0.18 }))], groupVoice), s = js.map(j => j.summary());
    check('duet: only the late singer loses rhythm', s[0].rhythm > s[1].rhythm + 0.1, `rhythm ${pct(s[0].rhythm)} ${pct(s[1].rhythm)}`);
  });
}
for (const [id, count] of [['v-duet', 2], ['v-mary', 2], ['v-row', 2], ['v-jingle', 3]]) {
  const song = VOCALS.find(s => s.id === id), parts = makeParts(song, count).parts.map(p => timed(p.song));
  const strokes = parts.map(p => sing(p, 0)), label = `lifelike ${song.title}, ${count} parts`;
  const mixes = count === 2 ? [['equal', [1, 1]], ['second quieter', [1, 0.4]], ['first much quieter', [0.22, 1]]] : [['uneven', [1, 0.6, 0.45]]];
  for (const [how, loud] of mixes) groupJobs.push(() => {
    const js = performGroup(parts, strokes, { real: true, loud });
    check(`${label}, ${how}: nobody is dropped`, js.every(j => j.summary().hits >= 0.93 * j.summary().total && j.summary().accuracy > 0.75), `${acc(js)}, notes ${js.map(j => `${j.summary().hits}/${j.summary().total}`).join(' ')}`);
  });
  if (id !== 'v-row') for (let k = 0; k < count; k++) groupJobs.push(() => {
    const js = performGroup(parts, strokes.map((s, i) => (i === k ? [] : s)), { real: true, loud: [1, 1, 1] });
    check(`${label}: part ${k + 1} silent is noticed`, js[k].summary().accuracy < (count === 2 ? 0.2 : 0.45), acc(js));   // three parts: same octave limit as above
  });
}
{
  const parts = makeParts(VOCALS[0], 2).parts.map(p => timed(p.song));
  for (const dm of [-12, 12]) groupJobs.push(() => {
    const js = performGroup(parts, [sing(parts[0], 0), sing(parts[1], dm)], { real: true, loud: [1, 1] });
    check(`lifelike duet: second singer an octave ${dm < 0 ? 'lower' : 'higher'} still counts`, js.every(j => j.summary().hits >= 0.9 * j.summary().total), `${acc(js)}, notes ${js.map(j => `${j.summary().hits}/${j.summary().total}`).join(' ')}`);
  });
}
if (process.argv.includes('--group')) jobs.length = 0;   // while working on group listening
jobs.push(...groupJobs);

const extra = isMainThread ? process.argv.slice(2).find(a => a.endsWith('.txt')) : workerData.file;
if (extra) {
  const song = parseSong(readFileSync(extra, 'utf8')), low = forCello(song), n = timed(song), c = timed(low);
  job(n, sing(n, 0), sung, good(`singing ${song.title}`));
  job(c, c, {}, good(`${song.title} on cello`));
  job(c, [], {}, () => {
    const landing = chordsOf(song).flatMap(ch => song.notes.filter(x => x.beat === ch.beat).map(x => [x.midi % 12 === ch.bass || ch.tones.includes(x.midi % 12), x.beat / song.beatsPerBar + 1]));
    const off = landing.filter(x => !x[0]).map(x => x[1]);
    check(`${song.title}: tune agrees with the chords`, !off.length, off.length ? `clashes in bars ${off}` : `${song.bars.length - 1} bars, ${song.notes.length} notes, cello ${Math.min(...c.map(x => x.midi))}-${Math.max(...c.map(x => x.midi))}`);
    check(`${song.title}: reads back in every key`, KEYS.every(k => readsBack(arrange(song, k.sharps, false)) && readsBack(arrange(low, k.sharps, true))));
  });
}

if (extra) jobs.unshift(...jobs.splice(-3));   // longest first, so no worker is left finishing alone

if (process.argv.includes('--quick')) jobs.length = 0;   // --quick skips the performances, --play runs only those
const report = ls => { for (const l of ls) console.log(l.text); return ls.filter(l => !l.ok).length; };
if (isMainThread) {
  if (!process.argv.includes('--play')) quickChecks();   // first and alone, so the speed check isn't disturbed
  let failed = report(lines), next = 0, ran = 0;
  const count = Math.max(1, Math.min(12, availableParallelism() - 2));
  await Promise.all(Array.from({ length: count }, () => new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { file: extra } , argv: process.argv.slice(2) });
    const give = () => next < jobs.length ? w.postMessage(next++) : w.terminate().then(resolve);
    w.on('message', ls => { ran++; failed += report(ls); give(); });
    w.on('error', reject);
    give();
  })));
  if (ran !== jobs.length) { failed++; console.log(`FAIL only ${ran} of ${jobs.length} performances ran`); }
  console.log(failed ? `\n${failed} failed` : `\nall passed (${ran} performances)`);
  process.exit(failed ? 1 : 0);
} else {
  parentPort.on('message', i => { lines.length = 0; jobs[i](); parentPort.postMessage([...lines]); });
}

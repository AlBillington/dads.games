// Piano accompaniment: turns a song's chords into notes, and plays them.
import { midiToFreq } from './pitch.js';

const ROOTS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const QUALITIES = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], aug: [0, 4, 8], m7b5: [0, 3, 6, 10] };
const into = (pc, low) => low + ((pc - low) % 12 + 12) % 12;   // pitch class -> first match at or above `low`

/** Chords as [{ beat, beats, bass, tones }] (pitch classes), moved to the song's key. */
export function chordsOf(song) {
  if (!song.chords) return [];
  return song.chords.split('|').flatMap((bar, b) => {
    const tokens = bar.trim().split(/\s+/);
    let beat = song.bars[b];
    return tokens.map(token => {
      const m = /^([A-G])([#b]?)(m7b5|aug|m|7)?(?:\/([A-G])(#?))?(?::([\d.]+))?$/.exec(token);
      if (!m) throw new Error(`Bad chord "${token}" in ${song.title}`);
      const root = (ROOTS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + song.semis + 144) % 12;
      const bass = m[4] ? (ROOTS[m[4]] + (m[5] ? 1 : 0) + song.semis + 144) % 12 : root;   // D7/G: G in the bass
      const beats = m[6] ? Number(m[6]) : song.beatsPerBar / tokens.length;
      const chord = { beat, beats, bass, tones: QUALITIES[m[3] || ''].map(i => (root + i) % 12) };
      beat += beats;
      return chord;
    });
  });
}

/** An accompaniment written out note by note: `piano` is a list of lines, each in bars like the tune, with
 *  `+` joining the notes of a chord. A note may ring past its bar. Moved to the song's key, but it stays put
 *  when the tune goes up an octave. */
function writtenPart(song) {
  const shift = ((song.semis + 6) % 12 + 12) % 12 - 6, out = [];
  for (const line of song.piano) line.split('|').forEach((bar, b) => {
    let beat = song.bars[b];
    for (const token of bar.trim().split(/\s+/)) {
      const m = /^(R|[A-G][#b]?\d(?:\+[A-G][#b]?\d)*)(?::([\d.]+)(?:\/(\d))?)?$/.exec(token);
      if (!m) throw new Error(`Bad piano note "${token}" in ${song.title}`);
      const beats = m[2] ? Number(m[2]) / Number(m[3] || 1) : 1, names = m[1] === 'R' ? [] : m[1].split('+');
      for (const name of names) {
        const midi = 12 * (Number(name.at(-1)) + 1) + ROOTS[name[0]] + (name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0) + shift;
        // The bass and the first beat of each bar lead; full chords are played lighter.
        const touch = 0.5 + (midi < 55 ? 0.12 : 0) + (beat === song.bars[b] ? 0.12 : 0);
        out.push({ beat, beats, midi, vel: touch * [1, 1, 0.92, 0.84][Math.min(3, names.length)] });
      }
      beat += beats;
    }
  });
  return out.sort((a, b) => a.beat - b.beat);
}

/** A full orchestral score: `score` lists each player's line as { on, gain, keys, line }, in the notation aria.js
 *  explains. Returns [{ beat, beats, midi, vel, on }]. With `keys`, a pianist plays the strings' notes instead. */
export function scorePart(song, keys = false) {
  const shift = ((song.semis + 6) % 12 + 12) % 12 - 6, out = [], struck = new Set();
  for (const part of song.score) {
    if (keys && !part.keys) continue;
    const last = new Map();
    let loud = 0.6;
    part.line.split('|').forEach((bar, b) => {
      let beat = song.bars[b];
      for (const token of bar.trim().split(/\s+/)) {
        if (token in LOUDNESS) { loud = LOUDNESS[token]; continue; }
        const m = /^(>?)(R|[A-G][#b]?\d(?:\+[A-G][#b]?\d)*)(?::([\d.]+)(?:\/(\d))?)?(?:x(\d+))?$/.exec(token);
        if (!m) throw new Error(`Bad note "${token}" in ${song.title}`);
        const beats = m[3] ? Number(m[3]) / Number(m[4] || 1) : 1, names = m[2] === 'R' ? [] : m[2].split('+');
        for (let i = 0; i < Number(m[5] || 1); i++, beat += beats) for (const name of names) {
          const midi = 12 * (Number(name.at(-1)) + 1) + ROOTS[name[0]] + (name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0) + shift;
          const vel = Math.min(0.9, loud + (m[1] ? 0.16 : 0)), before = last.get(midi);
          if (!keys) { out.push({ beat, beats, midi, vel: vel * part.gain, on: part.on }); continue; }
          // Hands can't repeat a note as fast as a bow, so two sixteenths become one eighth, and a shared note is struck once.
          if (beats < 0.3 && before && before.beats < 0.3 && Math.abs(before.beat + before.beats - beat) < 1e-6) { before.beats += beats; continue; }
          if (struck.has(`${beat} ${midi}`)) continue;
          struck.add(`${beat} ${midi}`);
          const note = { beat, beats, midi, vel };
          last.set(midi, note); out.push(note);
        }
      }
    });
  }
  return out.sort((a, b) => a.beat - b.beat);
}
const LOUDNESS = { p: 0.4, mf: 0.52, f: 0.68 };

/** The whole part: [{ beat, beats, midi, vel }] in time order. */
export function pianoPart(song) {
  if (song.score) return scorePart(song, true);
  if (song.piano) return writtenPart(song);
  const out = [];
  for (const c of chordsOf(song)) {
    const bass = into(c.bass, 36), fifth = into(c.tones[2], 36);
    const hand = c.tones.map(t => into(t, 57)).sort((a, b) => a - b);
    const play = (at, beats, midis, vel) => midis.forEach(midi => out.push({ beat: c.beat + at, beats, midi, vel }));
    // Held with the pedal: notes ring on until the chord changes.
    const ring = at => Math.min(2.5, c.beats - at);
    if (song.style === 'broken' && c.beats >= 2) {
      const [low, mid, ...rest] = hand, high = rest[rest.length - 1];
      play(0, c.beats, [bass], 0.9);
      for (let i = 0; i < c.beats * 2; i++) play(i / 2, ring(i / 2), [[low, high, mid, high][i % 4]], i % 4 ? 0.4 : 0.55);
    } else if (song.style === 'pulse' && c.beats >= 2) {
      // Bass on the strong beats, chord on the weak ones.
      for (let i = 0; i < c.beats; i++) {
        if (i % 2 === 0) { play(i, ring(i), [i % 4 ? fifth : bass], i % 4 ? 0.65 : 0.8); continue; }
        play(i, ring(i), hand, 0.45);
        play(i + 0.5, ring(i + 0.5), [hand[1]], 0.3);   // a soft inner note keeps it moving
      }
    } else if (song.style === 'forest') {
      // A short bass note, as in the score, answered by the chord.
      play(0, 0.5, [into(c.bass, 41)], 0.9);
      play(1, 0.5, hand, 0.38); play(1.5, 0.5, hand.slice(1), 0.28);
    } else if (song.style === 'lilt') {   // 6/8: bass, then two light chords
      for (let i = 0; i < c.beats; i += 1.5) { play(i, 1.5, [i % 3 ? fifth : bass], 0.75); play(i + 0.5, 0.5, hand, 0.35); play(i + 1, 0.5, hand, 0.3); }
    } else if (song.style === 'waltz') {
      play(0, c.beats, [bass], 0.9);
      for (let i = 1; i < c.beats; i++) play(i, ring(i), i === 1 ? hand.slice(0, 2) : hand.slice(1), i === 1 ? 0.45 : 0.38);
      if (c.beats >= 3) play(2.5, ring(2.5), [hand[0]], 0.28);
    } else {
      play(0, c.beats, [bass], 0.85);
      play(0, c.beats, hand, 0.55);
    }
  }
  return out.sort((a, b) => a.beat - b.beat);
}

/** Pick a chord for each half bar by how well it covers the tune (D major). */
export function harmonise(notes, totalBeats) {
  const options = { D: [2, 6, 9], G: [7, 11, 2], A7: [9, 1, 4, 7], Bm: [11, 2, 6] };
  const bars = [];
  for (let bar = 0; bar < totalBeats; bar += 4) {
    const half = from => {
      if (from === 0 || bar + 4 >= totalBeats) return 'D';
      let best = 'D', top = -1;
      for (const [name, tones] of Object.entries(options)) {
        let fit = name === 'Bm' ? -0.1 : 0;
        for (const n of notes) {
          const overlap = Math.min(n.beat + n.beats, from + 2) - Math.max(n.beat, from);
          if (overlap > 0 && tones.includes(n.midi % 12)) fit += overlap + (n.beat <= from ? 0.75 : 0);
        }
        if (from === totalBeats - 6 && name === 'A7') fit += 0.6;   // lead home
        if (fit > top) { top = fit; best = name; }
      }
      return best;
    };
    bars.push(`${half(bar)}:2 ${half(bar + 2)}:2`);
  }
  return bars.join(' | ');
}

const waves = new WeakMap();
function hammerWave(ctx) {
  if (!waves.has(ctx)) {
    const imag = Float32Array.from({ length: 16 }, (_, h) => h ? [1, 0.55, 0.32, 0.2, 0.14, 0.09, 0.03, 0.05][h - 1] ?? 0.2 / h ** 1.5 : 0);
    waves.set(ctx, ctx.createPeriodicWave(new Float32Array(16), imag));
  }
  return waves.get(ctx);
}

// Recordings of a real grand: Salamander Grand Piano by Alexander Holm, CC BY 3.0.
const SOURCE = 'https://tonejs.github.io/audio/salamander/';
const RECORDED = [36, 39, 42, 45, 48, 51, 54, 57, 60, 63, 66, 69, 72, 75, 78, 81, 84];
let recordings = null, loading = null;

/** Fetch the recordings once. Resolves to false, and the synth plays, if they can't be had. */
export function loadPiano(ctx) {
  return loading ??= Promise.all(RECORDED.map(async midi => {
    const reply = await fetch(`${SOURCE}${{ 0: 'C', 3: 'Ds', 6: 'Fs', 9: 'A' }[midi % 12]}${Math.floor(midi / 12) - 1}.mp3`);
    if (!reply.ok) throw new Error(`Piano recording ${midi}: ${reply.status}`);
    const buffer = await ctx.decodeAudioData(await reply.arrayBuffer()), data = buffer.getChannelData(0);
    let peak = 0, first = 0;
    for (const v of data) peak = Math.max(peak, Math.abs(v));
    while (first < data.length && Math.abs(data[first]) < peak * 0.02) first++;   // skip the silence before the hammer
    return { midi, buffer, peak: peak || 1, start: Math.max(0, first / buffer.sampleRate - 0.003) };
  })).then(list => { recordings = list; return true; }, () => { loading = null; return false; });
}

/** A small hall: send the piano in here and it comes out with some air around it. */
export function makeHall(ctx, out) {
  const seconds = 1.8, length = Math.floor(ctx.sampleRate * seconds), echo = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = echo.getChannelData(ch);
    let soft = 0;
    for (let i = 0; i < length; i++) {
      const t = i / ctx.sampleRate;
      soft += ((Math.random() * 2 - 1) - soft) * (0.5 - 0.4 * t / seconds);   // the tail darkens as it fades
      data[i] = soft * Math.exp(-3.6 * t) * Math.min(1, t / 0.012);
    }
  }
  const input = new GainNode(ctx, { gain: 1 }), wet = new GainNode(ctx, { gain: 0.22 });
  input.connect(out);
  input.connect(new ConvolverNode(ctx, { buffer: echo })).connect(wet).connect(out);
  return input;
}

/** Play one note on the recorded piano, or the synth if the recordings didn't load. */
export function playPiano(ctx, midi, at, dur, vel, a4, out) {
  if (!recordings) return playSynth(ctx, midi, at, dur, vel, a4, out);
  const r = recordings.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a)), end = at + dur;
  const source = new AudioBufferSourceNode(ctx, { buffer: r.buffer, playbackRate: 2 ** ((midi - r.midi) / 12) * a4 / 440 });
  // Softer playing is darker as well as quieter.
  const tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 1100 + 9000 * vel ** 1.6, Q: 0.3 });
  const amp = new GainNode(ctx, { gain: 0.42 * vel ** 1.4 / r.peak });
  amp.gain.setValueAtTime(0.42 * vel ** 1.4 / r.peak, end);
  amp.gain.setTargetAtTime(0, end, 0.14);
  source.connect(tone).connect(amp).connect(out);
  source.start(at, r.start); source.stop(end + 1.2);
}

/** Fallback piano note: a bright strike that mellows and dies away, damped at the end. */
function playSynth(ctx, midi, at, dur, vel, a4, out) {
  const freq = midiToFreq(midi, a4), decay = 1.1 * 2 ** ((60 - midi) / 18), end = at + dur;
  const tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 800 });
  tone.frequency.setValueAtTime(Math.min(9000, freq * 5 + 2600 * vel), at);
  tone.frequency.setTargetAtTime(freq * 2.5 + 300, at, 0.25);
  const amp = new GainNode(ctx, { gain: 0 });
  amp.gain.setValueAtTime(0, at);
  amp.gain.linearRampToValueAtTime(0.16 * vel, at + 0.004);
  amp.gain.setTargetAtTime(0, at + 0.004, decay);
  const damper = new GainNode(ctx, { gain: 1 });
  damper.gain.setValueAtTime(1, end);
  damper.gain.setTargetAtTime(0, end, 0.07);
  for (const detune of [-2.5, 2.5]) {   // two strings, very slightly apart
    const osc = new OscillatorNode(ctx, { frequency: freq, detune });
    osc.setPeriodicWave(hammerWave(ctx));
    osc.connect(tone); osc.start(at); osc.stop(end + 0.5);
  }
  tone.connect(amp).connect(damper).connect(out);
}

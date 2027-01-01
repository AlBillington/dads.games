// The orchestra: hands an accompaniment out to real recorded instruments, and plays them.
import { chordsOf, pianoPart, playPiano, scorePart } from './piano.js';

// Recordings collected by Nicholaus Brosowsky. All are from VSCO 2 Community Edition (CC0), apart from the
// cello, which is by flcellogrl (CC BY 3.0). The number after a colon is how many cents sharp one is.
const SOURCE = 'https://nbrosowsky.github.io/tonejs-instruments/samples/';
const INSTRUMENTS = {
  violin: { files: 'G3 C4:7 E4 A4:10 E5:16 A5 E6:10', pan: -0.35 },
  cello: { files: 'C2 D2 G2 A2 B2 D3 Fs3 A3 C4 D4 E4 G4 A4 C5', pan: 0.3 },
  contrabass: { files: 'G1 C2 Gs2', pan: 0.45 },
  'french-horn': { files: 'D3 F3 A3', pan: -0.15 },
  clarinet: { files: 'As3 F4 As4 D5 F5 D6:-21', pan: 0.2 },   // also plays oboe parts
  bassoon: { files: 'G2 C3 G3 C4:-4 G4:-8', pan: 0.15 },
  trumpet: { files: 'A3:4 Ds4 G4:8 D5', pan: 0.25 },
  flute: { files: 'C4 E4 A4 C5 E5 A5 C6 E6', pan: 0.1 },
  harp: { files: 'F2:-6 C3:-4 G3:-8 D4:-10 A4:-13 E5:-3', pan: -0.5, rings: true },
};
const NAMES = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B'];
const LOUD = 0.1;   // how strong a held note comes out, whatever its recording was

const loading = new Map(), ready = new Map();

/** Fetch the named instruments, each only once. Resolves when all have loaded or failed. */
export function loadOrchestra(ctx, names) {
  return Promise.all([...new Set(names)].map(name => {
    if (!loading.has(name)) loading.set(name, loadInstrument(ctx, name).then(list => { ready.set(name, list); }, () => { loading.delete(name); }));
    return loading.get(name);
  }));
}

function loadInstrument(ctx, name) {
  const { files, rings } = INSTRUMENTS[name];
  return Promise.all(files.split(' ').map(async file => {
    const [note, cents = 0] = file.split(':'), reply = await fetch(`${SOURCE}${name}/${note}.mp3`);
    if (!reply.ok) throw new Error(`${name} ${note}: ${reply.status}`);
    const midi = NAMES.indexOf(note.slice(0, -1)) + 12 * (Number(note.slice(-1)) + 1);
    return { midi, cents: Number(cents), ...prepare(ctx, await ctx.decodeAudioData(await reply.arrayBuffer()), rings) };
  }));
}

// Find where the note begins, and for a held one make its steady middle go round, so it can last any length.
function prepare(ctx, recorded, rings) {
  const rate = recorded.sampleRate, data = recorded.getChannelData(0), hop = Math.round(rate / 100);
  const strength = (from, to) => { let sum = 0; for (let i = from; i < to; i++) sum += data[i] ** 2; return Math.sqrt(sum / (to - from)); };
  const a = Math.round(data.length * 0.3), b = Math.round(data.length * 0.6);
  let level = strength(a, b), peak = 0;
  for (const v of data) peak = Math.max(peak, Math.abs(v));
  if (rings) level = peak / 3;
  // When it first gets this strong, in seconds. A quick note starts further in, past the slow part of the bow.
  const reaches = want => { let i = 0; while (i + hop < a && strength(i, i + hop) < want) i += hop; return Math.max(0, i / rate - 0.005); };
  const start = reaches(level * (rings ? 0.1 : 0.35)), quick = rings ? start : reaches(level * 0.75);
  if (rings) return { buffer: recorded, level, start, quick };
  // The end of the loop fades into the run-up to its beginning, so the join can't be heard.
  const buffer = ctx.createBuffer(1, b, rate), out = buffer.getChannelData(0), fade = Math.min(Math.round(rate * 0.4), Math.floor((b - a) / 2));
  out.set(data.subarray(0, b));
  for (let i = 0; i < fade; i++) {
    const x = i / fade * Math.PI / 2;
    out[b - fade + i] = data[b - fade + i] * Math.cos(x) + data[a - fade + i] * Math.sin(x);
  }
  return { buffer, level, start, quick, loop: [a / rate, b / rate] };
}

/** The accompaniment as an orchestra plays it: [{ beat, beats, midi, vel, on }] in time order. */
export function orchestraPart(song) {
  if (song.score) return scorePart(song);
  const out = [], add = (n, on, vel = n.vel) => out.push({ ...n, on, vel });
  const low = n => { add(n, 'cello'); if (n.midi < 48) add(n, 'contrabass', n.vel * 0.75); };
  for (const n of pianoPart(song)) {
    if (!song.piano) { if (n.midi < 53) low(n); else add(n, 'harp'); continue; }
    // A written part is shared out by how high each note is.
    if (n.midi < 55) { low(n); if (n.midi >= 48) add(n, 'french-horn', n.vel * 0.5); }
    else { add(n, 'violin'); if (n.midi >= 72) add(n, 'flute', n.vel * 0.55); }
  }
  // Made from chords, the harp has the moving notes, so the violins hold the harmony behind it.
  if (!song.piano) for (const c of chordsOf(song)) for (const tone of c.tones) {
    add({ beat: c.beat, beats: c.beats, midi: 55 + ((tone - 55) % 12 + 12) % 12, vel: 0.3 }, 'violin');
  }
  return out.sort((a, b) => a.beat - b.beat);
}

/** Who plays a tune: a cello for cello music, a flute for the ocarina, and whoever it suits for singers. */
export function leadFor(mode, notes) {
  if (mode === 'ocarina') return 'flute';
  const midis = notes.map(n => n.midi), low = Math.min(...midis), high = Math.max(...midis);
  if (mode === 'voice') return low >= 55 ? 'violin' : 'cello';
  return high > 76 && low >= 55 ? 'violin' : 'cello';
}

/** Play one note on an instrument, or on the piano if its recordings didn't load. `solo` is for the tune. */
export function playOrchestra(ctx, name, midi, at, dur, vel, a4, out, solo = false) {
  const list = ready.get(name);
  if (!list) return playPiano(ctx, midi, at, dur, vel, a4, out);
  const { pan, rings } = INSTRUMENTS[name], near = [...list].sort((a, b) => Math.abs(a.midi - midi) - Math.abs(b.midi - midi));
  const place = new StereoPannerNode(ctx, { pan: solo ? 0 : pan });
  place.connect(out);
  const player = (r, late, detune, share) => {
    const from = at + late, end = Math.max(from + 0.06, at + dur), short = dur < 0.35, loud = LOUD * (solo ? 1.3 : vel / 0.6) * share / r.level;
    const source = new AudioBufferSourceNode(ctx, { buffer: r.buffer, playbackRate: 2 ** ((midi - r.midi + (detune - r.cents) / 100) / 12) * a4 / 440 });
    if (r.loop) { source.loop = true; [source.loopStart, source.loopEnd] = r.loop; }
    const amp = new GainNode(ctx, { gain: 0 }), swell = rings ? 0.003 : short ? 0.02 : 0.045;
    amp.gain.setValueAtTime(0, from);
    amp.gain.linearRampToValueAtTime(loud, from + swell);
    // The backing eases off as it holds a note, leaving room for the tune. A plucked string does that itself.
    let held = loud;
    if (!rings && !solo) { amp.gain.setTargetAtTime(loud * 0.6, from + swell, 1.2); held = loud * (0.6 + 0.4 * Math.exp(-(end - from - swell) / 1.2)); }
    amp.gain.setValueAtTime(held, end);
    amp.gain.setTargetAtTime(0, end, rings ? 0.25 : 0.07);
    source.connect(amp).connect(place);
    source.start(from, short ? r.quick : r.start); source.stop(end + (rings ? 1.5 : 0.5));
  };
  // Two players, never quite together and on different recordings, sound like a section rather than one violin.
  if (name === 'violin' && !solo) { player(near[0], 0, -4, 0.7); player(near[1], 0.014, 5, 0.6); } else player(near[0], 0, 0, 1);
}

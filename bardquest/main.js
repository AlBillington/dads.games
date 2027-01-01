import { detectPitch, freqToMidi, midiToFreq, WINDOW_CENTER } from './pitch.js';
import { listenForParts, GROUP_CENTER } from './multi.js';
import { makeParts } from './parts.js';
import { Judge, Seeker, LEVELS, rulesFor, median, toneOf } from './judge.js';
import { SteadyLine, StringKeys } from './line.js';
import { SONGS, KEYS, keyLabel, arrange, sightReading, midiName } from './songs.js';
import { VOCALS, arrangeVocal } from './vocals.js';
import { KINDS, matchOcarina, ocarinaSongs, forOcarina, keysFor } from './ocarina.js';
import { parseSong, forCello, TEMPLATE } from './mine.js';
import { pianoPart, playPiano, loadPiano, makeHall } from './piano.js';
import { orchestraPart, playOrchestra, loadOrchestra, leadFor } from './orchestra.js';
import { Health, noteRuns, letterGrade, WORDS, RUN_BONUS, DEATHS } from './arena.js';
import { phrasesOf, excerpt, within } from './phrases.js';
import { SPEEDS, bpmAt, addRun, fromOldBests, dropModerate, dropFails } from './scores.js';
import { party, stopParty } from './party.js';
import { StaffView, stepForPitch, COLORS, setTheme } from './staff.js';

const $ = id => document.getElementById(id);
// Saved in this browser. If storage is blocked, things last until the page closes.
const unsaved = {};
const store = {
  // Saved under the game's first name, so renaming it didn't lose anyone's scores.
  get(k, d) { if (k in unsaved) return unsaved[k]; try { return JSON.parse(localStorage.getItem('cello-hero.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('cello-hero.' + k, JSON.stringify(v)); delete unsaved[k]; return true; } catch { unsaved[k] = v; return false; } },
};
const settings = {
  mode: 'cello', look: 'light', speed: 'slow', level: 'relaxed', anyOctave: false, key: null, octaveUp: false, treble: false, trebleVoice: true, ocarina: 'c', ocarinaCents: 0, singers: {}, partOctaves: [0, 0, 0, 0], hearPart: 'all', death: 'end', page: true, hints: true, click: true, guide: false, band: 'piano', piano: 50, speaker: 0, offset: 60, a4: 440, mic: '',
  ...store.get('settings', {}),
};
if (settings.noFail) settings.death = 'never';   // from before there was a choice
delete settings.noFail;
if (!(settings.speed in SPEEDS)) settings.speed = 'slow';
if (!(settings.ocarina in KINDS)) settings.ocarina = 'c';
const save = () => store.set('settings', settings);

const deviceDark = matchMedia('(prefers-color-scheme: dark)');
function applyLook() {
  const name = settings.look === 'dark' || (settings.look === 'auto' && deviceDark.matches) ? 'dark' : 'light';
  document.documentElement.dataset.theme = name;
  setTheme(name);
}
applyLook();
deviceDark.onchange = applyLook;

// ---------- audio ----------
let ctx, analyser, stream, source, samples, lowpass;

// How long after its moment on the audio clock a sound leaves the speakers, as far as the browser knows,
// plus whatever the player has added (Bluetooth often goes unreported).
const speakerDelay = () => Math.min(0.5, (ctx.baseLatency || 0) + (ctx.outputLatency || 0)) + settings.speaker / 1000;

async function openAudio() {
  ctx ??= new AudioContext({ latencyHint: 'interactive' });
  if (ctx.state !== 'running') await ctx.resume();
  loadPiano(ctx);
}

// Two callers at once share one request for the mic.
let opening = null;
const openMic = () => (opening ??= startMic().finally(() => { opening = null; }));
async function startMic() {
  await openAudio();
  if (stream?.active) return;
  if (!navigator.mediaDevices) throw Object.assign(new Error(), { name: 'Insecure' });
  // Voice-call processing would mangle a cello, so ask for the raw signal.
  stream = await navigator.mediaDevices.getUserMedia({ audio: {
    echoCancellation: false, noiseSuppression: false, autoGainControl: false,
    ...(settings.mic ? { deviceId: { ideal: settings.mic } } : {}),
  } });
  source = ctx.createMediaStreamSource(stream);
  // Drop rumble, and the metronome click if it leaks in from the speakers.
  const high = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 45 });
  const low = lowpass = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 1300 });
  tuneMic();
  analyser = new AnalyserNode(ctx, { fftSize: 8192 });
  samples = new Float32Array(analyser.fftSize);
  source.connect(high).connect(low).connect(analyser);
  const devices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput');
  const current = stream.getAudioTracks()[0].getSettings().deviceId;
  $('mic').replaceChildren(...devices.map(d => new Option(d.label || 'Microphone', d.deviceId, false, d.deviceId === current)));
  $('micField').hidden = devices.length < 2;
}

// Ocarina notes, and telling singers apart, need higher sounds than a cello does.
function tuneMic(high = false) { if (lowpass) lowpass.frequency.value = high || ocarina() ? 3500 : 1300; }

function closeMic() {
  stream?.getTracks().forEach(t => t.stop());
  source?.disconnect();
  stream = source = null;
}

// Where A is for this player. A matched ocarina brings its own tuning, and the piano follows it.
const tuning = () => (ocarina() ? settings.a4 * 2 ** (settings.ocarinaCents / 1200) : settings.a4);

function hear(maxFreq = ocarina() ? KINDS[settings.ocarina].maxFreq : undefined, a4 = tuning(), expected = []) {
  analyser.getFloatTimeDomainData(samples);
  const p = detectPitch(samples, ctx.sampleRate, maxFreq, expected);
  return { midi: p.freq ? freqToMidi(p.freq, a4) : null, rms: p.rms };
}

function playClick(at, accent, out) {
  const osc = new OscillatorNode(ctx, { frequency: accent ? 3200 : 2400 }), g = new GainNode(ctx, { gain: 0 });
  g.gain.setValueAtTime(accent ? 0.35 : 0.2, at);
  g.gain.exponentialRampToValueAtTime(0.001, at + 0.04);
  osc.connect(g).connect(out); osc.start(at); osc.stop(at + 0.05);
}

// ---------- shared UI ----------
const SCREENS = ['home', 'pick', 'setup', 'tuner', 'options', 'play', 'results'];
let screen = 'home', matching = null, keys = null, quietUntil = 0;   // no listening for strings until then, while the game itself is playing
function show(name, focus) {
  screen = name; matching = null; quietUntil = 0;
  stopParty();
  for (const id of SCREENS) $(id).hidden = id !== name;
  $('error').hidden = true;
  window.scrollTo(0, 0);
  keys = settings.mode === 'cello' && ON_STRING[name] ? new StringKeys(HOLDS) : null;
  showStrings();
  if (focus) $(focus).focus();
}

// With a cello in hand, bowing an open string is easier than reaching for a button. Each string's
// button wears its name, shown only while the game can hear.
const STRINGS = { C: 36, G: 43, D: 50, A: 57 };
const HOLDS = { 36: 0.35, 43: 0.12, 50: 0.12, 57: 0.35 };   // moving is quick and easy to undo; choosing takes a little longer
const ON_STRING = {
  pick: { C: () => choose(shown[picked].s), G: () => movePick(-1), D: () => movePick(1) },
  setup: { C: () => $('start').click(), G: () => changeSpeed(-1), D: () => changeSpeed(1), A: () => $('setupBack').click() },
  results: { C: () => $('again').click(), G: () => changeSpeed(-1), D: () => changeSpeed(1), A: () => $('back').click() },
};
const showStrings = () => document.body.classList.toggle('strings', settings.mode === 'cello' && Boolean(stream?.active));
// The four strings as the player sees them, lowest on the right, with one picked out.
function badge(string) {
  const b = cell('kbd', '', 'string');
  b.role = 'img'; b.ariaLabel = b.title = `${string} string`;
  b.append(...Object.keys(STRINGS).reverse().map(s => cell('i', '', s === string ? 'on' : '')));
  return b;
}
const nameButton = (id, text, string) => $(id).replaceChildren(text, badge(string));
function listenForStrings() {
  if (ctx.currentTime < quietUntil) return;
  const { midi, rms } = hear(undefined, undefined, Object.values(STRINGS).map(m => ({ freq: midiToFreq(m, tuning()) })));
  const got = keys.push({ t: ctx.currentTime, midi, rms });
  if (!got || (got.repeat && screen !== 'pick')) return;   // holding on runs through the songs, but changes the speed once
  ON_STRING[screen][Object.keys(STRINGS).find(s => STRINGS[s] === got.midi)]?.();
}

function fail(err) {
  const text = {
    NotAllowedError: 'The microphone is blocked. Allow it from the icon in the address bar, then try again.',
    NotFoundError: 'No microphone was found. Plug one in, then try again.',
    NotReadableError: 'Another app is using the microphone. Close it, then try again.',
    Insecure: 'Browsers only share the microphone with https:// or localhost pages. Open the game from one of those.',
  }[err.name] || `The microphone could not start (${err.message || err.name}).`;
  if (screen === 'play' || screen === 'results') openSetup();
  $('error').textContent = text; $('error').hidden = false;
}

function showTuner(el, midi, target, sharps) {
  const [name, needle, label] = [el.querySelector('output'), el.querySelector('i'), el.querySelector('.cents')];
  if (midi === null) { needle.style.opacity = 0.25; return; }
  const ref = target && Math.abs(midi - target.midi) < 1 ? target.midi : Math.round(midi);
  const cents = Math.round((midi - ref) * 100);
  name.textContent = (target?.midi === ref && target.name) || midiName(ref, sharps);
  needle.style.opacity = 1;
  needle.style.left = 50 + Math.max(-50, Math.min(50, cents)) + '%';
  label.textContent = Math.abs(cents) <= 5 ? 'in tune' : `${Math.abs(cents)}¢ ${cents < 0 ? 'flat' : 'sharp'}`;
}

// ---------- menu ----------
const SIGHT = 'sight';
const singing = () => settings.mode === 'voice';
const ocarina = () => settings.mode === 'ocarina';
const inTreble = () => ocarina() || settings[singing() ? 'trebleVoice' : 'treble'];   // ocarina music is always treble
const slot = () => ({ voice: 'vocal', ocarina: 'ocarina' })[settings.mode] ?? 'song';   // where each mode's last song is kept

// How many people are singing, remembered per song. Harmony needs chords to build on.
const canSplit = s => singing() && Boolean(s.chords);
const singerCount = (s = song) => canSplit(s) ? settings.singers[s.id] ?? s.raw.singers ?? 1 : 1;


// Songs the player added, kept as text in this browser.
let mine = [];
// Played from this computer, the game also shows the private songs named in my-songs/list.txt. That folder is never published.
let folder = [];
if (['localhost', '127.0.0.1'].includes(location.hostname)) try {
  const read = async name => { const reply = await fetch(`my-songs/${name}`); if (!reply.ok) throw new Error(name); return reply.text(); };
  folder = await Promise.all((await read('list.txt')).split(/\r?\n/).map(s => s.trim()).filter(Boolean).map(read));
} catch { folder = []; }
function loadMine() {
  mine = [...store.get('mine', []), ...folder].flatMap(text => { try { return [{ text, sung: parseSong(text) }]; } catch { return []; } })
    .filter((m, i, all) => all.findIndex(x => x.sung.id === m.sung.id) === i)   // a copy edited in this browser comes first
    .map(m => ({ ...m, played: forCello(m.sung) }));
}
loadMine();
const songList = () => singing() ? [...VOCALS, ...mine.map(m => m.sung)]
  : ocarina() ? [...ocarinaSongs(settings.ocarina), ...mine.map(m => forOcarina(m.sung, settings.ocarina)).filter(Boolean)] : [...SONGS, ...mine.map(m => m.played)];

// Each mode has its own songs and remembers the last one picked.
let song;
function recallSong() {
  const id = store.get(slot());
  const list = songList();
  song = settings.mode === 'cello' && id === SIGHT ? sightReading() : list.find(s => s.id === id) || list[0];
}

// The chosen key, unless this instrument can't reach every note in it.
const chosenKey = () => settings.key !== null && (!ocarina() || keysFor(song).some(k => k.sharps === settings.key)) ? settings.key : null;

// One high score per song and speed, whatever the key. Groups score more points, so they keep their own.
const scoreKey = s => s.id + (s.mine && singing() ? ':sung' : s.mine && ocarina() ? ':ocarina' : '') + (singerCount(s) > 1 ? `:x${singerCount(s)}` : '');
// Read fresh each time, so another open tab can't wipe out newer scores.
function allScores() {
  const saved = store.get('scores', null);
  if (saved) {
    if (!Object.values(saved).some(s => s.moderate)) return dropFails(saved);
    const moved = dropModerate(saved);
    store.set('scores', moved);
    return dropFails(moved);
  }
  const old = fromOldBests(store.get('best', {}), settings.speeds ?? {}, [...SONGS, ...VOCALS, ...mine.map(m => m.sung)]);
  store.set('scores', old);
  return old;
}

const cell = (tag, text, cls = '') => Object.assign(document.createElement(tag), { textContent: text, className: cls });

// Difficulty from 1 to 10 as a row of cellos, or music notes for singing, filled up to the level. Songs people add have no level.
function cellos(level) {
  const row = cell('i', '', `cellos ${singing() ? 'notes ' : ''}${level < 4 ? 'easy' : level < 7 ? 'medium' : 'hard'}`);
  row.style.setProperty('--level', level);
  row.setAttribute('role', 'img');
  row.ariaLabel = row.title = `Difficulty ${level} of 10`;
  return row;
}

// One song in the list is selected, for the strings. Clicking a song goes straight in.
let shown = [], picked = 0;
function choose(s) {
  song = s.id === SIGHT ? sightReading() : s;
  store.set(slot(), s.id);
  settings.key = null; save();   // a key belongs to the song it was picked for
  openSetup();
}
function movePick(by, behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth') {
  picked = (picked + by + shown.length) % shown.length;
  shown.forEach(({ button }, i) => { button.classList.toggle('picked', i === picked); button.ariaCurrent = i === picked ? 'true' : null; });
  // Show which string does what: C opens the selected song, G and D go to the ones either side.
  for (const k of $('songs').querySelectorAll('kbd')) k.remove();
  const at = by => shown[(picked + by + shown.length) % shown.length].button.querySelector('b');
  for (const [by, string] of [[0, 'C'], [-1, 'G'], [1, 'D']]) at(by).append(badge(string));
  shown[picked].button.scrollIntoView({ block: 'nearest', behavior });
}

// Level select: every song with its grade at each speed.
function openPick() {
  const scores = allScores();
  $('pickTitle').textContent = singing() ? 'Choose a song' : 'Choose a tune';
  $('intro').textContent = singing() ? `Sing each word as the line reaches it${settings.anyOctave ? ', in any octave' : ''}. A little vibrato on long notes earns extra points.`
    : ocarina() ? `Filled holes are covered. A 12-hole ocarina in ${KINDS[settings.ocarina].name} plays ${KINDS[settings.ocarina].range}. If yours sounds in another octave, turn on "Accept any octave" in Options.`
    : 'Play each note as the line reaches it.';
  $('ocarinaRow').hidden = $('matchRow').hidden = !ocarina(); $('ocarina').value = settings.ocarina;
  $('match').textContent = 'Match my ocarina'; $('matchNote').textContent = matchHelp();
  const list = settings.mode !== 'cello' ? songList() : [...songList(), { id: SIGHT, title: 'Sight-reading', by: 'A new tune every time', level: 5 }];
  const book = list.filter(s => s.suzuki).sort((a, b) => a.suzuki - b.suzuki);
  const carols = list.filter(s => s.christmas);
  const button = s => {
    const b = cell('button', '', 'song');
    b.type = 'button';
    b.append(cell('b', s.title), cell('span', s.level ? s.by : `My song, ${s.by}`));
    if (s.level) b.append(cellos(s.level));
    if (s.id !== SIGHT) {
      const grades = cell('div', '', 'grades');
      grades.append(...Object.entries(SPEEDS).filter(([, s]) => !s.waits).map(([speed, { label }]) => {
        const one = cell('div', ''), got = scores[scoreKey(s)]?.[speed];
        one.append(cell('small', label), cell('strong', got ? got.letter : '–', got ? '' : 'none'));
        return one;
      }));
      b.append(grades);
    }
    b.onclick = () => choose(s);
    shown.push({ s, button: b });
    return b;
  };
  shown = [];
  $('songs').replaceChildren(...list.filter(s => !s.suzuki && !s.christmas).map(button), ...carols.length ? [cell('h3', 'Christmas carols'), ...carols.map(button)] : [], ...book.length ? [cell('h3', 'Pieces from Suzuki Cello Book 2'), ...book.map(button)] : []);
  show('pick');
  picked = Math.max(0, shown.findIndex(({ s }) => s.id === song.id));
  movePick(0, 'auto');
}

const speedNames = Object.keys(SPEEDS);
const speedBy = by => speedNames[speedNames.indexOf(settings.speed) + by];
const changeSpeed = by => { if (speedBy(by)) setSpeed(speedBy(by)); };
function setSpeed(speed) {
  settings.speed = speed; save();
  if (screen === 'setup') drawSetup(); else drawAgain();
}

// The speeds as rows of a table, easiest first, with the song's best at each. Clicking a row selects it; G and D move up and down.
function drawSpeeds(id) {
  const mark = allScores()[scoreKey(song)] ?? {}, scored = song.id !== SIGHT, head = cell('div', '', 'head');
  head.append(...['Speed', 'Grade', 'Score', 'Accuracy'].map((text, i) => cell('span', i && !scored ? '' : text)));
  head.ariaHidden = 'true';   // each row says what its numbers are
  $(id).replaceChildren(head, ...Object.entries(SPEEDS).map(([speed, { label, waits }]) => {
    const b = cell('button', '', speed), got = mark[speed], name = cell('span', '', 'name'), title = cell('b', label);
    const tempo = waits ? 'Waits for you' : `${bpmAt(song, speed)} bpm`, best = [got?.letter, got?.points && got.points.toLocaleString(), got?.accuracy && `${got.accuracy}%`];
    b.type = 'button';
    b.setAttribute('aria-pressed', speed === settings.speed);
    b.ariaLabel = `${label}, ${tempo}${waits || !scored ? '' : got ? `, best: ${['grade', 'score', 'accuracy'].map((k, i) => best[i] && `${k} ${best[i]}`).filter(Boolean).join(', ')}` : ', no score yet'}`;
    if (speed === speedBy(-1)) title.append(badge('G')); else if (speed === speedBy(1)) title.append(badge('D'));
    name.append(title, cell('small', tempo));
    b.append(name, ...best.map(x => cell('span', waits || !scored ? '' : x || '–', 'num')));
    b.onclick = () => { setSpeed(speed); $(id).querySelector(`.${speed}`).focus(); };
    return b;
  }));
}

function openSetup() { drawSetup(); show('setup', 'start'); }

function drawSetup() {
  $('setupTitle').textContent = song.title;
  $('setupBy').textContent = song.by;
  drawSpeeds('speeds');
  nameButton('start', singing() ? 'Sing' : 'Play', 'C'); $('listen').textContent = 'Hear it first';
  $('editSong').hidden = !song.mine;
  $('octaveUpRow').hidden = settings.mode !== 'cello'; $('octaveUp').checked = settings.octaveUp;
  $('key').replaceChildren(new Option('As written', ''), ...(ocarina() ? keysFor(song) : KEYS).map(k => new Option(keyLabel(k.sharps, song.minor), k.sharps)));
  $('key').value = chosenKey() ?? '';
  drawGroup();
  const key = keyLabel(chosenKey() ?? song.sharps, song.minor);
  $('moreLabel').textContent = `Key${singerCount() > 1 ? ' and parts' : settings.mode !== 'cello' ? '' : ' and octave'}: ${key}${settings.octaveUp && settings.mode === 'cello' ? ', octave higher' : ''}`;
}

function drawGroup() {
  const n = singerCount();
  $('singersRow').hidden = !singing();
  $('singers').value = String(n); $('singers').disabled = !canSplit(song);
  $('singersHelp').textContent = !canSplit(song) ? song.mine ? 'Add chords to this song to sing it in parts.' : 'This one is for a single singer.'
    : n > 1 ? 'Share one mic and stand about the same distance from it. Each singer follows their own staff.' : '';
  $('hearRow').hidden = n < 2;
  const parts = n > 1 ? makeParts(arrangeVocal(song, settings.key), n).parts : [];
  $('partRows').hidden = !parts.length;
  $('partRows').replaceChildren(...parts.map((p, i) => {
    const row = cell('div', '', 'field'), label = cell('label', ''), pick = cell('select', '');
    pick.id = `part${i}`; label.htmlFor = pick.id;
    const midis = p.song.notes.map(x => x.midi + 12 * settings.partOctaves[i]);
    label.textContent = `${p.name} (${midiName(Math.min(...midis), p.song.sharps)} to ${midiName(Math.max(...midis), p.song.sharps)})`;
    pick.append(new Option('As written', '0'), new Option('Octave lower', '-1'), new Option('Octave higher', '1'));
    pick.value = String(settings.partOctaves[i]);
    pick.onchange = () => { settings.partOctaves = settings.partOctaves.map((o, k) => (k === i ? Number(pick.value) : o)); save(); drawSetup(); $(`part${i}`).focus(); };
    row.append(label, pick);
    return row;
  }));
  if (settings.hearPart !== 'all' && Number(settings.hearPart) >= n) settings.hearPart = 'all';
  $('hearPart').replaceChildren(new Option('All parts', 'all'), ...parts.map((p, i) => new Option(`${p.name} only`, String(i))));
  $('hearPart').value = settings.hearPart;
}

$('singers').onchange = e => { settings.singers = { ...settings.singers, [song.id]: Number(e.target.value) }; save(); drawSetup(); };
$('hearPart').onchange = e => { settings.hearPart = e.target.value; save(); };
// A different ocarina keeps the fingerings, so the song goes back to that ocarina's own key.
function setOcarina(kind, cents) { Object.assign(settings, { ocarina: kind, ocarinaCents: cents, key: null }); save(); recallSong(); openPick(); }
$('ocarina').append(...Object.entries(KINDS).map(([k, v]) => new Option(v.label, k)));
$('ocarina').onchange = e => { setOcarina(e.target.value, 0); $('ocarina').focus(); };

// Find the ocarina's key and tuning from one held note.
const MATCH_HOW = 'Cover the ten big holes, leave the two small ones open, and hold a steady note.';
const matchHelp = () => (settings.ocarinaCents ? `Tuned to yours, ${Math.abs(settings.ocarinaCents)}¢ ${settings.ocarinaCents < 0 ? 'flat' : 'sharp'} of standard.` : 'Not sure of the key? Play one note and the game works it out.');
$('match').onclick = async () => {
  if (matching) { matching = null; return openPick(); }
  try { await openMic(); tuneMic(); } catch (err) { return fail(err); }
  if (screen !== 'pick' || !ocarina()) return;
  matching = { from: ctx.currentTime, heard: [] };
  $('match').textContent = 'Stop listening'; $('matchNote').textContent = MATCH_HOW;
};
function listenForMatch() {
  const now = ctx.currentTime, m = matching, { midi } = hear(3300, settings.a4);
  if (now - m.from > 20) { openPick(); $('matchNote').textContent = 'No steady note was heard. Move closer to the mic and try again.'; return; }
  if (midi === null || midi < 55) { m.heard = []; return; }   // below any of these ocarinas is hum
  m.heard.push({ now, midi });
  // Start again whenever the note moves, so it has to be held for most of a second.
  if (Math.abs(midi - median(m.heard.map(h => h.midi))) > 0.4) { m.heard = [{ now, midi }]; return; }
  if (now - m.heard[0].now < 0.9 || m.heard.length < 12) return;
  // Leave out the start, while the breath settles.
  const note = median(m.heard.filter(h => h.now > m.heard[0].now + 0.3).map(h => h.midi)), found = matchOcarina(note);
  if (found) setOcarina(found.kind, found.cents); else openPick();
  $('matchNote').textContent = found ? `Heard ${midiName(Math.round(note), 0)}, so yours is in ${KINDS[found.kind].label}. ${found.cents ? matchHelp() : 'It is right in tune.'}`
    : `Heard ${midiName(Math.round(note), 0)}, which is outside what 12-hole ocarinas play. Check the holes and try again.`;
  $('match').focus();
}
$('key').onchange = e => { settings.key = e.target.value === '' ? null : Number(e.target.value); save(); drawSetup(); };
$('octaveUp').onchange = e => { settings.octaveUp = e.target.checked; save(); drawSetup(); };

// ---------- options ----------
const TOGGLES = ['page', 'anyOctave', 'hints', 'treble', 'trebleVoice', 'click', 'guide'];
function drawOptions() {
  $('speaker').value = settings.speaker; $('speakerOut').textContent = settings.speaker + ' ms';
  $('offset').value = settings.offset; $('offsetOut').textContent = settings.offset + ' ms';
  $('piano').value = settings.piano; $('pianoOut').textContent = settings.piano ? settings.piano + '%' : 'Off';
  $('look').value = settings.look; $('band').value = settings.band;
  $('level').value = settings.level; $('death').value = settings.death; $('a4').value = settings.a4;
  for (const k of TOGGLES) $(k).checked = settings[k];
  $('resetScores').disabled = !Object.keys(allScores()).length;
}
$('level').append(...Object.entries(LEVELS).map(([k, v]) => new Option(v.label, k)));
$('death').append(...Object.entries(DEATHS).map(([k, label]) => new Option(label, k)));
$('look').onchange = e => { settings.look = e.target.value; save(); applyLook(); };
$('band').onchange = e => { settings.band = e.target.value; save(); };
$('death').onchange = e => { settings.death = e.target.value; save(); };
$('level').onchange = e => { settings.level = e.target.value; save(); };
for (const k of TOGGLES) $(k).onchange = e => { settings[k] = e.target.checked; save(); };
for (const k of ['offset', 'speaker', 'piano']) $(k).oninput = e => { settings[k] = Number(e.target.value); save(); drawOptions(); };
$('a4').onchange = e => { settings.a4 = Math.max(415, Math.min(450, Number(e.target.value) || 440)); save(); drawOptions(); };
$('mic').onchange = async e => {
  settings.mic = e.target.value; save(); closeMic();
  try { await openMic(); tuneMic(); } catch (err) { fail(err); }
};

$('resetScores').onclick = () => {
  if (!confirm('Erase every high score and grade, for all songs, cello and singing? This can\'t be undone.')) return;
  // Saved as empty rather than removed, so scores from older versions aren't brought back.
  store.set('scores', {}); store.set('best', {});
  drawOptions();
  $('resetNote').hidden = false;
};

// ---------- getting around ----------
let optionsFrom = 'home';
// A key picked for one instrument, or one ocarina song, would move the next one's tabs off its chart.
function openMode(mode) { if (mode !== settings.mode || mode === 'ocarina') settings.key = null; settings.mode = mode; save(); recallSong(); openPick();
  // The strings work the menus, so start listening now. If the mic is refused, pressing Play explains.
  if (mode === 'cello') openMic().then(() => { tuneMic(); showStrings(); }, () => {});
}
function openOptions(from) { optionsFrom = from; $('resetNote').hidden = true; drawOptions(); show('options', 'optionsBack'); }
const goBack = {
  pick: () => show('home', ({ voice: 'goVoice', ocarina: 'goOcarina' })[settings.mode] ?? 'goCello'),
  setup: openPick,
  tuner: () => show('home', 'goTuner'),
  options: () => (optionsFrom === 'setup' ? openSetup() : show('home', 'goOptions')),
};
for (const name of Object.keys(goBack)) $(name + 'Back').onclick = goBack[name];
$('goCello').onclick = () => openMode('cello');
$('goVoice').onclick = () => openMode('voice');
$('goOcarina').onclick = () => openMode('ocarina');
$('goOptions').onclick = () => openOptions('home');
$('setupOptions').onclick = () => openOptions('setup');
$('goTuner').onclick = async () => {
  show('tuner', 'tunerBack');
  try { await openMic(); tuneMic(); } catch (err) { fail(err); }
};
$('start').onclick = () => begin(false);
$('listen').onclick = () => begin(true);

// ---------- my songs ----------
let editing = null;   // text of the song being edited, or null for a new one
function edError(message) { $('edError').textContent = message; $('edError').hidden = !message; }
function openEditor(text) {
  editing = text;
  $('edText').value = text ?? TEMPLATE;
  $('edDelete').hidden = text === null || folder.includes(text);
  edError('');
  $('editor').showModal();
}
function keepMine(texts) {
  store.set('mine', texts.filter(t => !folder.includes(t)));
  loadMine();
}
$('addSong').onclick = () => openEditor(null);
$('editSong').onclick = () => openEditor(mine.find(m => m.sung.id === song.id).text);
$('edCancel').onclick = () => $('editor').close();
$('edLoad').onclick = () => $('edFile').click();
$('edFile').onchange = async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (file.size > 200000) return edError('That file is too big to be a song file.');
  $('edText').value = await file.text();
  try { parseSong($('edText').value); edError(''); } catch (err) { edError(err.message); }
};
$('edSave').onclick = () => {
  const text = $('edText').value;
  let parsed;
  try { parsed = parseSong(text); } catch (err) { return edError(err.message); }
  if (ocarina() && !forOcarina(parsed)) return edError('This tune has too wide a range for a 12-hole ocarina, which covers an octave and a sixth.');
  const others = mine.filter(m => m.text !== editing);
  if (others.some(m => m.sung.id === parsed.id)) return edError(`You already have a song called "${parsed.title}". Change the title, or edit that one.`);
  keepMine([...others.map(m => m.text), text]);
  if (!mine.some(m => m.sung.id === parsed.id) || !folder.includes(text) && !store.get('mine', []).includes(text)) return edError('This browser is blocking storage, so the song can\'t be saved.');
  store.set(slot(), parsed.id);
  $('editor').close(); recallSong(); openSetup();
};
$('edDelete').onclick = () => {
  if (!confirm('Delete this song from this browser? This can\'t be undone.')) return;
  keepMine(mine.filter(m => m.text !== editing).map(m => m.text));
  $('editor').close(); recallSong(); openPick();
};

// ---------- playing ----------
let game = null, starting = false;

// One lane per singer: a staff, a judge and the line they are singing.
function makeLanes(lines, demo) {
  $('lanes').replaceChildren();
  return lines.map(({ name, song: line }) => {
    const row = document.createElement('div'), canvas = document.createElement('canvas'), label = document.createElement('p');
    row.className = 'lane';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', name ? `Music for ${name}` : 'Music');
    label.className = 'num'; label.textContent = name;
    row.append(canvas, label);
    $('lanes').append(row);
    const average = line.notes.reduce((s, n) => s + n.midi, 0) / line.notes.length;
    // What a fresh start needs, so a phrase can go round again on the same staff.
    const fresh = () => ({
      judge: new Judge(line.notes, rulesFor(settings.level, { voice: singing(), group: lines.length > 1, anyOctave: settings.anyOctave })),
      trace: [], steady: new SteadyLine(lines.length === 1 && settings.anyOctave), popups: [], live: null, recent: [], nextTone: 0, combo: 0, wrongSince: null,
      seeker: new Seeker(rulesFor(settings.level, { anyOctave: settings.anyOctave && lines.length === 1 })), arrived: null, waits: [],
    });
    return {
      name, label, song: line, notes: line.notes, view: new StaffView(canvas), runs: noteRuns(line.notes), lead: leadFor(settings.mode, line.notes), fresh, ...fresh(),
      treble: inTreble() && !(lines.length > 1 && average < 52),   // low parts read better in bass clef
    };
  });
}

// With a `phrase` from the results, only that is played, over and over until the player stops.
async function begin(demo, phrase = null, speed = settings.speed) {
  if (starting) return;
  starting = true;
  try { await (demo ? openAudio() : openMic()); }
  catch (err) { return fail(err); }
  finally { starting = false; }
  stopGame();
  // The recordings load once. Give them a moment, then start with the synth if need be.
  if (settings.piano || singing() || demo) {
    starting = true;
    $(demo ? 'listen' : 'start').textContent = 'Loading piano…';
    await Promise.race([loadPiano(ctx), new Promise(done => setTimeout(done, 6000))]);
    starting = false;
    drawSetup();
  }

  const secPerBeat = 60 / bpmAt(song, speed), arranged = singing() ? arrangeVocal(song, settings.key) : arrange(song, chosenKey() ?? song.sharps, settings.octaveUp && settings.mode === 'cello');
  const split = singerCount() > 1 ? makeParts(arranged, singerCount(), settings.partOctaves) : null;
  const lines = (split ? split.parts : [{ name: '', song: arranged }]).map(p => ({ name: p.name, song: phrase ? excerpt(p.song, phrase) : p.song })).map(p => ({
    name: p.name,
    song: { ...p.song, secPerBeat, notes: p.song.notes.map(n => Object.assign(n, { start: n.beat * secPerBeat, end: (n.beat + n.beats) * secPerBeat })) },
  }));
  const orchestra = settings.band === 'orchestra' || Boolean(song.real), backing = split ? split.backing : arranged, group = lines.length > 1;
  const { cutFrom = 0, totalBeats } = lines[0].song;
  const accompaniment = () => (orchestra ? orchestraPart : pianoPart)(backing).filter(n => n.beat >= cutFrom - 1e-6 && n.beat < cutFrom + totalBeats - 1e-6)
    .map(n => ({ ...n, beat: n.beat - cutFrom, beats: Math.min(n.beats, cutFrom + totalBeats - n.beat) }));
  // One bar of count-in, or more when bars go by quickly. Practice just goes to the first note and waits.
  const practice = !demo && Boolean(SPEEDS[speed].waits);
  const countIn = practice ? 0 : song.beatsPerBar * Math.ceil(2.6 / (song.beatsPerBar * secPerBeat));
  const out = new GainNode(ctx, { gain: 1 }); out.connect(ctx.destination);
  const hall = makeHall(ctx, out);
  const pianoOut = new GainNode(ctx, { gain: (settings.piano / 100) ** 2 * 2 }); pianoOut.connect(hall);
  const toneOut = new GainNode(ctx, { gain: 1 / Math.sqrt(lines.length) }); toneOut.connect(orchestra ? hall : out);
  // Listening normally stops around B5. A song that climbs near there or past it needs the game to hear higher.
  const top = midiToFreq(Math.max(...lines.flatMap(l => l.song.notes.map(n => n.midi))), tuning()) * 1.2, reach = singing() && top > 1020 ? top : undefined;
  tuneMic(group || Boolean(reach));
  const lead = !practice ? countIn * secPerBeat : singing() ? 2.6 : 0.3;   // time for the starting notes
  const opening = practice ? Math.min(...lines.map(l => l.song.notes[0].start)) : 0;
  const lanes = makeLanes(lines, demo), part = settings.piano && !practice ? accompaniment() : [];
  // Only the instruments this song uses. They are bigger than the piano, so they get longer to arrive.
  if (orchestra) {
    const wanted = [...part.map(n => n.on), ...(demo || settings.guide ? lanes.map(l => l.lead) : [])];
    if (wanted.length) {
      const chosen = song;
      starting = true;
      $(demo ? 'listen' : 'start').textContent = 'Loading orchestra…';
      await Promise.race([loadOrchestra(ctx, wanted), new Promise(done => setTimeout(done, 20000))]);
      starting = false;
      drawSetup();
      if (song !== chosen) return;   // another song was picked in the meantime
    }
  }
  game = {
    demo, group, practice, orchestra, reach, secPerBeat, countIn, out, pianoOut, toneOut, lanes,
    health: new Health(settings.level, lines.length, settings.death !== 'never' && !phrase), calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
    beatsPerBar: song.beatsPerBar, pulse: song.dotted ? 1.5 : 1, totalBeats, sharps: arranged.sharps,
    zero: ctx.currentTime + 0.3 + lead - opening,
    nextClick: -countIn, loud: 0, restartKey: null, best: demo || phrase || practice || song.id === SIGHT ? 0 : allScores()[scoreKey(song)]?.[speed]?.points ?? 0, beaten: false, loop: phrase && { phrase, speed, pass: 1, last: null, best: null }, opening,
    piano: part, nextPiano: 0, delay: practice ? 0 : speakerDelay(), lastFrame: -99, paused: false,
  };
  const from = game.zero + opening - lead;
  if (group && !demo) {
    // Starting notes, lowest first, held as a chord and gone before the first beat.
    const firsts = [...new Set(lines.map(l => l.song.notes[0].midi))].sort((a, b) => a - b);
    firsts.forEach((m, i) => playPiano(ctx, m, from + i * 0.35, lead - 0.7 - i * 0.35, 1, tuning(), out));
  } else if (singing() && !demo) {
    // Starting note, gone before the first beat: as written, or in a middling octave if any will do.
    const first = lines[0].song.notes[0].midi, pc = first % 12;
    playPiano(ctx, settings.anyOctave ? pc + (pc < 7 ? 60 : 48) : first, from, practice ? 1.6 : Math.min(1.6, (countIn - 1) * secPerBeat), 1, tuning(), out);
  }
  $('title').textContent = `${song.title}, ${phrase ? `${phrase.name.toLowerCase()}, ` : ''}${demo ? 'listening' : SPEEDS[speed].label.toLowerCase()}`;
  $('playTuner').hidden = demo || group; $('healthRow').hidden = demo || practice;
  document.querySelectorAll('#play .stat').forEach(e => (e.hidden = demo || practice));
  if (phrase) { $('healthRow').hidden = $('pointsStat').hidden = true; } else $('lastStat').hidden = $('bestStat').hidden = true;
  if (demo || group || settings.mode !== 'cello') $('restart').textContent = 'Restart'; else nameButton('restart', 'Restart', 'C');
  $('pointsStat').classList.remove('beaten'); $('shout').hidden = true;
  $('quit').textContent = phrase ? 'Done' : 'Quit';
  $('streakStat').hidden = demo || practice || group;
  $('pause').textContent = 'Pause'; $('cover').textContent = '';
  drawHud();
  show('play');
}

// The phrase is over: note how it went, then count in again, still in time.
function nextPass() {
  const g = game, real = ctx.currentTime, { loop } = g, { phrase } = loop;
  if (!g.practice) {
    loop.last = g.lanes.reduce((s, l) => s + l.judge.summary().accuracy, 0) / g.lanes.length;
    if (loop.pass > 1 && loop.last > loop.best) shout('NEW BEST!', `${pct(loop.last)}% on this phrase`);
    loop.best = Math.max(loop.best ?? 0, loop.last);
    phrase.practised[loop.speed] = Math.max(phrase.practised[loop.speed] ?? 0, loop.last);
  }
  loop.pass++;
  for (const lane of g.lanes) {
    Object.assign(lane, lane.fresh());
    lane.seeker.next(lane.notes[0].midi === lane.notes[lane.notes.length - 1].midi);   // the last note may still be ringing
  }
  if (g.practice) g.zero = real + 0.3 - g.opening;
  else {
    g.countIn = g.beatsPerBar * Math.ceil(1.3 / (g.beatsPerBar * g.secPerBeat));
    // Hearing the last note out takes a moment, so let that many beats go by first.
    const late = (real + 0.1 - g.zero) / g.secPerBeat - g.totalBeats, wait = Math.max(0, Math.ceil(late / g.pulse)) * g.pulse;
    g.zero += (g.totalBeats + wait + g.countIn) * g.secPerBeat;
    g.nextClick = -g.countIn; g.nextPiano = 0;
  }
  drawHud();
}

function stopGame() {
  if (!game) return;
  game.out.disconnect();
  if (game.paused) ctx.resume();
  game = null;
}

async function togglePause(on = !game?.paused) {
  if (!game || game.paused === on) return;
  game.paused = on;
  $('pause').textContent = on ? 'Resume' : 'Pause';
  if (on) $('cover').textContent = 'Paused';
  await (on ? ctx.suspend() : ctx.resume());   // song time follows the audio clock
}

const soFar = j => j.results.length ? Math.round(100 * j.results.reduce((s, r) => s + r.score, 0) / j.results.length) : null;

function drawHud() {
  const judges = game.lanes.map(l => l.judge), scores = judges.map(soFar).filter(x => x !== null), j = judges[0];
  $('points').textContent = judges.reduce((s, x) => s + x.points, 0).toLocaleString();
  $('streak').textContent = j.streak;
  $('mult').textContent = j.multiplier > 1 ? `combo, ${j.multiplier}× points` : 'combo';
  const ofLoop = x => (x == null ? '–' : Math.round(100 * x) + '%');
  $('lastPass').textContent = ofLoop(game.loop?.last); $('bestPass').textContent = ofLoop(game.loop?.best);
  const health = Math.round(100 * game.health.value);
  $('healthFill').style.width = health + '%';
  $('health').setAttribute('aria-valuenow', health);
  $('health').className = game.health.dead ? 'dead' : health <= 25 ? 'low' : health < 50 ? 'mid' : health === 100 ? 'max' : '';
  $('healthLabel').textContent = game.health.dead ? 'FAILED' : 'Health';
  $('acc').textContent = scores.length ? Math.round(scores.reduce((a, b) => a + b) / scores.length) + '%' : '–';
  if (game.group && !game.demo && !game.practice) for (const l of game.lanes) l.label.textContent = l.name + (soFar(l.judge) === null ? '' : ` ${soFar(l.judge)}%`);
}

// The small print under PERFECT or MISS: what to change, if anything.
const detail = (r, level) => {
  const plain = plainVerdict(r, level);
  return [['Perfect', 'Great', 'OK', 'Missed'].includes(plain) ? '' : plain, r.vibrato ? 'vibrato bonus' : ''].filter(Boolean).join(', ');
};

// Big news while playing, over the top bar so the music stays readable.
let shouting = 0;
function shout(text, sub) {
  const box = $('shout');
  box.replaceChildren(cell('b', text), cell('span', sub));
  box.hidden = true; void box.offsetWidth; box.hidden = false;   // starts its animation again
  clearTimeout(shouting);
  shouting = setTimeout(() => { box.hidden = true; }, 2600);
  party('small');
}

// One note has been judged: score it, light it up and move the health bar.
function land(lane, index, r) {
  const g = game, j = lane.judge, note = lane.notes[index], run = lane.runs.get(index), now = ctx.currentTime, beat = note.beat;
  const before = g.health.value, lost = j.streak ? 0 : lane.combo ?? 0, small = detail(r, j.level).toLowerCase();
  g.health.take(r.grade);
  $('healthFill').className = '';
  if (g.health.value !== before) requestAnimationFrame(() => { $('healthFill').className = g.health.value > before ? 'heal' : 'hurt'; });
  lane.combo = j.streak;
  const combo = j.streak ? `${j.streak} COMBO` : lost >= 4 ? `${lost} combo lost` : '';
  lane.popups = [{ text: WORDS[r.grade], sub: [combo, small].filter(Boolean).join(', '), grade: r.grade, at: now, beat }];
  if (r.keeps) lane.view.burst(note.step, COLORS[r.grade], r.grade === 'perfect' ? 1 : 0.5, g.calm, beat);
  if (run && j.results.slice(run.from, index + 1).every(x => x.keeps)) {
    const bonus = run.length * RUN_BONUS * j.multiplier;
    j.points += bonus; lane.runsHit = (lane.runsHit ?? 0) + 1;
    lane.popups = [{ text: `RUN ×${run.length}!`, sub: `${combo}, +${bonus} points`, grade: 'run', at: now, beat }];
    lane.view.burst(note.step, COLORS.run, 2, g.calm, beat);
  } else if (j.streak && j.streak % 25 === 0) {
    lane.popups = [{ text: `${j.streak} COMBO!`, sub: WORDS[r.grade], grade: 'run', at: now, beat }];
    lane.view.burst(note.step, COLORS.run, 2, g.calm, beat);
  }
  const total = g.lanes.reduce((s, l) => s + l.judge.points, 0);
  if (g.health.dead) $('pointsStat').classList.remove('beaten');   // a failed run sets no record
  else if (g.best && !g.beaten && total > g.best) {
    g.beaten = true;
    shout('NEW RECORD!', `You beat ${g.best.toLocaleString()}. Keep going!`);
    $('pointsStat').classList.add('beaten');
    for (const l of g.lanes) l.view.burst(note.step, COLORS.run, 2, g.calm, beat);
  }
  $('streak').className = 'num';
  if (r.keeps) requestAnimationFrame(() => { $('streak').className = 'num bump'; });
}

function plainVerdict(r, level) {
  if (!r.hit) return r.heard !== null ? `Heard ${midiName(r.heard, game.sharps)}` : 'Missed';
  if (r.grade === 'perfect') return 'Perfect';
  if (r.pitch < r.rhythm && r.pitch < 0.85) return r.cents < 0 ? 'Flat' : 'Sharp';
  if (r.timing !== null && r.rhythm < 0.85 && Math.abs(r.timing) > level.timeFull) return r.timing < 0 ? 'Early' : 'Late';
  if (r.hold < 0.8) return 'Hold longer';
  return r.grade === 'great' ? 'Great' : 'OK';
}

// Give one lane what its singer was heard doing at song time t.
function follow(lane, t, midi, rms) {
  const g = game, target = lane.notes.find(n => t < n.end), index = lane.notes.indexOf(target);
  // Draw a note played in another octave on the written one; the tuner names the real one.
  const shift = midi === null ? 0 : lane.steady.octave(midi, target);
  const placed = midi === null ? null : midi - shift;
  if (!g.group) showTuner($('playTuner'), midi, target && { midi: target.midi + shift, name: shift ? null : target.name }, g.sharps);
  if (placed !== null) {
    const near = target && Math.abs(placed - target.midi) < 1, inside = target && t >= target.start;
    if (near && t >= target.start && Math.abs(placed - target.midi) <= 0.4) lane.live = { index, at: ctx.currentTime };
    // Colour a singer's line by its average pitch, so vibrato doesn't flash as out of tune.
    let cents = near ? (placed - target.midi) * 100 : null;
    if (near && singing()) {
      lane.recent = lane.recent.filter(r => r.index === index && t - r.t < 0.25);
      lane.recent.push({ index, t, cents });
      cents = lane.recent.reduce((s, r) => s + r.cents, 0) / lane.recent.length;
    }
    // Red means "this would break your combo", and only once it has lasted, so slides and late changes don't flash.
    let tone = near ? toneOf(cents, lane.judge.level) : inside ? 'bad' : null;
    if (tone !== 'bad' || !inside) lane.wrongSince = null;
    else if (t - (lane.wrongSince ??= t) < 0.2) tone = near ? 'close' : null;
    if (tone === 'bad' && !inside) tone = null;
    lane.trace.push(...lane.steady.push({ t, midi: placed, beat: t / g.secPerBeat, step: stepForPitch(placed, target, g.sharps), tone }));
    if (lane.trace.length > 5000) lane.trace.splice(0, 1500);   // a page of music shows a while of it
  }
  for (const { index: i, result } of lane.judge.push({ t, midi, rms })) {
    land(lane, i, result);
    drawHud();
  }
}

// Practice: the clock stops at each note until it is played, and nothing is scored.
const waitingFor = lane => lane.notes[lane.judge.results.length];
const gate = g => Math.min(...g.lanes.map(l => waitingFor(l)?.start ?? Infinity));
function seek(lane, now, midi, rms) {
  const g = game, t = ctx.currentTime, i = lane.judge.results.length, note = lane.notes[i], prev = lane.notes[i - 1];
  const here = now >= (note?.start ?? Infinity) - 1e-6, target = here || !prev ? note : prev;
  const shift = midi === null ? 0 : lane.steady.octave(midi, target), placed = midi === null ? null : midi - shift;
  if (!g.group) showTuner($('playTuner'), midi, target && { midi: target.midi + shift, name: shift ? null : target.name }, g.sharps);
  if (placed !== null) {
    const cents = target && Math.abs(placed - target.midi) < 1 ? (placed - target.midi) * 100 : null;
    for (const p of lane.steady.push({ t, midi: placed, beat: now / g.secPerBeat, step: stepForPitch(placed, target, g.sharps), tone: cents === null ? null : toneOf(cents, lane.judge.level) })) {
      // While the clock is stopped the line has nowhere to go, so only its tip moves.
      if (lane.trace.length && Math.abs(lane.trace[lane.trace.length - 1].beat - p.beat) < 1e-6) lane.trace.pop();
      lane.trace.push(p);
    }
    if (lane.trace.length > 5000) lane.trace.splice(0, 1500);
  }
  if (!note) return;
  if (here) lane.arrived ??= t;
  // Playing ahead of the line is fine once the last note is half over: the line catches up.
  const repeated = n => n && note && (lane.judge.level.anyOctave ? (n.midi - note.midi) % 12 === 0 : n.midi === note.midi);
  const early = !here && !g.group && prev && !repeated(prev) && now >= (prev.start + prev.end) / 2;
  const got = lane.seeker.push({ t, midi, rms }, note, here ? t - lane.arrived : 0);
  if (!got || !(here || early)) return;
  if (!here) g.zero -= note.start - now;
  lane.waits.push({ name: note.name, wait: lane.arrived === null ? 0 : t - lane.arrived });
  lane.arrived = null;
  // Only used to colour the note in: there are no grades here.
  lane.judge.results.push({ hit: true, keeps: true, grade: 'great', score: 0, pitch: 0, rhythm: 0, cents: got.cents, timing: null, hold: 1, heard: null, vibrato: false });
  lane.view.burst(note.step, COLORS.great, 0.5, g.calm, note.beat);
  lane.seeker.next(repeated(lane.notes[i + 1]));
}

// Holding the open C string mid-song starts again, unless a low C belongs there.
function listenForRestart(t, now, { midi, rms }) {
  const g = game, { notes, judge } = g.lanes[0], i = judge.results.length, low = STRINGS.C;
  const isC = n => n && (judge.level.anyOctave ? n.midi % 12 === low % 12 : n.midi === low);
  const due = g.practice ? notes.slice(Math.max(0, i - 1), i + 2).some(isC) : notes.some(n => isC(n) && t > n.start - 0.5 && t < n.end + 0.5);
  const target = g.practice ? notes[i] : notes.find(n => t >= n.start && t < n.end);
  if (midi !== null && target && Math.abs(midi - target.midi) < 0.5) g.loud = Math.max(g.loud, rms);
  // A new listener ignores a string that is already sounding, so a C from the tune can ring on.
  if (due) { g.restartKey = null; return; }
  g.restartKey ??= new StringKeys({ [low]: 0.8 });
  // The piano's own low C can reach the mic, so this has to be about as loud as the playing so far.
  const beat = now / g.secPerBeat, pianoC = g.piano.some(n => n.midi <= low && n.midi % 12 === low % 12 && beat >= n.beat && beat < n.beat + n.beats + 1);
  const enough = g.loud ? rms >= g.loud * 0.5 : !pianoC;
  const got = g.restartKey.push({ t: ctx.currentTime, midi: enough ? midi : null, rms });
  if (got && !got.repeat) begin(false, g.loop?.phrase, g.loop?.speed);
}

function step() {
  const g = game, real = ctx.currentTime;
  if (g.practice) g.zero = Math.max(g.zero, real - gate(g));   // hold the clock at the note being waited for
  // `sent` is where the sound has got to; `now` is what is coming out of the speakers, which the line and the
  // scoring follow. The browser's figure wobbles, so ease towards it.
  if (!g.practice) g.delay += (speakerDelay() - g.delay) * 0.02;
  const sent = real - g.zero, now = sent - g.delay, beat = now / g.secPerBeat, ahead = g.practice ? 1e-6 : 0.3;

  // Schedule sound slightly ahead so it stays steady if a frame is slow.
  while (!g.practice && g.nextClick < g.totalBeats && g.nextClick * g.secPerBeat < sent + ahead) {
    const inBar = ((g.nextClick % g.beatsPerBar) + g.beatsPerBar) % g.beatsPerBar;
    if (settings.click || g.nextClick < 0) playClick(Math.max(ctx.currentTime, g.zero + g.nextClick * g.secPerBeat), inBar === 0, g.out);
    g.nextClick += g.pulse;
  }
  if (g.demo || settings.guide) g.lanes.forEach((lane, i) => {
    if (g.demo && g.group && settings.hearPart !== 'all' && Number(settings.hearPart) !== i) return;
    while (lane.nextTone < lane.notes.length && lane.notes[lane.nextTone].start < sent + ahead) {
      const n = lane.notes[lane.nextTone++];
      const at = Math.max(ctx.currentTime, g.zero + n.start);
      if (g.orchestra) playOrchestra(ctx, lane.lead, n.midi, at, n.end - n.start, 0.95, tuning(), g.toneOut, true);
      else playPiano(ctx, n.midi, at, n.end - n.start, 0.95, tuning(), g.toneOut);
    }
  });
  while (g.nextPiano < g.piano.length && g.piano[g.nextPiano].beat * g.secPerBeat < sent + ahead) {
    const n = g.piano[g.nextPiano++];
    // Hands aren't machines: chords roll slightly from the bottom, and touch varies a little.
    const loose = (n.midi - 36) * 0.0006 + Math.random() * 0.008, touch = n.vel * (0.93 + Math.random() * 0.14);
    const at = Math.max(ctx.currentTime, g.zero + n.beat * g.secPerBeat + loose), lasts = n.beats * g.secPerBeat;
    if (n.on) playOrchestra(ctx, n.on, n.midi, at, lasts, touch, tuning(), g.pianoOut);
    else playPiano(ctx, n.midi, at, lasts, touch, tuning(), g.pianoOut);
  }

  if (!g.demo && real - g.lastFrame >= 0.01) {
    g.lastFrame = real;
    if (g.group) {
      const t = now - GROUP_CENTER - settings.offset / 1000;
      const targets = g.lanes.map(l => {
        const n = g.practice ? waitingFor(l) : l.notes.find(n => t < n.end);
        return n && (g.practice ? now : t) > n.start - 0.15 ? n.midi : null;
      });
      analyser.getFloatTimeDomainData(samples);
      const heard = listenForParts(samples, ctx.sampleRate, targets, settings.a4);
      g.lanes.forEach((lane, i) => g.practice ? seek(lane, now, heard.parts[i], heard.rms) : follow(lane, t, heard.parts[i], heard.rms));
    } else {
      // A cello's other strings ring on, so say which note is due.
      const t = g.practice ? now : now - WINDOW_CENTER - settings.offset / 1000;
      const heard = hear(g.reach, undefined, settings.mode === 'cello' ? g.lanes[0].judge.expecting(t, m => midiToFreq(m, tuning())) : []);
      if (g.practice) seek(g.lanes[0], now, heard.midi, heard.rms); else follow(g.lanes[0], t, heard.midi, heard.rms);
      if (settings.mode === 'cello' && !starting) listenForRestart(t, now, heard);
    }
  }

  const left = Math.ceil(-beat / g.pulse - 1e-6);
  const cover = left > 0 && left <= g.countIn / g.pulse ? String((g.countIn / g.pulse - left) % (g.beatsPerBar / g.pulse) + 1) : '';
  if ($('cover').textContent !== cover) $('cover').textContent = cover;

  // Two staves have room for note names as well as words; more don't.
  const hints = settings.hints && (ocarina() ? 'tabs' : !singing() ? 'fingers' : g.lanes.length > 2 ? false : 'names');
  const page = settings.page && !g.group;   // several parts scroll together instead
  const sizes = page ? [] : g.lanes.map(l => l.view.measure(l.song, hints, l.treble));
  const size = page ? null : { g: Math.min(...sizes.map(s => s.g)), spread: Math.max(...sizes.map(s => s.spread)) };
  for (const l of g.lanes) {
    l.popups = l.popups.filter(p => real - p.at < 0.9);
    const liveIndex = g.demo ? l.notes.findIndex(n => now >= n.start && now < n.end) : l.live && real - l.live.at < 0.1 ? l.live.index : -1;
    l.view[page ? 'drawPage' : 'draw']({
      song: l.song, now: beat, results: l.judge.results, trace: l.trace, hints, treble: l.treble, liveIndex, size, combo: l.judge.streak, danger: !g.demo && !g.practice && !g.loop && settings.death !== 'never' && g.health.value <= 0.25, runs: l.runs, calm: g.calm,
      popups: l.popups.map(p => ({ ...p, age: (real - p.at) / 0.9 })),
    });
  }

  if (g.demo) {
    const end = Math.max(...g.lanes.map(l => l.notes[l.notes.length - 1].end));
    if (now > end + 0.4) { stopGame(); openSetup(); }
  } else if (g.practice) {
    if (gate(g) === Infinity && now > Math.max(...g.lanes.map(l => l.notes[l.notes.length - 1].end))) g.loop ? nextPass() : finishPractice();
  } else if (g.health.dead && settings.death === 'end') finish(true);
  else if (g.lanes.every(l => l.judge.done)) g.loop ? nextPass() : finish(g.health.dead);
}

let tick = 0;
function loop() {
  requestAnimationFrame(loop);
  if (screen === 'play' && game && !game.paused && ctx.state === 'running') step();
  else if (keys && !starting && !$('editor').open && stream?.active && ctx?.state === 'running') listenForStrings();
  else if (matching && stream?.active && ctx.state === 'running') listenForMatch();
  else if (screen === 'tuner' && stream?.active && ctx?.state === 'running' && tick++ % 4 === 0) showTuner($('menuTuner'), hear().midi);
}

// ---------- results ----------
const make = (tag, text = '', cls = '') => Object.assign(document.createElement(tag), { textContent: text, className: cls });
const pct = x => Math.round(100 * x);

function tipsFor(s, judge, notes) {
  if (!s.hits) return ['No matching notes were heard. Use the tuner on the title screen to check that the mic picks you up.'];
  const ms = s.timing === null ? 0 : Math.round(s.timing * 1000);
  const tips = [Math.abs(s.cents) < 5 ? 'Intonation was centered overall.' : `Typically ${Math.abs(Math.round(s.cents))} cents ${s.cents < 0 ? 'flat' : 'sharp'}.`];
  if (s.timedNotes) tips.push(Math.abs(ms) < 25 ? 'Timing was centered on the beat.' : `Typically came in ${Math.abs(ms)} ms ${ms < 0 ? 'early' : 'late'}.`);
  const byName = {};
  judge.results.forEach((r, i) => (byName[notes[i].name] ??= []).push(r.pitch));
  const weak = Object.entries(byName).map(([n, a]) => [n, a.reduce((x, y) => x + y) / a.length]).filter(x => x[1] < 0.6).sort((a, b) => a[1] - b[1]).slice(0, 3);
  if (weak.length) tips.push(`Pitch to practise: ${weak.map(w => w[0]).join(', ')}.`);
  return tips;
}

function noteStrip(judge, notes, sharps) {
  const list = make('ol', '', 'strip'), signed = (x, u) => (x > 0 ? '+' : '') + Math.round(x) + u;
  list.setAttribute('aria-label', 'Every note');
  list.append(...judge.results.map((r, i) => {
    const li = make('li', '', r.grade);
    li.append(make('b', notes[i].name), r.hit ? signed(r.cents, '¢') : r.heard !== null ? `heard ${midiName(r.heard, sharps)}` : 'missed',
      document.createElement('br'), r.hit ? (r.timing === null ? 'no restart' : signed(r.timing * 1000, ' ms')) : '');
    return li;
  }));
  return list;
}

// How each phrase went, for the results. Picking one practises it on repeat.
const PHRASE_SPEEDS = ['slow', 'full'];
let phrases = [];
function ratePhrases(lanes, sharps) {
  // In a round everyone is somewhere else in the song, so its phrases can't be lifted out.
  const list = lanes.length > 1 && song.raw.round ? [] : phrasesOf(song);
  phrases = list.map((p, i) => {
    const played = lanes.flatMap(l => l.judge.results.filter((_, k) => within(l.notes[k], p)));
    const mean = k => (played.length ? played.reduce((s, r) => s + r[k], 0) / played.length : null);
    const words = song.notes.filter(n => n.word && within(n, p)).map(n => n.word).join(' ').replace(/- /g, '').split(' ').filter(Boolean);
    const first = lanes[0].notes.filter(n => within(n, p)).slice(0, 4).map(n => midiName(n.midi, sharps)).join(' ');
    return {
      ...p, practised: {}, name: `Phrase ${i + 1}`, accuracy: mean('score'), pitch: mean('pitch'), rhythm: mean('rhythm'),
      waited: lanes.reduce((s, l) => s + l.waits.reduce((t, w, k) => t + (within(l.notes[k], p) ? w.wait : 0), 0), 0),
      start: words.length ? `"${words.slice(0, 5).join(' ')}${words.length > 5 ? '…' : ''}"` : `Starts ${first}`,
    };
  });
  phrases.waits = lanes.some(l => l.waits.length);   // from Practice speed, which has no scores
}

function drawPhrases() {
  const rated = phrases.filter(p => p.accuracy !== null), { waits } = phrases;
  const worst = !phrases.length ? null : waits ? phrases.reduce((a, b) => (b.waited > a.waited ? b : a)) : rated.length ? rated.reduce((a, b) => (b.accuracy < a.accuracy ? b : a)) : null;
  const marked = worst && phrases.length > 1 && (waits ? worst.waited > 1.5 : worst.accuracy < 0.9) ? worst : null;
  $('phraseBox').hidden = !phrases.length;
  $('phraseHelp').textContent = 'Play any of them on repeat until you press Done.';
  $('phrases').replaceChildren(...phrases.map(p => {
    const card = make('div', '', p === marked ? 'phrase worst' : 'phrase'), a = p.accuracy, row = make('div', '', 'row');
    const score = waits ? `${p.waited.toFixed(1)} s` : a === null ? '–' : pct(a) + '%';
    row.append(...PHRASE_SPEEDS.map(speed => {
      const b = make('button', `Practice ${SPEEDS[speed].label.toLowerCase()}`), best = p.practised[speed];
      b.type = 'button';
      b.setAttribute('aria-label', `${p.name}, practice ${SPEEDS[speed].label.toLowerCase()}`);
      if (best !== undefined) b.append(make('small', `Best ${pct(best)}%`));
      b.onclick = () => begin(false, p, speed);
      return b;
    }));
    card.append(make('b', p === marked ? `${p.name}, needs the most work` : p.name), make('strong', score, waits || a === null ? 'num' : `num ${a >= 0.85 ? 'good' : a >= 0.65 ? 'fair' : 'poor'}`),
      make('span', `${p.firstBar === p.lastBar ? `Bar ${p.firstBar}` : `Bars ${p.firstBar} to ${p.lastBar}`}. ${p.start}`),
      make('span', waits ? 'spent finding notes' : a === null ? 'Not reached' : `Pitch ${pct(p.pitch)}%, rhythm ${pct(p.rhythm)}%`), row);
    return card;
  }));
}

// Practice ends without a grade: just which notes took some finding.
function finishPractice() {
  const waits = {}, count = game.lanes.reduce((s, l) => s + l.notes.length, 0);
  for (const { name, wait } of game.lanes.flatMap(l => l.waits)) (waits[name] ??= []).push(wait);
  ratePhrases(game.lanes, game.sharps);
  const slow = Object.entries(waits).map(([name, a]) => [name, a.reduce((x, y) => x + y) / a.length]).filter(x => x[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]);
  stopGame();
  $('resTitle').textContent = `${song.title}, practice`;
  $('banner').textContent = `You played all ${count} notes.${slow.length ? ` Slowest to find: ${slow.join(', ')}.` : ''}`;
  $('unsaved').hidden = $('fixDelay').hidden = true;
  $('moreScores').replaceChildren(); $('reports').replaceChildren();
  $('record').hidden = true;
  showResults(false);
}

function showResults(graded) {
  for (const id of ['letter', 'scores', 'tally']) $(id).hidden = !graded;
  $('notesBox').hidden = !graded && !phrases.length;
  show('results');
  drawAgain();
  $('again').focus();
}

// The speed can be changed here, ready for playing again.
function drawAgain() {
  drawSpeeds('againSpeeds');
  nameButton('again', 'Play again', 'C');
  drawPhrases();
}

function finish(failed) {
  const { lanes, sharps, group } = game, all = lanes.map(l => l.judge.summary());
  const mean = k => all.reduce((s, x) => s + x[k], 0) / all.length, sum = k => all.reduce((s, x) => s + x[k], 0);
  stopGame();
  const score = pct(mean('accuracy')), points = sum('points');
  const results = lanes.flatMap(l => l.judge.results), fullCombo = !failed && results.every(r => r.keeps), allPerfect = !failed && results.every(r => r.grade === 'perfect');
  const letter = letterGrade(mean('accuracy'), { fullCombo, allPerfect, failed }), runsHit = lanes.reduce((s, l) => s + (l.runsHit ?? 0), 0);
  let run = null, before = 0;
  if (song.id !== SIGHT) {
    before = allScores()[scoreKey(song)]?.[settings.speed]?.points ?? 0;
    run = addRun(allScores(), scoreKey(song), settings.speed, { points, accuracy: score, letter });
    $('unsaved').hidden = failed || store.set('scores', run.scores);
  } else $('unsaved').hidden = true;
  $('resTitle').textContent = `${song.title}, ${SPEEDS[settings.speed].label.toLowerCase()}`;
  $('letter').textContent = letter; $('letter').className = letter;
  $('letter').setAttribute('aria-label', `Grade ${letter}`);
  $('banner').textContent = failed ? `${results.length < sum('total') ? `You made it ${pct(results.length / sum('total'))}% of the way.` : 'You reached the end, but your health ran out.'} Try again?` : allPerfect ? 'ALL PERFECT!' : fullCombo ? 'FULL COMBO!' : 'Song cleared!';
  $('tally').replaceChildren(...Object.entries(WORDS).map(([grade, word]) => {
    const li = make('li', word.replace('!', ''));
    li.style.color = COLORS[grade];
    li.append(make('b', String(results.filter(r => r.grade === grade).length), 'num'));
    return li;
  }));
  const stats = list => list.map(([v, k]) => {
    const d = make('div', '', 'stat');
    d.append(make('b', v, 'num'), make('span', k));
    return d;
  });
  $('scores').replaceChildren(...stats([
    [points.toLocaleString(), 'points'], ...(run?.entry ? [[run.entry.points.toLocaleString(), 'high score']] : []),
    [score + '%', group ? 'accuracy together' : 'accuracy'], ...(group ? [] : [[all[0].bestStreak, 'best combo']]),
  ]));
  $('moreScores').replaceChildren(...stats([
    [pct(mean('pitch')) + '%', 'pitch'], [pct(mean('rhythm')) + '%', 'rhythm'], [`${sum('hits')}/${sum('total')}`, 'notes hit'],
    ...(lanes.some(l => l.runs.size) ? [[`${runsHit}/${lanes.reduce((s, l) => s + l.runs.size, 0)}`, 'runs']] : []),
    ...(singing() && !group ? [[all[0].vibrato, 'notes with vibrato']] : []),
  ]));

  $('reports').replaceChildren(...lanes.flatMap((l, i) => {
    const s = all[i], tips = make('ul', '', 'advice');
    tips.append(...tipsFor(s, l.judge, l.notes).map(t => make('li', t)));
    const title = group ? [make('h3', `${l.name}: ${pct(s.accuracy)}% (pitch ${pct(s.pitch)}%, rhythm ${pct(s.rhythm)}%)`)] : [];
    return [...title, tips, noteStrip(l.judge, l.notes, sharps)];
  }));

  ratePhrases(lanes, sharps);
  $('record').hidden = !run?.record;
  $('record').classList.add('fresh');
  $('recordBy').textContent = before ? `${(points - before).toLocaleString()} more than your old best of ${before.toLocaleString()}` : 'Your first score at this speed';

  // A steady early or late bias is more likely mic delay than the players.
  const timed = all.filter(s => s.timedNotes >= 6), ms = timed.length ? Math.round(1000 * median(timed.map(s => s.timing))) : 0;
  const fixed = Math.max(0, Math.min(400, Math.round((settings.offset + ms) / 5) * 5));
  $('fixDelay').hidden = Math.abs(ms) < 25 || fixed === settings.offset;
  $('fixDelay').textContent = `Set mic delay to ${fixed} ms`;
  $('fixDelay').onclick = () => { settings.offset = fixed; save(); $('fixDelay').hidden = true; };
  showResults(true);
  if (run?.record) { countUp($('scores').querySelector('b'), before, points); $('letter').classList.add('slam'); }
  if (run?.record || fullCombo) { party(allPerfect || fullCombo ? 'huge' : 'big'); fanfare(); }
}

// Roll the points up from the old best.
function countUp(el, from, to) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const start = performance.now(), turn = now => {
    if (!el.isConnected) return;
    const x = Math.max(0, Math.min(1, (now - start) / 1400));
    el.textContent = Math.round(from + (to - from) * (1 - (1 - x) ** 3)).toLocaleString();
    if (x < 1) requestAnimationFrame(turn);
  };
  turn(start);
}

// A quick flourish on the piano, as loud as the accompaniment.
function fanfare() {
  if (!settings.piano) return;
  const out = new GainNode(ctx, { gain: (settings.piano / 100) ** 2 * 2 }), from = ctx.currentTime + 0.1;
  out.connect(ctx.destination);
  [67, 72, 76, 79, 84].forEach((m, i) => playPiano(ctx, m, from + i * 0.09, 0.3, 0.8, tuning(), out));
  for (const m of [72, 76, 79, 84]) playPiano(ctx, m, from + 0.62, 0.9, 0.95, tuning(), out);
  quietUntil = from + 1.9;   // or the mic could take it for a string
}

function leave() {
  const { phrase, speed } = game?.loop ?? {};
  stopGame();
  if (!phrase) return openSetup();
  // Back to the results the phrase was picked from.
  $('record').classList.remove('fresh'); $('letter').classList.remove('slam');   // no second celebration
  show('results'); drawAgain();
  $('notesBox').open = true;
  $('phrases').children[phrases.indexOf(phrase)]?.querySelectorAll('button')[PHRASE_SPEEDS.indexOf(speed)]?.focus();
}
$('pause').onclick = () => togglePause();
$('restart').onclick = () => begin(game.demo, game.loop?.phrase, game.loop?.speed);
$('quit').onclick = leave;
$('back').onclick = openPick;
$('again').onclick = () => begin(false);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && goBack[screen] && !$('editor').open && e.target.tagName !== 'SELECT') goBack[screen]();
  if (screen !== 'play') return;
  if (e.key === 'Escape') return leave();
  if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); togglePause(); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) togglePause(true); });

for (const k of document.querySelectorAll('kbd[data-string]')) k.replaceWith(badge(k.dataset.string));
recallSong();
show('home');
loop();

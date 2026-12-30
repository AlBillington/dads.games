import { detectPitch, freqToMidi, WINDOW_CENTER } from './pitch.js';
import { listenForParts, GROUP_CENTER } from './multi.js';
import { makeParts } from './parts.js';
import { Judge, LEVELS, rulesFor, median, toneOf } from './judge.js';
import { SteadyLine } from './line.js';
import { SONGS, KEYS, keyLabel, arrange, sightReading, midiName } from './songs.js';
import { VOCALS, arrangeVocal } from './vocals.js';
import { KINDS, ocarinaSongs, forOcarina, keysFor } from './ocarina.js';
import { parseSong, forCello, TEMPLATE } from './mine.js';
import { pianoPart, playPiano, loadPiano, makeHall } from './piano.js';
import { Health, noteRuns, letterGrade, WORDS, RUN_BONUS, DEATHS } from './arena.js';
import { SPEEDS, bpmAt, addRun, fromOldBests, dropModerate } from './scores.js';
import { StaffView, stepForPitch, COLORS } from './staff.js';

const $ = id => document.getElementById(id);
// Saved in this browser. If storage is blocked, things last until the page closes.
const unsaved = {};
const store = {
  // Saved under the game's first name, so renaming it didn't lose anyone's scores.
  get(k, d) { if (k in unsaved) return unsaved[k]; try { return JSON.parse(localStorage.getItem('cello-hero.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('cello-hero.' + k, JSON.stringify(v)); delete unsaved[k]; return true; } catch { unsaved[k] = v; return false; } },
};
const settings = {
  mode: 'cello', speed: 'slow', level: 'relaxed', anyOctave: false, key: null, octaveUp: false, treble: false, trebleVoice: true, ocarina: 'c', singers: {}, partOctaves: [0, 0, 0, 0], hearPart: 'all', death: 'end', hints: true, click: true, guide: false, piano: 50, offset: 60, a4: 440, mic: '',
  ...store.get('settings', {}),
};
if (settings.noFail) settings.death = 'never';   // from before there was a choice
delete settings.noFail;
if (!(settings.speed in SPEEDS)) settings.speed = 'slow';
if (!(settings.ocarina in KINDS)) settings.ocarina = 'c';
const save = () => store.set('settings', settings);

// ---------- audio ----------
let ctx, analyser, stream, source, samples, lowpass;

async function openAudio() {
  ctx ??= new AudioContext({ latencyHint: 'interactive' });
  if (ctx.state !== 'running') await ctx.resume();
  loadPiano(ctx);
}

async function openMic() {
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
function tuneMic(group = false) { if (lowpass) lowpass.frequency.value = group || ocarina() ? 3500 : 1300; }

function closeMic() {
  stream?.getTracks().forEach(t => t.stop());
  source?.disconnect();
  stream = source = null;
}

function hear() {
  analyser.getFloatTimeDomainData(samples);
  const p = detectPitch(samples, ctx.sampleRate, ocarina() ? KINDS[settings.ocarina].maxFreq : undefined);
  return { midi: p.freq ? freqToMidi(p.freq, settings.a4) : null, rms: p.rms };
}

function playClick(at, accent, out) {
  const osc = new OscillatorNode(ctx, { frequency: accent ? 3200 : 2400 }), g = new GainNode(ctx, { gain: 0 });
  g.gain.setValueAtTime(accent ? 0.35 : 0.2, at);
  g.gain.exponentialRampToValueAtTime(0.001, at + 0.04);
  osc.connect(g).connect(out); osc.start(at); osc.stop(at + 0.05);
}

// ---------- shared UI ----------
const SCREENS = ['home', 'pick', 'setup', 'tuner', 'options', 'play', 'results'];
let screen = 'home';
function show(name, focus) {
  screen = name;
  for (const id of SCREENS) $(id).hidden = id !== name;
  $('error').hidden = true;
  window.scrollTo(0, 0);
  if (focus) $(focus).focus();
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

const speedOf = s => bpmAt(s, settings.speed);

// Songs the player added, kept as text in this browser.
let mine = [];
function loadMine() {
  mine = store.get('mine', []).flatMap(text => { try { return [{ text, sung: parseSong(text) }]; } catch { return []; } })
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
    if (!Object.values(saved).some(s => s.moderate)) return saved;
    const moved = dropModerate(saved);
    store.set('scores', moved);
    return moved;
  }
  const old = fromOldBests(store.get('best', {}), settings.speeds ?? {}, [...SONGS, ...VOCALS, ...mine.map(m => m.sung)]);
  store.set('scores', old);
  return old;
}

const cell = (tag, text, cls = '') => Object.assign(document.createElement(tag), { textContent: text, className: cls });

// Level select: every song with its grade at each speed.
function openPick() {
  const scores = allScores();
  $('pickTitle').textContent = singing() ? 'Choose a song' : 'Choose a tune';
  $('intro').textContent = singing() ? `Sing the words as they reach the line${settings.anyOctave ? ', in any octave' : ''}. A little vibrato on long notes earns extra points.`
    : ocarina() ? `Filled holes are covered. A 12-hole ocarina in ${KINDS[settings.ocarina].label[0]} plays ${KINDS[settings.ocarina].range}. If yours sounds in another octave, turn on "Accept any octave" in Options.`
    : 'Play each note as it reaches the line.';
  $('ocarinaRow').hidden = !ocarina(); $('ocarina').value = settings.ocarina;
  const list = settings.mode !== 'cello' ? songList() : [...songList(), { id: SIGHT, title: 'Sight-reading', by: 'A new tune every time', level: 3 }];
  $('songs').replaceChildren(...list.map(s => {
    const b = cell('button', '', 'song');
    b.type = 'button';
    b.append(cell('b', s.title), cell('span', `${['My song', 'Beginner', 'Easy', 'Medium', 'Hard'][s.level]}, ${s.by}`));
    if (s.id !== SIGHT) {
      const grades = cell('div', '', 'grades');
      grades.append(...Object.entries(SPEEDS).map(([speed, { label }]) => {
        const one = cell('div', ''), got = scores[scoreKey(s)]?.[speed];
        one.append(cell('small', label), cell('strong', got ? got.letter : '–', got ? '' : 'none'));
        return one;
      }));
      b.append(grades);
    }
    b.onclick = () => {
      song = s.id === SIGHT ? sightReading() : s;
      store.set(slot(), s.id);
      openSetup();
    };
    return b;
  }));
  show('pick');
}

function openSetup() { drawSetup(); show('setup', 'start'); }

function drawSetup() {
  const mark = allScores()[scoreKey(song)] ?? {};
  $('setupTitle').textContent = song.title;
  $('setupBy').textContent = song.by;
  $('speeds').replaceChildren(...Object.entries(SPEEDS).map(([speed, { label }], i) => {
    const b = cell('button', ''), got = mark[speed];
    b.type = 'button';
    b.setAttribute('aria-pressed', speed === settings.speed);
    b.append(cell('b', label), cell('span', `${bpmAt(song, speed)} bpm`, 'num'));
    if (song.id !== SIGHT) b.append(cell('span', got ? got.points ? got.points.toLocaleString() : got.letter : '–', 'high num'),
      cell('span', !got ? 'No score yet' : got.accuracy ? `High score, ${got.points ? got.letter + ' ' : ''}${got.accuracy}%` : `High score, ${got.letter}`));
    b.onclick = () => { settings.speed = speed; save(); drawSetup(); $('speeds').children[i].focus(); };
    return b;
  }));
  $('start').textContent = singing() ? 'Sing' : 'Play'; $('listen').textContent = 'Hear it first';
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
  $('singersHelp').textContent = !canSplit(song) ? 'Add chords to this song to sing it in parts.'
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
$('ocarina').onchange = e => { settings.ocarina = e.target.value; settings.key = null; save(); recallSong(); openPick(); $('ocarina').focus(); };
$('key').onchange = e => { settings.key = e.target.value === '' ? null : Number(e.target.value); save(); drawSetup(); };
$('octaveUp').onchange = e => { settings.octaveUp = e.target.checked; save(); drawSetup(); };

// ---------- options ----------
const TOGGLES = ['anyOctave', 'hints', 'treble', 'trebleVoice', 'click', 'guide'];
function drawOptions() {
  $('offset').value = settings.offset; $('offsetOut').textContent = settings.offset + ' ms';
  $('piano').value = settings.piano; $('pianoOut').textContent = settings.piano ? settings.piano + '%' : 'Off';
  $('level').value = settings.level; $('death').value = settings.death; $('a4').value = settings.a4;
  for (const k of TOGGLES) $(k).checked = settings[k];
  $('resetScores').disabled = !Object.keys(allScores()).length;
}
$('level').append(...Object.entries(LEVELS).map(([k, v]) => new Option(v.label, k)));
$('death').append(...Object.entries(DEATHS).map(([k, label]) => new Option(label, k)));
$('death').onchange = e => { settings.death = e.target.value; save(); };
$('level').onchange = e => { settings.level = e.target.value; save(); };
for (const k of TOGGLES) $(k).onchange = e => { settings[k] = e.target.checked; save(); };
for (const k of ['offset', 'piano']) $(k).oninput = e => { settings[k] = Number(e.target.value); save(); drawOptions(); };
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
function openMode(mode) { settings.mode = mode; save(); recallSong(); openPick(); }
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
  $('edDelete').hidden = text === null;
  edError('');
  $('editor').showModal();
}
function keepMine(texts) {
  store.set('mine', texts);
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
  if (!mine.some(m => m.sung.id === parsed.id) || !store.get('mine', []).includes(text)) return edError('This browser is blocking storage, so the song can\'t be saved.');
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
    canvas.setAttribute('aria-label', name ? `Scrolling staff for ${name}` : 'Scrolling music staff');
    label.className = 'num'; label.textContent = name;
    row.append(canvas, label);
    $('lanes').append(row);
    const average = line.notes.reduce((s, n) => s + n.midi, 0) / line.notes.length;
    return {
      name, label, song: line, notes: line.notes, view: new StaffView(canvas),
      treble: inTreble() && !(lines.length > 1 && average < 52),   // low parts read better in bass clef
      judge: new Judge(line.notes, rulesFor(settings.level, { voice: singing(), group: lines.length > 1, anyOctave: settings.anyOctave })),
      trace: [], steady: new SteadyLine(lines.length === 1 && settings.anyOctave), popups: [], live: null, recent: [], nextTone: 0, runs: noteRuns(line.notes),
    };
  });
}

async function begin(demo) {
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

  const secPerBeat = 60 / speedOf(song), arranged = singing() ? arrangeVocal(song, settings.key) : arrange(song, chosenKey() ?? song.sharps, settings.octaveUp && settings.mode === 'cello');
  const split = singerCount() > 1 ? makeParts(arranged, singerCount(), settings.partOctaves) : null;
  const lines = (split ? split.parts : [{ name: '', song: arranged }]).map(p => ({
    name: p.name,
    song: { ...p.song, secPerBeat, notes: p.song.notes.map(n => Object.assign(n, { start: n.beat * secPerBeat, end: (n.beat + n.beats) * secPerBeat })) },
  }));
  const backing = split ? split.backing : arranged, group = lines.length > 1;
  // One bar of count-in, or more when bars go by quickly.
  const countIn = song.beatsPerBar * Math.ceil(2.6 / (song.beatsPerBar * secPerBeat));
  const out = new GainNode(ctx, { gain: 1 }); out.connect(ctx.destination);
  const pianoOut = new GainNode(ctx, { gain: (settings.piano / 100) ** 2 * 2 }); pianoOut.connect(makeHall(ctx, out));
  const toneOut = new GainNode(ctx, { gain: 1 / Math.sqrt(lines.length) }); toneOut.connect(out);
  tuneMic(group);
  game = {
    demo, group, secPerBeat, countIn, out, pianoOut, toneOut, lanes: makeLanes(lines, demo),
    health: new Health(settings.level, lines.length, settings.death !== 'never'), calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
    beatsPerBar: song.beatsPerBar, totalBeats: lines[0].song.totalBeats, sharps: arranged.sharps,
    zero: ctx.currentTime + countIn * secPerBeat + 0.3,
    nextClick: -countIn, piano: settings.piano ? pianoPart(backing) : [], nextPiano: 0, lastFrame: -99, paused: false,
  };
  const from = game.zero - countIn * secPerBeat;
  if (group && !demo) {
    // Starting notes, lowest first, held as a chord and gone before the first beat.
    const firsts = [...new Set(lines.map(l => l.song.notes[0].midi))].sort((a, b) => a - b);
    firsts.forEach((m, i) => playPiano(ctx, m, from + i * 0.35, countIn * secPerBeat - 0.7 - i * 0.35, 1, settings.a4, out));
  } else if (singing() && !demo) {
    // Starting note, gone before the first beat: as written, or in a middling octave if any will do.
    const first = arranged.notes[0].midi, pc = first % 12;
    playPiano(ctx, settings.anyOctave ? pc + (pc < 7 ? 60 : 48) : first, from, Math.min(1.6, (countIn - 1) * secPerBeat), 1, settings.a4, out);
  }
  $('title').textContent = `${song.title}, ${demo ? 'listening' : SPEEDS[settings.speed].label.toLowerCase()}`;
  $('playTuner').hidden = demo || group; $('healthRow').hidden = demo;
  document.querySelectorAll('.stat').forEach(e => (e.hidden = demo));
  $('streakStat').hidden = demo || group;
  $('pause').textContent = 'Pause'; $('cover').textContent = '';
  drawHud();
  show('play');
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
  const health = Math.round(100 * game.health.value);
  $('healthFill').style.width = health + '%';
  $('health').setAttribute('aria-valuenow', health);
  $('health').className = game.health.dead ? 'dead' : health <= 25 ? 'low' : health < 50 ? 'mid' : health === 100 ? 'max' : '';
  $('healthLabel').textContent = game.health.dead ? 'FAILED' : 'Health';
  $('acc').textContent = scores.length ? Math.round(scores.reduce((a, b) => a + b) / scores.length) + '%' : '–';
  if (game.group && !game.demo) for (const l of game.lanes) l.label.textContent = l.name + (soFar(l.judge) === null ? '' : ` ${soFar(l.judge)}%`);
}

// The small print under PERFECT or MISS: what to change, if anything.
const detail = (r, level) => {
  const plain = plainVerdict(r, level);
  return [['Perfect', 'Great', 'OK', 'Missed'].includes(plain) ? '' : plain, r.vibrato ? 'vibrato bonus' : ''].filter(Boolean).join(', ');
};

// One note has been judged: score it, light it up and move the health bar.
function land(lane, index, r, now) {
  const g = game, j = lane.judge, note = lane.notes[index], run = lane.runs.get(index);
  const before = g.health.value, lost = j.streak ? 0 : lane.combo ?? 0, small = detail(r, j.level).toLowerCase();
  g.health.take(r.grade);
  $('healthFill').className = '';
  if (g.health.value !== before) requestAnimationFrame(() => { $('healthFill').className = g.health.value > before ? 'heal' : 'hurt'; });
  lane.combo = j.streak;
  const combo = j.streak ? `${j.streak} COMBO` : lost >= 4 ? `${lost} combo lost` : '';
  lane.popups = [{ text: WORDS[r.grade], sub: [combo, small].filter(Boolean).join(', '), grade: r.grade, at: now }];
  if (r.keeps) lane.view.burst(note.step, COLORS[r.grade], r.grade === 'perfect' ? 1 : 0.5, g.calm);
  if (run && j.results.slice(run.from, index + 1).every(x => x.keeps)) {
    const bonus = run.length * RUN_BONUS * j.multiplier;
    j.points += bonus; lane.runsHit = (lane.runsHit ?? 0) + 1;
    lane.popups = [{ text: `RUN ×${run.length}!`, sub: `${combo}, +${bonus} points`, grade: 'run', at: now }];
    lane.view.burst(note.step, COLORS.run, 2, g.calm);
  } else if (j.streak && j.streak % 25 === 0) {
    lane.popups = [{ text: `${j.streak} COMBO!`, sub: WORDS[r.grade], grade: 'run', at: now }];
    lane.view.burst(note.step, COLORS.run, 2, g.calm);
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
function follow(lane, t, now, midi, rms) {
  const g = game, target = lane.notes.find(n => t < n.end), index = lane.notes.indexOf(target);
  // Draw a note played in another octave on the written one; the tuner names the real one.
  const shift = midi === null ? 0 : lane.steady.octave(midi, target);
  const placed = midi === null ? null : midi - shift;
  if (!g.group) showTuner($('playTuner'), midi, target && { midi: target.midi + shift, name: shift ? null : target.name }, g.sharps);
  if (placed !== null) {
    const near = target && Math.abs(placed - target.midi) < 1, inside = target && t >= target.start;
    if (near && t >= target.start && Math.abs(placed - target.midi) <= 0.4) lane.live = { index, now };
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
    if (lane.trace.length > 1200) lane.trace.splice(0, 400);
  }
  for (const { index: i, result } of lane.judge.push({ t, midi, rms })) {
    land(lane, i, result, now);
    drawHud();
  }
}

function step() {
  const g = game, now = ctx.currentTime - g.zero, beat = now / g.secPerBeat;

  // Schedule sound slightly ahead so it stays steady if a frame is slow.
  while (g.nextClick < g.totalBeats && g.nextClick * g.secPerBeat < now + 0.15) {
    const inBar = ((g.nextClick % g.beatsPerBar) + g.beatsPerBar) % g.beatsPerBar;
    if (settings.click || g.nextClick < 0) playClick(Math.max(ctx.currentTime, g.zero + g.nextClick * g.secPerBeat), inBar === 0, g.out);
    g.nextClick++;
  }
  if (g.demo || settings.guide) g.lanes.forEach((lane, i) => {
    if (g.demo && g.group && settings.hearPart !== 'all' && Number(settings.hearPart) !== i) return;
    while (lane.nextTone < lane.notes.length && lane.notes[lane.nextTone].start < now + 0.15) {
      const n = lane.notes[lane.nextTone++];
      playPiano(ctx, n.midi, Math.max(ctx.currentTime, g.zero + n.start), n.end - n.start, 0.95, settings.a4, g.toneOut);
    }
  });
  while (g.nextPiano < g.piano.length && g.piano[g.nextPiano].beat * g.secPerBeat < now + 0.15) {
    const n = g.piano[g.nextPiano++];
    // Hands aren't machines: chords roll slightly from the bottom, and touch varies a little.
    const loose = (n.midi - 36) * 0.0006 + Math.random() * 0.008, touch = n.vel * (0.93 + Math.random() * 0.14);
    playPiano(ctx, n.midi, Math.max(ctx.currentTime, g.zero + n.beat * g.secPerBeat + loose), n.beats * g.secPerBeat, touch, settings.a4, g.pianoOut);
  }

  if (!g.demo && now - g.lastFrame >= 0.01) {
    g.lastFrame = now;
    if (g.group) {
      const t = now - GROUP_CENTER - settings.offset / 1000;
      const targets = g.lanes.map(l => { const n = l.notes.find(n => t < n.end); return n && t > n.start - 0.15 ? n.midi : null; });
      analyser.getFloatTimeDomainData(samples);
      const heard = listenForParts(samples, ctx.sampleRate, targets, settings.a4);
      g.lanes.forEach((lane, i) => follow(lane, t, now, heard.parts[i], heard.rms));
    } else {
      const heard = hear();
      follow(g.lanes[0], now - WINDOW_CENTER - settings.offset / 1000, now, heard.midi, heard.rms);
    }
  }

  const left = Math.ceil(-beat - 1e-6);
  const cover = left > 0 && left <= g.countIn ? String((g.countIn - left) % g.beatsPerBar + 1) : '';
  if ($('cover').textContent !== cover) $('cover').textContent = cover;

  // Two staves have room for note names as well as words; more don't.
  const hints = settings.hints && (ocarina() ? 'tabs' : !singing() ? 'fingers' : g.lanes.length > 2 ? false : 'names');
  const sizes = g.lanes.map(l => l.view.measure(l.song, hints, l.treble));
  const size = { g: Math.min(...sizes.map(s => s.g)), spread: Math.max(...sizes.map(s => s.spread)) };
  for (const l of g.lanes) {
    l.popups = l.popups.filter(p => now - p.at < 0.9);
    const liveIndex = g.demo ? l.notes.findIndex(n => now >= n.start && now < n.end) : l.live && now - l.live.now < 0.1 ? l.live.index : -1;
    l.view.draw({
      song: l.song, now: beat, results: l.judge.results, trace: l.trace, hints, treble: l.treble, liveIndex, size, combo: l.judge.streak, danger: !g.demo && settings.death !== 'never' && g.health.value <= 0.25, runs: l.runs, calm: g.calm,
      popups: l.popups.map(p => ({ ...p, age: (now - p.at) / 0.9 })),
    });
  }

  if (g.demo) {
    const end = Math.max(...g.lanes.map(l => l.notes[l.notes.length - 1].end));
    if (now > end + 0.4) { stopGame(); openSetup(); }
  } else if (g.health.dead && settings.death === 'end') finish(true);
  else if (g.lanes.every(l => l.judge.done)) finish(g.health.dead);
}

let tick = 0;
function loop() {
  requestAnimationFrame(loop);
  if (screen === 'play' && game && !game.paused && ctx.state === 'running') step();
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

function finish(failed) {
  const { lanes, sharps, group } = game, all = lanes.map(l => l.judge.summary());
  const mean = k => all.reduce((s, x) => s + x[k], 0) / all.length, sum = k => all.reduce((s, x) => s + x[k], 0);
  stopGame();
  const score = pct(mean('accuracy')), points = sum('points');
  const results = lanes.flatMap(l => l.judge.results), fullCombo = !failed && results.every(r => r.keeps), allPerfect = !failed && results.every(r => r.grade === 'perfect');
  const letter = letterGrade(mean('accuracy'), { fullCombo, allPerfect, failed }), runsHit = lanes.reduce((s, l) => s + (l.runsHit ?? 0), 0);
  let run = null;
  if (song.id !== SIGHT) {
    run = addRun(allScores(), scoreKey(song), settings.speed, { points, accuracy: score, letter });
    $('unsaved').hidden = store.set('scores', run.scores);
  } else $('unsaved').hidden = true;
  $('resTitle').textContent = `${song.title}, ${SPEEDS[settings.speed].label.toLowerCase()}`;
  $('letter').textContent = letter; $('letter').className = letter;
  $('letter').setAttribute('aria-label', `Grade ${letter}`);
  $('banner').textContent = failed ? `${results.length < sum('total') ? `You made it ${pct(results.length / sum('total'))}% of the way.` : 'You reached the end, but your health ran out.'}${run?.record ? ' New high score!' : ' Try again?'}` : [allPerfect ? 'ALL PERFECT!' : fullCombo ? 'FULL COMBO!' : 'Song cleared!', run?.record ? 'New high score!' : ''].join(' ').trim();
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
    [points.toLocaleString(), 'points'], ...(run ? [[run.entry.points.toLocaleString(), 'high score']] : []),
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

  // A steady early or late bias is more likely mic delay than the players.
  const timed = all.filter(s => s.timedNotes >= 6), ms = timed.length ? Math.round(1000 * median(timed.map(s => s.timing))) : 0;
  const fixed = Math.max(0, Math.min(400, Math.round((settings.offset + ms) / 5) * 5));
  $('fixDelay').hidden = Math.abs(ms) < 25 || fixed === settings.offset;
  $('fixDelay').textContent = `Set mic delay to ${fixed} ms`;
  $('fixDelay').onclick = () => { settings.offset = fixed; save(); $('fixDelay').hidden = true; };
  show('results');
  $('again').focus();
}

const leave = () => { stopGame(); openSetup(); };
$('pause').onclick = () => togglePause();
$('restart').onclick = () => begin(game.demo);
$('quit').onclick = leave;
$('changeSpeed').onclick = openSetup;
$('back').onclick = openPick;
$('again').onclick = () => begin(false);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && goBack[screen] && !$('editor').open && e.target.tagName !== 'SELECT') goBack[screen]();
  if (screen !== 'play') return;
  if (e.key === 'Escape') return leave();
  if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); togglePause(); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) togglePause(true); });

recallSong();
show('home');
loop();

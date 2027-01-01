// Songs cut into phrases, and one phrase lifted out to be practised on its own.
// A song's `phrases` lists where each begins: `5` is the start of bar 5, `4+3` is three beats into bar 4, for a pickup.

/** Where a new phrase seems to begin in a song that doesn't say: about every four bars, moved to follow a long note or a rest. */
function guess({ notes, bars, beatsPerBar: bar }) {
  const starts = [0];
  for (let b = 4; b + 2 <= bars.length - 1; b += 4) {
    let best = null, top = -Infinity;
    notes.forEach((n, i) => {
      const away = Math.abs(n.beat - bars[b]), fit = i ? (n.beat - notes[i - 1].beat - 0.6 * away) / bar : -Infinity;
      if (away < bar && n.beat > starts[starts.length - 1] && fit > top) { top = fit; best = n.beat; }
    });
    if (best !== null) starts.push(best);
  }
  return starts;
}

/** Every phrase as { from, to } in beats, with its first and last bar counted from 1. */
export function phrasesOf(song) {
  const starts = song.phrases ? song.phrases.split(' ').map(p => { const [bar, beats = 0] = p.split('+').map(Number); return song.bars[bar - 1] + beats; }) : guess(song);
  return starts.map((from, i) => ({ from, to: starts[i + 1] ?? song.totalBeats })).flatMap(p => {
    const own = song.notes.filter(n => within(n, p)), last = own[own.length - 1], barOf = beat => song.bars.filter(b => b <= beat + 1e-6).length;
    return own.length ? [{ ...p, firstBar: barOf(own[0].beat), lastBar: barOf(last.beat) }] : [];
  });
}

export const within = (n, { from, to }) => n.beat >= from - 1e-6 && n.beat < to - 1e-6;

/** The phrase as a little song of whole bars, with nothing from its neighbours. `cutFrom` is where it began in the full song. */
export function excerpt(song, phrase) {
  const kept = song.notes.filter(n => within(n, phrase)), last = kept[kept.length - 1];
  const cutFrom = song.bars.filter(b => b <= kept[0].beat + 1e-6).pop(), end = song.bars.find(b => b >= last.beat + last.beats - 1e-6) ?? song.totalBeats;
  const copies = new Map(), move = n => { const c = { ...n, beat: n.beat - cutFrom }; copies.set(n, c); return c; };
  const notes = kept.map(n => {
    const c = move(n);
    if (n.heads) c.heads = n.heads.map(h => Object.assign(move(h), { of: c }));
    return c;
  });
  const beams = [];
  for (const group of song.beams) {
    const rest = group.map(n => copies.get(n)).filter(Boolean);
    if (rest.length > 1) beams.push(rest); else for (const n of rest) n.beamed = false;   // its neighbours were cut off
  }
  return { ...song, notes, beams, cutFrom, totalBeats: end - cutFrom, rests: song.rests.filter(r => within(r, phrase) && r.beat < end).map(move), bars: song.bars.filter(b => b >= cutFrom && b <= end).map(b => b - cutFrom) };
}

// Hears several singers through one microphone. It can't separate an unknown mix, but the
// game knows which note each part should have, so it looks for each one's own overtones.
import { midiToFreq } from './pitch.js';

const N = 8192;
const LENGTH = 0.12;            // seconds of sound per look: long enough to tell close notes apart
export const GROUP_CENTER = LENGTH / 2;
const TOP = 3000, HARMONICS = 10;
const APART = 26;               // Hz: overtones closer than this blur together
const REACH = 90;               // cents either side of the expected note
const SILENCE = 0.002;

const cosT = Float64Array.from({ length: N / 2 }, (_, i) => Math.cos(2 * Math.PI * i / N));
const sinT = Float64Array.from({ length: N / 2 }, (_, i) => Math.sin(2 * Math.PI * i / N));
const re = new Float64Array(N), im = new Float64Array(N), mag = new Float64Array(N / 2);

function transform() {
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t; }   // input is real, so im stays zero here
  }
  for (let size = 2; size <= N; size <<= 1) {
    const half = size >> 1, jump = N / size;
    for (let i = 0; i < N; i += size) for (let k = 0, w = 0; k < half; k++, w += jump) {
      const a = i + k, b = a + half, c = cosT[w], s = sinT[w];
      const x = re[b] * c + im[b] * s, y = im[b] * c - re[b] * s;
      re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
    }
  }
}

/** targets: expected MIDI note per part, or null. Returns { rms, parts: heard MIDI or null }. */
export function listenForParts(buf, sampleRate, targets, a4 = 440) {
  const hop = sampleRate > 50000 ? 2 : 1, rate = sampleRate / hop;
  const n = Math.min(N, Math.round(rate * LENGTH)), start = buf.length - n * hop;
  const span = Math.round(sampleRate * 0.021), mid = buf.length - Math.round(sampleRate * GROUP_CENTER);
  let sum = 0;
  for (let i = mid - (span >> 1), k = 0; k < span; i++, k++) sum += buf[i] * buf[i];
  const rms = Math.sqrt(sum / span), none = targets.map(() => null);
  if (rms < SILENCE) return { rms, parts: none };

  re.fill(0); im.fill(0);
  for (let i = 0; i < n; i++) {
    const at = start + i * hop, x = hop === 1 ? buf[at] : (buf[at] + buf[at + 1]) / 2;
    re[i] = x * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / n));
  }
  transform();
  const bin = rate / N, top = Math.floor((TOP + 300) / bin);
  let loudest = 0;
  for (let i = 0; i <= top; i++) { mag[i] = Math.hypot(re[i], im[i]); if (i * bin > 70) loudest = Math.max(loudest, mag[i]); }
  const floor = Float64Array.from(mag.subarray(Math.ceil(70 / bin), top)).sort()[Math.floor((top - 70 / bin) / 2)];

  const peakNear = f => {
    const reach = Math.max(1.3 * bin, f * (2 ** (REACH / 1200) - 1));
    let at = -1;
    for (let i = Math.max(1, Math.ceil((f - reach) / bin)); i <= (f + reach) / bin; i++) {
      if (mag[i] >= mag[i - 1] && mag[i] >= mag[i + 1] && (at < 0 || mag[i] > mag[at])) at = i;
    }
    if (at < 0) return null;
    let near = 0;
    for (let i = Math.max(0, at - Math.ceil(60 / bin)); i <= at + 60 / bin; i++) near = Math.max(near, mag[i]);
    if (mag[at] < Math.max(floor * 4, loudest * 0.005, near * 0.06)) return null;
    const [a, b, c] = [mag[at - 1], mag[at], mag[at + 1]].map(v => Math.log(v + 1e-12));
    const f2 = (at + (a - c) / (2 * (a - 2 * b + c) || -1)) * bin;
    return { cents: 1200 * Math.log2(f2 / f), size: mag[at] };
  };

  const freqs = targets.map(m => m === null ? null : midiToFreq(m, a4));
  const clashes = (f, p) => freqs.some((q, i) => i !== p && q && Math.abs(f - Math.max(1, Math.round(f / q)) * q) < APART);
  const parts = freqs.map((f, p) => {
    if (!f) return null;
    const own = [];
    let shared = false;
    for (let h = 1; h <= HARMONICS && h * f < TOP; h++) if (clashes(h * f, p)) shared ||= h <= 2; else own.push(h);
    const looked = own.slice(0, 5);
    if (looked.length) {
      const found = looked.map(h => ({ h, ...peakNear(h * f) })).filter(x => x.size);
      if (!found.length) return null;
      // Overtones of one voice agree on its pitch; stray peaks from other singers don't.
      const agree = c => found.filter(x => Math.abs(x.cents - c.cents) < 35);
      const strength = g => g.reduce((s, x) => s + Math.sqrt(x.size), 0);
      const group = found.map(agree).reduce((a, b) => (strength(b) > strength(a) ? b : a));
      // Which overtones are strong changes with every vowel, so don't insist on most of them:
      // two that agree, one of them low, or a single low one that clearly stands out.
      const low = group.filter(x => x.h <= 3), strongest = Math.max(0, ...low.map(x => x.size));
      if (!low.length || (group.length < 2 && strongest < Math.max(floor * 10, loudest * 0.04))) return null;
      const weigh = x => x.h * Math.sqrt(x.size), total = group.reduce((s, x) => s + weigh(x), 0);
      return targets[p] + group.reduce((s, x) => s + x.cents * weigh(x), 0) / total / 100;
    }
    // Every overtone is shared, as when singing an octave above someone. Then this part
    // shows up as overtones that are louder than their neighbours can explain.
    for (let h = 1; h <= 3 && h * f < TOP; h++) {
      const peak = peakNear(h * f);
      if (!peak) continue;
      const unexplained = freqs.every((q, i) => {
        if (i === p || !q || Math.abs(h * f - Math.round(h * f / q) * q) >= APART) return true;
        const k = Math.round(h * f / q);
        if (k < 2) return Math.abs(q - f) < 5;   // same note: one mic can't tell, so give both the credit
        // Neighbours shared with yet another singer prove nothing, so ask for less there.
        const muddy = x => freqs.some((o, j) => j !== i && o && Math.abs(x - Math.max(1, Math.round(x / o)) * o) < APART);
        const sides = [peakNear((k - 1) * q), peakNear((k + 1) * q)].map(x => x?.size ?? 0);
        return peak.size > (muddy((k - 1) * q) || muddy((k + 1) * q) ? 1 : 1.5) * Math.sqrt(sides[0] * sides[1]);
      });
      if (unexplained) return targets[p] + peak.cents / 100;
    }
    return null;
  });
  return { rms, parts };
}

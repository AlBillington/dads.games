// Pitch detection (YIN), tuned for cello: C2 (65 Hz) up to B5. Pass maxFreq for higher instruments.
// YIN looks for the waveform's repeat length, so it still works when a laptop
// mic drops most of the fundamental on the C string.

const F_MIN = 58;
const F_MAX = 1020;
const INTEGRATION = 0.043;            // seconds compared at each candidate period
const RMS_SPAN = 0.021;               // short, so bow changes stay visible
const SILENCE = 0.002;

// The analysed slice is about 60 ms long; its middle is this far behind "now".
export const WINDOW_CENTER = 0.03;

let diff = new Float32Array(0);

// A second look, for when another string is still ringing or a harmonic is strong.
const NEAR = 2 ** (0.75 / 12);        // how far from an expected note still counts as an attempt at it
const PRESENT = 0.5;                  // the expected note must explain most of the sound
const ALONE = 0.05;                   // a dip this deep is one clean note: believe it

/** Analyse the newest samples in `buf`. freq is null when no clear pitch is heard.
 *  `expected` lists what the player should be on, as { freq, over }: `over` when the octave below
 *  was just played, so may be ringing underneath. They only matter when what is
 *  heard is a muddle: then the expected note is reported if it is clearly there underneath. */
export function detectPitch(buf, sampleRate, maxFreq = F_MAX, expected = []) {
  const tauMax = Math.ceil(sampleRate / F_MIN);
  const tauMin = Math.floor(sampleRate / maxFreq);
  const W = Math.min(Math.round(sampleRate * INTEGRATION), buf.length - tauMax - 1);
  const start = buf.length - W - tauMax - 1;

  const span = Math.round(sampleRate * RMS_SPAN);
  const mid = buf.length - Math.round(sampleRate * WINDOW_CENTER);
  let sum = 0;
  for (let i = mid - (span >> 1), n = 0; n < span; i++, n++) sum += buf[i] * buf[i];
  const rms = Math.sqrt(sum / span);
  if (rms < SILENCE) return { freq: null, clarity: 0, rms };

  if (diff.length < tauMax + 2) diff = new Float32Array(tauMax + 2);
  // On high-rate devices skip samples inside the sum to keep the cost flat.
  const stride = sampleRate > 50000 ? 2 : 1;
  let running = 0, best = -1;
  diff[0] = 1;
  let done = 0;
  const measure = tau => {
    let d = 0;
    for (let j = start, end = start + W; j < end; j += stride) {
      const x = buf[j] - buf[j + tau];
      d += x * x;
    }
    running += d;
    diff[tau] = running > 0 ? (d * tau) / running : 1;
    done = tau;
  };
  for (let tau = 1; tau <= tauMax; tau++) {
    measure(tau);
    // The first clear dip is the answer; stop once it turns back up.
    const last = tau - 1;
    if (last >= tauMin && diff[last] < 0.15 && (diff[tau] >= diff[last] || tau === tauMax)) { best = last; break; }
  }
  if (best < 0) {
    let low = 0.3;
    for (let tau = tauMin; tau < tauMax; tau++) if (diff[tau] < low) { low = diff[tau]; best = tau; }
  }

  if (expected.length && !expected.some(({ freq: f }) => best > 0 && Math.max(f * best / sampleRate, sampleRate / best / f) <= NEAR)) {
    const heard = best > 0 ? diff[best] : 1;
    let found = -1, depth = PRESENT;
    for (const { freq: f, over } of expected) {
      const from = Math.max(2, Math.ceil(sampleRate / f / NEAR)), to = Math.min(tauMax - 1, Math.floor(sampleRate / f * NEAR));
      while (done <= to) measure(done + 1);
      let low = from;
      for (let tau = from; tau <= to; tau++) if (diff[tau] < diff[low]) low = tau;
      if (low === from || low === to || diff[low] >= depth) continue;   // no dip of its own here
      // A higher note repeats at this period too, so the expected one must fit much better than what was heard.
      if (best > 0 && best < from && (heard < ALONE || diff[low] > heard * 0.4 || onlyRinging(buf, start, W, best, low))) continue;
      // Fitting far better at twice the period means it is really the octave below.
      if (!over && low * 2 + 3 <= tauMax) {
        while (done < low * 2 + 2) measure(done + 1);
        if (Math.min(...diff.subarray(low * 2 - 2, low * 2 + 3)) < diff[low] * 0.25) continue;
      }
      found = low; depth = diff[low];
    }
    if (found > 0) best = found;
  }
  if (best < 0) return { freq: null, clarity: 0, rms };

  // Parabolic fit for sub-sample precision.
  const a = diff[best - 1], b = diff[best], c = diff[best + 1];
  const denom = a - 2 * b + c;
  const shift = denom > 0 ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * denom))) : 0;
  return { freq: sampleRate / (best + shift), clarity: 1 - b, rms };
}

/** Two strings can add up to the period of a lower note nobody played: G3 over a ringing D4 repeats like G2.
 *  Take out the note that was heard; if the rest is another harmonic of the lower note, and not the note itself, it's that. */
function onlyRinging(buf, start, W, heard, low) {
  const k = Math.round(low / heard), rest = i => buf[i] - buf[i + heard];
  for (let m = 2; m <= 5; m++) {
    if (m % k === 0 || k % m === 0) continue;
    const lag = Math.round(low / m);
    if (heard + lag > low + 1) continue;
    let differs = 0, all = 0;
    for (let j = start, end = start + W; j < end; j += 2) { const a = rest(j), b = rest(j + lag); differs += (a - b) ** 2; all += a * a + b * b; }
    if (differs < all * 0.35) return true;
  }
  return false;
}

export const freqToMidi = (f, a4 = 440) => 69 + 12 * Math.log2(f / a4);
export const midiToFreq = (m, a4 = 440) => a4 * 2 ** ((m - 69) / 12);

// Pitch detection (YIN), tuned for cello: C2 (65 Hz) up to A5. Pass maxFreq for higher instruments.
// YIN looks for the waveform's repeat length, so it still works when a laptop
// mic drops most of the fundamental on the C string.

const F_MIN = 58;
const F_MAX = 950;
const INTEGRATION = 0.043;            // seconds compared at each candidate period
const RMS_SPAN = 0.021;               // short, so bow changes stay visible
const SILENCE = 0.002;

// The analysed slice is about 60 ms long; its middle is this far behind "now".
export const WINDOW_CENTER = 0.03;

let diff = new Float32Array(0);

/** Analyse the newest samples in `buf`. freq is null when no clear pitch is heard. */
export function detectPitch(buf, sampleRate, maxFreq = F_MAX) {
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
  for (let tau = 1; tau <= tauMax; tau++) {
    let d = 0;
    for (let j = start, end = start + W; j < end; j += stride) {
      const x = buf[j] - buf[j + tau];
      d += x * x;
    }
    running += d;
    diff[tau] = running > 0 ? (d * tau) / running : 1;
    // The first clear dip is the answer; stop once it turns back up.
    const last = tau - 1;
    if (last >= tauMin && diff[last] < 0.15 && (diff[tau] >= diff[last] || tau === tauMax)) { best = last; break; }
  }
  if (best < 0) {
    let low = 0.3;
    for (let tau = tauMin; tau < tauMax; tau++) if (diff[tau] < low) { low = diff[tau]; best = tau; }
    if (best < 0) return { freq: null, clarity: 0, rms };
  }

  // Parabolic fit for sub-sample precision.
  const a = diff[best - 1], b = diff[best], c = diff[best + 1];
  const denom = a - 2 * b + c;
  const shift = denom > 0 ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * denom))) : 0;
  return { freq: sampleRate / (best + shift), clarity: 1 - b, rms };
}

export const freqToMidi = (f, a4 = 440) => 69 + 12 * Math.log2(f / a4);
export const midiToFreq = (m, a4 = 440) => a4 * 2 ** ((m - 69) / 12);

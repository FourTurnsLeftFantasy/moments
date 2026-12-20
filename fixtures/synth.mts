// Generated test audio. Everything here is synthesised from a seeded random
// generator; no recorded or captured audio is involved.

export const RATE = 48_000;

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Uniform white noise with the given RMS level in dBFS. */
export function fillNoise(out: Float32Array, from: number, to: number, db: number, rand: () => number): void {
  const amp = 10 ** (db / 20) * Math.sqrt(3);
  for (let i = from; i < to; i++) out[i] = (rand() * 2 - 1) * amp;
}

export interface BurstSpec {
  durationSec: number;
  noiseDb: number;
  burstDb: number;
  burstLenSec: number;
  /** Centre time of each burst, seconds. */
  burstTimes: number[];
}

export const BURSTS: BurstSpec = {
  durationSec: 300,
  noiseDb: -40,
  burstDb: -15,
  burstLenSec: 1,
  burstTimes: [40, 82.5, 131, 176.3, 221, 262.7],
};

/** Quiet noise with loud bursts at known times. */
export function synthBursts(spec: BurstSpec = BURSTS, seed = 1): Float32Array {
  const rand = mulberry32(seed);
  const out = new Float32Array(Math.round(spec.durationSec * RATE));
  fillNoise(out, 0, out.length, spec.noiseDb, rand);
  for (const t of spec.burstTimes) {
    const from = Math.round((t - spec.burstLenSec / 2) * RATE);
    const to = Math.round((t + spec.burstLenSec / 2) * RATE);
    fillNoise(out, Math.max(0, from), Math.min(out.length, to), spec.burstDb, rand);
  }
  return out;
}

/** Flat control: steady noise, nothing to find. */
export function synthFlat(durationSec = 180, db = -30, seed = 2): Float32Array {
  const out = new Float32Array(Math.round(durationSec * RATE));
  fillNoise(out, 0, out.length, db, mulberry32(seed));
  return out;
}

/** Constant loud "music": a chord with a slight tremolo. Loud throughout, so nothing stands out. */
export function synthMusic(durationSec = 180): Float32Array {
  const out = new Float32Array(Math.round(durationSec * RATE));
  const freqs = [220, 277.18, 329.63, 440];
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    let v = 0;
    for (const f of freqs) v += Math.sin(2 * Math.PI * f * t);
    out[i] = 0.15 * v * (1 + 0.05 * Math.sin(2 * Math.PI * 2 * t));
  }
  return out;
}

export interface ToneSpec {
  freq: number;
  levelsDb: number[];
  toneSec: number;
  gapSec: number;
}

/** The tone-test pattern for Phase 0 test 1: one frequency, stepped levels, silent gaps. */
export const TONES: ToneSpec = { freq: 1000, levelsDb: [-12, -18, -24, -36, -12], toneSec: 6, gapSec: 3 };

export function synthTones(spec: ToneSpec = TONES): Float32Array {
  const total = spec.gapSec + spec.levelsDb.length * (spec.toneSec + spec.gapSec);
  const out = new Float32Array(Math.round(total * RATE));
  const fade = Math.round(0.01 * RATE);
  spec.levelsDb.forEach((db, k) => {
    const from = Math.round((spec.gapSec + k * (spec.toneSec + spec.gapSec)) * RATE);
    const len = Math.round(spec.toneSec * RATE);
    const amp = 10 ** (db / 20);
    for (let i = 0; i < len; i++) {
      const env = Math.min(1, i / fade, (len - 1 - i) / fade);
      out[from + i] = amp * env * Math.sin((2 * Math.PI * spec.freq * i) / RATE);
    }
  });
  return out;
}

/** 16-bit mono WAV bytes. */
export function encodeWav16(samples: Float32Array, rate = RATE): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const text = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]!));
    view.setInt16(44 + i * 2, Math.round(v * 32767), true);
  }
  return bytes;
}

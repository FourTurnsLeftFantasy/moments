// 48 kHz to 16 kHz for the speech recognisers: a windowed-sinc low-pass at
// 7 kHz, then every third sample. Keeps a short tail between blocks.
const TAPS = 45;
const CUTOFF = 7000 / 48000;

export class Decimator3 {
  private readonly h = new Float32Array(TAPS);
  private tail = new Float32Array(TAPS - 1);

  constructor() {
    const mid = (TAPS - 1) / 2;
    let sum = 0;
    for (let n = 0; n < TAPS; n++) {
      const x = n - mid;
      const sinc = x === 0 ? 2 * CUTOFF : Math.sin(2 * Math.PI * CUTOFF * x) / (Math.PI * x);
      this.h[n] = sinc * (0.54 - 0.46 * Math.cos((2 * Math.PI * n) / (TAPS - 1)));
      sum += this.h[n]!;
    }
    for (let n = 0; n < TAPS; n++) this.h[n]! /= sum;
  }

  /** Input length must be a multiple of 3. */
  process(input: Float32Array): Float32Array {
    const joined = new Float32Array(this.tail.length + input.length);
    joined.set(this.tail);
    joined.set(input, this.tail.length);
    const out = new Float32Array(input.length / 3);
    for (let o = 0; o < out.length; o++) {
      let acc = 0;
      const base = o * 3;
      for (let k = 0; k < TAPS; k++) acc += joined[base + k]! * this.h[k]!;
      out[o] = acc;
    }
    this.tail = joined.slice(joined.length - (TAPS - 1));
    return out;
  }
}

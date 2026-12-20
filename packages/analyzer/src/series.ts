import { BLOCK_MS, LoudnessStream } from './loudness';

/** Bumped whenever the K-weighting or block step changes; stored series carry it. */
export const ANALYZER_VERSION = 1;

/**
 * The cached result of a scan: momentary and short-term loudness at 10 Hz as
 * Int16 in units of 0.01 dB, plus a validity mask. About 144 KB per hour.
 * Index i is the block that ends at (i + 1) * 100 ms.
 */
export interface Series {
  hopMs: number;
  momentary: Int16Array;
  shortTerm: Int16Array;
  valid: Uint8Array;
  algorithmVersion: number;
}

const encode = (db: number) => Math.max(-32768, Math.min(32767, Math.round(db * 100)));

export class SeriesBuilder {
  private m = new Int16Array(4096);
  private s = new Int16Array(4096);
  private v = new Uint8Array(4096);
  private n = 0;

  get length(): number {
    return this.n;
  }

  push(momentary: number, shortTerm: number, valid = true): void {
    if (this.n === this.m.length) this.grow();
    this.m[this.n] = encode(momentary);
    this.s[this.n] = encode(shortTerm);
    this.v[this.n] = valid ? 1 : 0;
    this.n++;
  }

  /** Marks already-recorded blocks invalid (ads, stalls, gaps). */
  invalidate(fromIndex: number, toIndex: number): void {
    for (let i = Math.max(0, fromIndex); i < Math.min(this.n, toIndex); i++) this.v[i] = 0;
  }

  finish(): Series {
    return {
      hopMs: BLOCK_MS,
      momentary: this.m.slice(0, this.n),
      shortTerm: this.s.slice(0, this.n),
      valid: this.v.slice(0, this.n),
      algorithmVersion: ANALYZER_VERSION,
    };
  }

  private grow(): void {
    const size = this.m.length * 2;
    const m = new Int16Array(size);
    const s = new Int16Array(size);
    const v = new Uint8Array(size);
    m.set(this.m);
    s.set(this.s);
    v.set(this.v);
    this.m = m;
    this.s = s;
    this.v = v;
  }
}

/** Runs a whole in-memory signal through the meter. Used by tests and fixtures. */
export function measure(samples: Float32Array): Series {
  const stream = new LoudnessStream();
  const builder = new SeriesBuilder();
  stream.push(samples, (_i, m, s) => builder.push(m, s));
  return builder.finish();
}

import { MOMENTARY_BLOCKS, SHORT_TERM_BLOCKS } from './loudness';
import type { Series } from './series';

export interface ScoreOptions {
  /** Weight of momentary excess. Untested starting value; M6 tunes it. */
  weightMomentary: number;
  /** Weight of short-term excess. Untested starting value; M6 tunes it. */
  weightShortTerm: number;
  /** Width of the rolling-median baseline window, centred on each point. */
  baselineSec: number;
  /** Seconds masked at the start and end of the video. */
  edgeSec: number;
}

export const DEFAULT_SCORE: ScoreOptions = {
  weightMomentary: 0.4,
  weightShortTerm: 0.6,
  baselineSec: 120,
  edgeSec: 15,
};

// Stored values are stamped at the end of their window. Shifting by half a
// window centres them, so a burst's score peaks at the burst, not after it.
const M_SHIFT = MOMENTARY_BLOCKS / 2;
const S_SHIFT = SHORT_TERM_BLOCKS / 2;

const OFFSET = 12_000; // -120.00 dB maps to bin 0
const BINS = 16_384; // power of two; covers -120 dB to +43 dB in 0.01 dB steps

/** Fenwick tree over 0.01 dB bins: a sliding multiset with fast k-th smallest. */
class BinCounts {
  private readonly tree = new Int32Array(BINS + 1);
  size = 0;

  add(value: number, delta: 1 | -1): void {
    let i = Math.max(0, Math.min(BINS - 1, value + OFFSET)) + 1;
    for (; i <= BINS; i += i & -i) this.tree[i]! += delta;
    this.size += delta;
  }

  /** k-th smallest value, k from 1. */
  kth(k: number): number {
    let pos = 0;
    for (let step = BINS; step > 0; step >>= 1) {
      const next = pos + step;
      if (next <= BINS && this.tree[next]! < k) {
        pos = next;
        k -= this.tree[next]!;
      }
    }
    return pos - OFFSET;
  }
}

function centred(values: Int16Array, shift: number): Int16Array {
  const n = values.length;
  const out = new Int16Array(n);
  for (let i = 0; i < n; i++) out[i] = values[Math.min(n - 1, i + shift)]!;
  return out;
}

/**
 * Rolling median of centred momentary loudness over `baselineSec`, counting
 * valid points only. Returned in 0.01 dB units; NaN where no valid point exists.
 */
export function baseline(series: Series, baselineSec = DEFAULT_SCORE.baselineSec): Float32Array {
  const m = centred(series.momentary, M_SHIFT);
  const n = m.length;
  const half = Math.round((baselineSec * 1000) / series.hopMs / 2);
  const out = new Float32Array(n);
  const counts = new BinCounts();
  let lo = 0; // window is [lo, hi)
  let hi = 0;
  for (let i = 0; i < n; i++) {
    const wantLo = Math.max(0, i - half);
    const wantHi = Math.min(n, i + half + 1);
    for (; hi < wantHi; hi++) if (series.valid[hi]) counts.add(m[hi]!, 1);
    for (; lo < wantLo; lo++) if (series.valid[lo]) counts.add(m[lo]!, -1);
    out[i] = counts.size > 0 ? counts.kth((counts.size + 1) >> 1) : NaN;
  }
  return out;
}

/**
 * Score per 100 ms point, in dB: 0.4 * (M - B) + 0.6 * (S - B), clipped at
 * zero, with the first and last `edgeSec` and all invalid points masked to zero.
 * Point i sits at time (i + 0.5) * hop.
 */
export function computeScore(series: Series, options: Partial<ScoreOptions> = {}): Float32Array {
  const o = { ...DEFAULT_SCORE, ...options };
  const n = series.momentary.length;
  const m = centred(series.momentary, M_SHIFT);
  const s = centred(series.shortTerm, S_SHIFT);
  const b = baseline(series, o.baselineSec);
  const edge = Math.round((o.edgeSec * 1000) / series.hopMs);
  const score = new Float32Array(n);
  for (let i = edge; i < n - edge; i++) {
    if (!series.valid[i] || Number.isNaN(b[i]!)) continue;
    const em = (m[i]! - b[i]!) / 100;
    const es = (s[i]! - b[i]!) / 100;
    score[i] = Math.max(0, o.weightMomentary * em + o.weightShortTerm * es);
  }
  return score;
}

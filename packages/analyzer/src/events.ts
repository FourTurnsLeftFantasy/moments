import type { KeywordHit } from './keywords';

// Turns a coarse score track (for example a laughter score per analysis
// window) into timed hits the picker can use like keyword hits.

export interface EventPeakOptions {
  /** What the hits are called on a card, e.g. "funny". */
  label: string;
  /** Seconds between consecutive scores. */
  hopSec: number;
  /** Seconds of audio each score covers. */
  windowSec: number;
  /**
   * Minimum score for a peak, 0 to 1. The sound model gives laughter low scores even when
   * it is clearly there (0.08 was the highest in a 30-minute test), so this sits just above
   * the usual background level. A starting value; not yet checked against real laughter.
   */
  threshold: number;
  /** Peaks closer than this are one event; the higher one wins. */
  minGapSec: number;
}

export const DEFAULT_LAUGHTER: EventPeakOptions = {
  label: 'funny',
  hopSec: 10,
  windowSec: 10,
  threshold: 0.02,
  minGapSec: 15,
};

/** Local maxima of the track at or above the threshold, timed at the centre of their window. */
export function eventPeaks(scores: ArrayLike<number>, options: Partial<EventPeakOptions> = {}): KeywordHit[] {
  const o = { ...DEFAULT_LAUGHTER, ...options };
  const peaks: KeywordHit[] = [];
  for (let i = 0; i < scores.length; i++) {
    const v = scores[i]!;
    if (!(v >= o.threshold)) continue;
    const left = i > 0 ? scores[i - 1]! : -Infinity;
    const right = i + 1 < scores.length ? scores[i + 1]! : -Infinity;
    if (v < left || v <= right) continue;
    peaks.push({ phrase: o.label, time: i * o.hopSec + o.windowSec / 2, confidence: v });
  }
  // Strongest first, dropping weaker peaks that sit too close to a kept one.
  const kept: KeywordHit[] = [];
  for (const p of [...peaks].sort((a, b) => b.confidence - a.confidence)) {
    if (kept.every((k) => Math.abs(k.time - p.time) >= o.minGapSec)) kept.push(p);
  }
  return kept.sort((a, b) => a.time - b.time);
}

import { describe, expect, it } from 'vitest';
import { addKeywordCandidates, eventPeaks } from './index';

describe('event peaks', () => {
  it('finds peaks above the threshold at the centre of their window', () => {
    const scores = [0, 0.1, 0.6, 0.2, 0, 0, 0, 0.35, 0.1, 0.05, 0.29];
    expect(eventPeaks(scores, { hopSec: 5, threshold: 0.3 })).toEqual([
      { phrase: 'funny', time: 15, confidence: 0.6 },
      { phrase: 'funny', time: 40, confidence: 0.35 },
    ]);
  });

  it('keeps the stronger of two peaks that are close together', () => {
    const scores = [0, 0.5, 0.2, 0.8, 0.1];
    expect(eventPeaks(scores, { hopSec: 5, threshold: 0.3 })).toEqual([{ phrase: 'funny', time: 20, confidence: 0.8 }]);
  });

  it('returns nothing for a quiet track and counts a flat top once', () => {
    expect(eventPeaks([0.1, 0.2, 0.1], { threshold: 0.3 })).toEqual([]);
    expect(eventPeaks([0, 0.5, 0.5, 0], { minGapSec: 0, threshold: 0.3 })).toHaveLength(1);
  });

  it('feeds the picker like a keyword: labels a loud moment or stands alone', () => {
    const loud = [{ time: 100, score: 8, reasons: ['loud'] }];
    const out = addKeywordCandidates(loud, [
      { phrase: 'funny', time: 110, confidence: 0.7 },
      { phrase: 'funny', time: 400, confidence: 0.5 },
    ], 3);
    expect(out[0]!.reasons).toEqual(['loud', 'funny']);
    expect(out[1]).toMatchObject({ time: 400, score: 8, reasons: ['funny'] });
  });
});

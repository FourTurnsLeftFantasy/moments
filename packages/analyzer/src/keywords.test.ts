import { describe, expect, it } from 'vitest';
import { BURSTS, synthBursts } from '../../../fixtures/synth.mts';
import { addKeywordCandidates, findKeywordHits, findMoments, measure, pickFromCandidates, soundKey, type HeardWord, type KeywordSpec } from './index';

const ALRIGHT: KeywordSpec = {
  label: 'alright',
  variants: ['alright', 'all right', 'ball right', 'ballrigh', 'bull ride'],
};
const say = (text: string, start: number, gap = 0.3): HeardWord[] =>
  text.split(' ').map((t, i) => ({ text: t, start: start + i * gap, conf: 0.9 }));

describe('sound keys', () => {
  it('writes sound-alike spellings the same way', () => {
    expect(soundKey('alright')).toBe('alrat');
    expect(soundKey('All right!')).toBe('alrat');
    expect(soundKey('ball right')).toBe('balrat');
    expect(soundKey('bull ride')).toBe('balrat');
    expect(soundKey('BALLLL RIIIGHT')).toBe('balrat');
    expect(soundKey('already')).not.toBe('alrat');
  });
});

describe('keyword hits', () => {
  it('finds every listed variant and labels them all the same', () => {
    const words = [
      ...say('okay that was alright I guess', 10),
      ...say('he said ball right again', 60),
      ...say('what a bull ride', 120),
      ...say('all right all right', 200),
      ...say('baaall riiight', 300),
    ];
    const hits = findKeywordHits(words, [ALRIGHT]);
    expect(hits.map((h) => h.phrase)).toEqual(['alright', 'alright', 'alright', 'alright', 'alright']);
    expect(hits.map((h) => Math.round(h.time))).toEqual([11, 61, 121, 200, 300]);
    expect(hits[0]!.confidence).toBeCloseTo(0.9, 5);
  });

  it('does not fire on ordinary speech by default', () => {
    const words = say('we already tried that and the ball went right past all of them', 5);
    expect(findKeywordHits(words, [ALRIGHT])).toEqual([]);
  });

  it('does not join words that were said far apart', () => {
    const words: HeardWord[] = [{ text: 'ball', start: 10 }, { text: 'right', start: 14 }];
    expect(findKeywordHits(words, [ALRIGHT])).toEqual([]);
  });

  it('can be loosened to accept near misses', () => {
    const words = say('ball rights', 5);
    expect(findKeywordHits(words, [ALRIGHT])).toEqual([]);
    expect(findKeywordHits(words, [ALRIGHT], { maxDistance: 1 })).toHaveLength(1);
  });
});

describe('keywords in the deck', () => {
  const loud = [
    { time: 100, score: 8, reasons: ['loud'] },
    { time: 300, score: 6, reasons: ['loud'] },
    { time: 500, score: 4, reasons: ['loud'] },
  ];

  it('boosts a loud moment with a keyword nearby, once per phrase', () => {
    const out = addKeywordCandidates(
      loud,
      [
        { phrase: 'alright', time: 110, confidence: 1 },
        { phrase: 'alright', time: 95, confidence: 1 },
      ],
      3,
    );
    expect(out).toHaveLength(3);
    expect(out[0]!.score).toBeCloseTo(8.15, 5);
    expect(out[0]!.reasons).toEqual(['loud', 'alright']);
    expect(loud[0]!.score).toBe(8);
  });

  it('adds a quiet keyword as its own candidate at the median loud score', () => {
    const out = addKeywordCandidates(loud, [{ phrase: 'alright', time: 400, confidence: 1 }], 3);
    expect(out[3]).toMatchObject({ time: 400, score: 6, reasons: ['alright'] });
    expect(addKeywordCandidates([], [{ phrase: 'alright', time: 40, confidence: 1 }], 3)[0]!.score).toBe(3);
  });

  it('puts a quiet keyword moment into the picked deck', () => {
    const series = measure(synthBursts({ ...BURSTS, burstTimes: [40, 221] }));
    const withKeyword = findMoments(series, {}, [{ phrase: 'alright', time: 130, confidence: 0.9 }]);
    expect(withKeyword).toHaveLength(3);
    const quiet = withKeyword.find((m) => Math.abs(m.peakTime - 130) < 0.01)!;
    expect(quiet.reasons).toEqual(['alright']);
    expect([quiet.start, quiet.end]).toEqual([120, 140]);
    expect(findMoments(series)).toHaveLength(2);
  });

  it('drops a keyword that sits between the boost range and the spacing rule', () => {
    // 25 s from a loud peak: too far to boost it (20 s), too close to stand alone (30 s).
    // Recorded as a known gap in the starting rules; M6 decides how to close it.
    const series = measure(synthBursts({ ...BURSTS, burstTimes: [40, 221] }));
    const moments = findMoments(series, {}, [{ phrase: 'alright', time: 246, confidence: 0.9 }]);
    expect(moments).toHaveLength(2);
    expect(moments.every((m) => m.reasons.join() === 'loud')).toBe(true);
  });
});

describe('keywords against the picked deck', () => {
  it('scores a quiet keyword at the median of the picked moments, not of every small peak', () => {
    const loud = [
      { time: 100, score: 9, reasons: ['loud'] },
      { time: 200, score: 7, reasons: ['loud'] },
      { time: 300, score: 3.2, reasons: ['loud'] },
      { time: 400, score: 3.1, reasons: ['loud'] },
    ];
    const picked = [
      { peakTime: 100, score: 9 },
      { peakTime: 200, score: 7 },
    ];
    const out = addKeywordCandidates(loud, [{ phrase: 'alright', time: 305, confidence: 1 }], 3, {}, picked);
    // Near only an unpicked small peak: it stands as its own candidate at the picked median.
    expect(out[4]).toMatchObject({ time: 305, score: 7, reasons: ['alright'] });
    expect(out[2]!.reasons).toEqual(['loud']);
  });
});

describe('ordering of stand-alone hits', () => {
  it('takes the strongest of each kind before the weaker ones, whatever their times', () => {
    const loud = [{ time: 1000, score: 9, reasons: ['loud'] }];
    const hits = [
      { phrase: 'funny', time: 100, confidence: 0.03 },
      { phrase: 'funny', time: 200, confidence: 0.08 },
      { phrase: 'alright', time: 300, confidence: 0.6 },
      { phrase: 'alright', time: 400, confidence: 0.9 },
    ];
    const picked = pickFromCandidates(addKeywordCandidates(loud, hits, 3), 2000, { count: 3 });
    expect(picked.map((m) => m.peakTime)).toEqual([1000, 200, 400]);
  });

  it('matches exact-spelling keywords by the written word only', () => {
    const specs = [{ label: 'chat', variants: ['chat', 'chad'], exact: true }];
    const say = (text: string, start: number) => ({ text, start });
    const hits = findKeywordHits(
      [say('the', 0), say('cat', 1), say('cut', 2), say('Chat,', 10), say('kid', 20), say('Chad.', 30)],
      specs,
    );
    expect(hits.map((h) => [h.phrase, h.time])).toEqual([['chat', 10], ['chat', 30]]);
  });

  it('lets a loudOnly keyword label a loud moment but never make a card', () => {
    const loud = [{ time: 100, score: 8, reasons: ['loud'] }];
    const hit = (time: number) => ({ phrase: 'chat', time, confidence: 1, loudOnly: true });
    const out = addKeywordCandidates(loud, [hit(103), hit(112), hit(400)], 3);
    expect(out).toHaveLength(1);
    expect(out[0]!.reasons).toEqual(['loud', 'chat']);
    expect(out[0]!.score).toBeCloseTo(8.15);
    // Said 12 s from the peak: not in the loud moment, so no label.
    expect(addKeywordCandidates(loud, [hit(112)], 3)[0]!.reasons).toEqual(['loud']);
  });
});

import { describe, expect, it } from 'vitest';
import { BURSTS, fillNoise, mulberry32, RATE, synthBursts, synthFlat, synthMusic } from '../../../fixtures/synth.mts';
import { findMoments, LoudnessStream, measure, SeriesBuilder } from './index';
import { localMaxima, pickFromCandidates, pickMoments } from './picker';
import { computeScore } from './score';

describe('loudness', () => {
  it('reads a full-scale 997 Hz sine at about -3.01 LUFS', () => {
    const x = new Float32Array(RATE * 5);
    for (let i = 0; i < x.length; i++) x[i] = Math.sin((2 * Math.PI * 997 * i) / RATE);
    const series = measure(x);
    expect(series.momentary[40]! / 100).toBeCloseTo(-3.01, 1);
    expect(series.shortTerm[45]! / 100).toBeCloseTo(-3.01, 1);
  });

  it('gives the same result whatever the chunk size', () => {
    const x = synthBursts({ ...BURSTS, durationSec: 20, burstTimes: [10] });
    const whole = measure(x);
    const stream = new LoudnessStream();
    const builder = new SeriesBuilder();
    for (let pos = 0; pos < x.length; pos += 1777) {
      stream.push(x.subarray(pos, Math.min(x.length, pos + 1777)), (_i, m, s) => builder.push(m, s));
    }
    expect(Array.from(builder.finish().momentary)).toEqual(Array.from(whole.momentary));
  });
});

describe('moments on fixtures', () => {
  it('recovers burst times within 0.5 s', () => {
    const moments = findMoments(measure(synthBursts()));
    const found = moments.map((m) => m.peakTime).sort((a, b) => a - b);
    expect(found).toHaveLength(BURSTS.burstTimes.length);
    BURSTS.burstTimes.forEach((t, i) => expect(Math.abs(found[i]! - t)).toBeLessThan(0.5));
    for (const m of moments) {
      expect(m.end - m.start).toBeCloseTo(20, 5);
      expect(m.reasons).toEqual(['loud']);
    }
  });

  it('returns no moments for the flat control', () => {
    expect(findMoments(measure(synthFlat()))).toEqual([]);
  });

  it('returns no moments for constant loud music', () => {
    expect(findMoments(measure(synthMusic()))).toEqual([]);
  });

  it('ignores seconds marked invalid and the first and last 15 s', () => {
    const series = measure(synthBursts({ ...BURSTS, burstTimes: [5, 40, 131, 295] }));
    for (let i = 380; i < 420; i++) series.valid[i] = 0; // the 40 s burst is an "ad"
    const found = findMoments(series).map((m) => m.peakTime);
    expect(found).toHaveLength(1);
    expect(Math.abs(found[0]! - 131)).toBeLessThan(0.5);
  });
});

describe('picker', () => {
  const scoreWithPeaks = (seconds: number, peaks: Array<[number, number]>) => {
    const score = new Float32Array(seconds * 10);
    for (const [t, v] of peaks) score[Math.round(t * 10)] = v;
    return score;
  };

  it('takes at most three moments from ten peaks in one minute', () => {
    const peaks: Array<[number, number]> = Array.from({ length: 10 }, (_, k) => [100 + k * 6, 10 + k]);
    const moments = pickMoments(scoreWithPeaks(600, peaks));
    expect(moments.length).toBeLessThanOrEqual(3);
    expect(moments[0]!.score).toBe(19);
    const times = moments.map((m) => m.peakTime).sort((a, b) => a - b);
    for (let i = 1; i < times.length; i++) expect(times[i]! - times[i - 1]!).toBeGreaterThanOrEqual(30);
  });

  it('stops at X, ranks by score and honours the floor', () => {
    const peaks: Array<[number, number]> = Array.from({ length: 15 }, (_, k) => [50 + k * 40, k < 12 ? 5 + k : 2]);
    const moments = pickMoments(scoreWithPeaks(700, peaks));
    expect(moments).toHaveLength(10);
    expect(moments.map((m) => m.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(moments[0]!.score).toBe(16);
    expect(pickMoments(scoreWithPeaks(700, peaks), { count: 20 })).toHaveLength(12);
  });

  it('clamps clips to the video and uses the midpoint of a flat top', () => {
    const score = new Float32Array(300);
    for (let i = 20; i <= 40; i++) score[i] = 8;
    const [m] = pickMoments(score);
    expect(m!.peakTime).toBeCloseTo(3.05, 5);
    expect(m!.start).toBe(0);
    expect(m!.end).toBeCloseTo(13.05, 5);
    expect(localMaxima(score, 3, 0.1)).toHaveLength(1);
  });

  it('merges overlapping clips and backfills to keep X distinct clips', () => {
    const candidates = [100, 108, 200, 300].map((time, k) => ({ time, score: 10 - k, reasons: ['loud'] }));
    const moments = pickFromCandidates(candidates, 400, { count: 3, spacerSec: -15 });
    expect(moments).toHaveLength(3);
    const merged = moments.find((m) => m.peakTime === 100)!;
    expect([merged.start, merged.end]).toEqual([90, 118]);
  });
});

describe('streaming', () => {
  it('streams a 3-hour fixture in constant memory and still finds its bursts', () => {
    const hours = 3;
    const chunkSec = 10;
    const noise = new Float32Array(chunkSec * RATE);
    fillNoise(noise, 0, noise.length, -40, mulberry32(7));
    const burstChunk = noise.slice();
    // A 1 s burst centred 5 s into the chunk.
    fillNoise(burstChunk, 4.5 * RATE, 5.5 * RATE, -15, mulberry32(8));
    const burstChunks = [30, 150, 301, 444, 598, 707, 820, 955, 1001, 1060];

    const stream = new LoudnessStream();
    const builder = new SeriesBuilder();
    const push = (_i: number, m: number, s: number) => builder.push(m, s);
    const mem = () => {
      const u = process.memoryUsage();
      return u.heapUsed + u.arrayBuffers;
    };
    stream.push(noise, push);
    const before = mem();
    const chunks = (hours * 3600) / chunkSec;
    for (let c = 1; c < chunks; c++) stream.push(burstChunks.includes(c) ? burstChunk : noise, push);
    const grown = mem() - before;

    const series = builder.finish();
    expect(series.momentary.length).toBe(hours * 36_000);
    // Stored data for 3 hours: two Int16 series plus the mask, about 0.5 MB.
    expect(series.momentary.byteLength + series.shortTerm.byteLength + series.valid.byteLength).toBe(540_000);
    expect(grown).toBeLessThan(16 * 1024 * 1024);

    const found = findMoments(series).map((m) => m.peakTime).sort((a, b) => a - b);
    expect(found).toHaveLength(10);
    burstChunks.forEach((c, i) => expect(Math.abs(found[i]! - (c * chunkSec + 5))).toBeLessThan(0.5));
    expect(computeScore(series).length).toBe(series.momentary.length);
  }, 180_000);
});

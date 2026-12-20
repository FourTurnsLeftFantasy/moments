import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { measure } from '@loudest/analyzer';
import { BURSTS, encodeWav16, synthBursts } from '../fixtures/synth.mts';
import { ebur128, findFfmpeg } from './ffmpeg';
import { ROOT } from './helpers';

const ffmpeg = findFfmpeg();

// M1 done-when: loudness matches ffmpeg ebur128 on the same fixture within 0.5 dB.
describe.skipIf(!ffmpeg)('analyzer against ffmpeg ebur128', () => {
  it('matches momentary and short-term loudness within 0.5 dB', () => {
    const samples = synthBursts({ ...BURSTS, durationSec: 120, burstTimes: [40, 82.5] });
    const file = path.join(ROOT, 'fixtures', 'ebur-check.wav');
    const wav = encodeWav16(samples);
    fs.writeFileSync(file, wav);

    // Measure what ffmpeg reads: the 16-bit quantised samples.
    const pcm = new Int16Array(wav.buffer, 44, samples.length);
    const quantised = Float32Array.from(pcm, (v) => v / 32768);
    const series = measure(quantised);
    const frames = ebur128(ffmpeg!, file);
    expect(frames.length).toBeGreaterThan(1000);

    let maxM = 0;
    let maxS = 0;
    let compared = 0;
    for (const f of frames) {
      const i = Math.round(f.t * 10) - 1;
      if (f.t < 3.5 || i >= series.momentary.length) continue;
      maxM = Math.max(maxM, Math.abs(series.momentary[i]! / 100 - f.m));
      maxS = Math.max(maxS, Math.abs(series.shortTerm[i]! / 100 - f.s));
      compared++;
    }
    console.log(`ebur128 comparison: ${compared} frames, max |dM| ${maxM.toFixed(2)} dB, max |dS| ${maxS.toFixed(2)} dB`);
    expect(compared).toBeGreaterThan(1000);
    expect(maxM).toBeLessThan(0.5);
    expect(maxS).toBeLessThan(0.5);
  }, 120_000);
});

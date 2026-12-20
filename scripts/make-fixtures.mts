// Generates the fixture audio: `npm run fixtures`. All of it is synthesised.
// If ffmpeg is on this machine it also wraps the tone pattern in a small video
// the owner can upload for Phase 0 test 1.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { findFfmpeg } from './find-ffmpeg.mts';
import { BURSTS, encodeWav16, synthBursts, synthFlat, synthMusic, synthTones, TONES } from '../fixtures/synth.mts';

const dir = path.join(import.meta.dirname, '..', 'fixtures');
const write = (name: string, samples: Float32Array) => {
  fs.writeFileSync(path.join(dir, name), encodeWav16(samples));
  console.log(`wrote fixtures/${name} (${(samples.length / 48000).toFixed(0)} s)`);
};

write('bursts.wav', synthBursts());
write('flat.wav', synthFlat());
write('music.wav', synthMusic());
write('tone-test.wav', synthTones());

const toneStarts = TONES.levelsDb.map((_, k) => TONES.gapSec + k * (TONES.toneSec + TONES.gapSec));
fs.writeFileSync(
  path.join(dir, 'expected.json'),
  JSON.stringify(
    {
      bursts: { burstTimesSec: BURSTS.burstTimes, toleranceSec: 0.5 },
      flat: { moments: 0 },
      music: { moments: 0 },
      toneTest: {
        freqHz: TONES.freq,
        levelsDbfs: TONES.levelsDb,
        relativeDb: TONES.levelsDb.map((d) => d - TONES.levelsDb[0]!),
        toneStartsSec: toneStarts,
        toneSec: TONES.toneSec,
      },
    },
    null,
    2,
  ) + '\n',
);
console.log('wrote fixtures/expected.json');

const ffmpeg = findFfmpeg();
if (ffmpeg) {
  const r = spawnSync(
    ffmpeg,
    [
      '-y', '-hide_banner', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'color=c=black:s=640x360:r=5',
      '-i', path.join(dir, 'tone-test.wav'),
      '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '256k',
      path.join(dir, 'tone-test.mp4'),
    ],
    { encoding: 'utf8' },
  );
  console.log(r.status === 0 ? 'wrote fixtures/tone-test.mp4 (upload this for test 1)' : `ffmpeg failed: ${r.stderr}`);
} else {
  console.log('ffmpeg not found; skipped fixtures/tone-test.mp4');
}

import { spawnSync } from 'node:child_process';

export { findFfmpeg } from '../scripts/find-ffmpeg.mts';

export interface EburFrame {
  t: number;
  m: number;
  s: number;
}

/** Runs ffmpeg's ebur128 filter on a file and returns its per-100 ms M and S values. */
export function ebur128(ffmpeg: string, file: string): EburFrame[] {
  const r = spawnSync(
    ffmpeg,
    ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=framelog=info', '-f', 'null', '-'],
    { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 },
  );
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${r.stderr.slice(-500)}`);
  const frames: EburFrame[] = [];
  for (const m of r.stderr.matchAll(/t:\s*([\d.]+)\s+TARGET:.*?M:\s*(-?[\d.]+)\s+S:\s*(-?[\d.]+)/g)) {
    frames.push({ t: Number(m[1]), m: Number(m[2]), s: Number(m[3]) });
  }
  return frames;
}

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

// ffmpeg is a dev-machine tool for checking generated fixtures only. It is never
// bundled and never touches anything from YouTube.
export function findFfmpeg(): string | undefined {
  const candidates: string[] = [];
  if (process.env.FFMPEG_PATH) candidates.push(process.env.FFMPEG_PATH);
  candidates.push('ffmpeg');
  const winget = path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'WinGet');
  candidates.push(path.join(winget, 'Links', 'ffmpeg.exe'));
  const packages = path.join(winget, 'Packages');
  if (fs.existsSync(packages)) {
    for (const pkg of fs.readdirSync(packages).filter((n) => n.startsWith('Gyan.FFmpeg'))) {
      for (const build of fs.readdirSync(path.join(packages, pkg))) {
        candidates.push(path.join(packages, pkg, build, 'bin', 'ffmpeg.exe'));
      }
    }
  }
  return candidates.find((c) => {
    if (c !== 'ffmpeg' && !fs.existsSync(c)) return false;
    return spawnSync(c, ['-version']).status === 0;
  });
}

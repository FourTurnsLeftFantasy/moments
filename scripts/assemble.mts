// Rebuilds a saved scan from the half-hourly pieces in a scan log, for `npm run repick`:
// `node scripts/assemble.mts <scan log> <out.json> [video id]`. Works on an unfinished (crashed) scan too.
import fs from 'node:fs';

const [logFile, outFile, onlyVideo] = process.argv.slice(2);
if (!logFile || !outFile) throw new Error('Give the scan log and the output file.');
const chunks = fs
  .readFileSync(logFile, 'utf8')
  .split(/\r?\n/)
  .filter((l) => l.includes('"kind":"scan-chunk"'))
  .map((l) => JSON.parse(l.slice(l.indexOf('{'))))
  // A log of side-by-side scans holds several videos; the third argument picks one.
  .filter((c) => !onlyVideo || c.videoId === onlyVideo);
if (!chunks.length) throw new Error('No scan pieces in that log.');
const bytes = (key: string) => Buffer.concat(chunks.map((c) => Buffer.from(c[key], 'base64'))).toString('base64');
const last = chunks[chunks.length - 1];
const anchors = chunks.flatMap((c) => c.anchors);
const out = {
  kind: 'scan-series',
  videoId: last.source === 'twitch' ? `tw:${last.videoId}` : last.videoId,
  complete: last.last === true,
  offsetSec: anchors[0]?.[1] ?? 0,
  anchors,
  hopMs: last.hopMs,
  momentary: bytes('momentary'),
  shortTerm: bytes('shortTerm'),
  laughHopSec: last.laughHopSec,
  laughWindowSec: last.laughWindowSec,
  laugh: last.laugh,
  keywordHits: last.keywordHits,
};
fs.writeFileSync(outFile, JSON.stringify(out));
console.log(`${chunks.length} pieces, ${(last.to / 36000).toFixed(2)} hours, complete=${out.complete}`);

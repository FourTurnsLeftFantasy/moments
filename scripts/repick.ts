// Re-picks a deck from a saved scan series with different settings, without
// re-watching: `npm run repick -- <series.json> [laughter threshold] [page url] [cards] [deck.json to write]`.
import fs from 'node:fs';
import { eventPeaks, findMoments, type KeywordHit, type Series } from '../packages/analyzer/src/index';
import { deckLink } from '../packages/shared/src/deck';

const [file, thresholdArg = '0.02', page = '', countArg = '10', deckOut = ''] = process.argv.slice(2);
if (!file) throw new Error('Give the path to a saved series file.');
const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
const int16 = (b64: string) => {
  const buf = Buffer.from(b64, 'base64');
  return new Int16Array(buf.buffer, buf.byteOffset, buf.byteLength / 2).slice();
};
const momentary = int16(saved.momentary);
const series: Series = {
  hopMs: saved.hopMs,
  momentary,
  shortTerm: int16(saved.shortTerm),
  valid: new Uint8Array(momentary.length).fill(1),
  algorithmVersion: 1,
};
// Long streams contain silent stretches (muted sections, breaks). Sound returning after
// silence is not a loud moment, and a quiet break makes ordinary talk look loud. So:
// silence and the minute either side of it are left out, and everything quieter than
// 12 dB under the video's usual level is treated as being at that level.
{
  const sample = Array.from(momentary.filter((_, i) => i % 20 === 0)).sort((a, b) => a - b);
  const usual = sample[sample.length >> 1]!;
  const floor = usual - 1200;
  const SILENT = -6000;
  const n = momentary.length;
  let silentSec = 0;
  for (let i = 0; i < n; ) {
    if (momentary[i]! > SILENT) {
      i++;
      continue;
    }
    let j = i;
    while (j < n && momentary[j]! <= SILENT) j++;
    if (j - i >= 50) {
      silentSec += (j - i) / 10;
      for (let k = Math.max(0, i - 600); k < Math.min(n, j + 600); k++) series.valid[k] = 0;
    }
    i = j;
  }
  for (let i = 0; i < n; i++) {
    if (momentary[i]! < floor) momentary[i] = floor;
    if (series.shortTerm[i]! < floor) series.shortTerm[i] = floor;
  }
  console.log(`usual level ${(usual / 100).toFixed(1)} dB, quiet floor ${(floor / 100).toFixed(1)} dB, silence ${Math.round(silentSec)} s (left out with a minute either side)`);
}
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const offset: number = saved.offsetSec;
// Seconds of analysed audio to video time, by the scan's anchors when it has them.
const anchors: Array<[number, number]> = saved.anchors ?? [];
const vt = (sec: number) => {
  let k = -1;
  for (let i = 0; i < anchors.length && anchors[i]![0] <= sec; i++) k = i;
  return k < 0 ? sec + offset : anchors[k]![1] + (sec - anchors[k]![0]);
};
const laugh: number[] = saved.laugh;
const threshold = Number(thresholdArg);

const sorted = [...laugh].sort((a, b) => a - b);
const q = (p: number) => sorted[Math.floor(p * (sorted.length - 1))];
console.log(`laughter scores: ${laugh.length} windows, median ${q(0.5)}, p90 ${q(0.9)}, p95 ${q(0.95)}, p99 ${q(0.99)}, max ${q(1)}`);
const funny = eventPeaks(laugh, { threshold, hopSec: saved.laughHopSec, windowSec: saved.laughWindowSec });
console.log(`laughter peaks at threshold ${threshold}: ${funny.map((h) => `${clock(vt(h.time))} (${h.confidence})`).join(', ') || 'none'}`);
const keywords: KeywordHit[] = saved.keywordHits;
console.log(`keyword hits: ${keywords.map((h) => clock(vt(h.time))).join(', ') || 'none'}`);

const moments = findMoments(series, { count: Number(countArg) }, [...keywords, ...funny]);
for (const m of moments) {
  console.log(`${m.rank}. ${clock(vt(m.start))}-${clock(vt(m.end))}  ${m.score.toFixed(2)}  ${m.reasons.join(' + ')}  https://youtu.be/${saved.videoId}?t=${Math.floor(vt(m.start))}`);
}
if (page) {
  console.log(
    deckLink(page, {
      v: 1,
      name: saved.name ?? 'Scan',
      moments: moments.map((m) => ({ id: saved.videoId, start: vt(m.start), end: vt(m.end), title: saved.title ?? '', why: m.reasons.join(' + ') })),
    }),
  );
}

if (deckOut) {
  fs.writeFileSync(
    deckOut,
    JSON.stringify({
      v: 1,
      name: saved.name ?? 'Scan',
      moments: moments.map((m) => ({ id: saved.videoId, start: +vt(m.start).toFixed(1), end: +vt(m.end).toFixed(1), title: saved.title ?? '', why: m.reasons.join(' + ') })),
    }),
  );
}

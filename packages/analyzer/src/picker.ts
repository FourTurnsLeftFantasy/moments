export interface PickOptions {
  /** X: how many moments to return. */
  count: number;
  /** Seconds of clip before the peak. */
  pre: number;
  /** Seconds of clip after the peak. */
  post: number;
  /** A peak must score at least this many dB to count. Untested starting value. */
  floorDb: number;
  /** Extra spacing on top of pre + post between picked peaks. */
  spacerSec: number;
  /** Seconds per score point. */
  hopSec: number;
}

export const DEFAULT_PICK: PickOptions = {
  count: 10,
  pre: 10,
  post: 10,
  floorDb: 3,
  spacerSec: 10,
  hopSec: 0.1,
};

export interface Moment {
  /** Video time of the peak, seconds. */
  peakTime: number;
  start: number;
  end: number;
  score: number;
  /** 1 is the best. */
  rank: number;
  /** 'loud', and later keyword phrases. */
  reasons: string[];
}

export interface Candidate {
  time: number;
  score: number;
  reasons: string[];
  /** Orders candidates whose scores are equal; higher goes first. Measured loud peaks (no value) lead. */
  tiebreak?: number;
}

/** Local maxima of the score at or above the floor. A flat top yields its midpoint. */
export function localMaxima(score: Float32Array, floorDb: number, hopSec: number): Candidate[] {
  const out: Candidate[] = [];
  const n = score.length;
  let i = 0;
  while (i < n) {
    const v = score[i]!;
    if (v < floorDb) {
      i++;
      continue;
    }
    let j = i;
    while (j + 1 < n && score[j + 1] === v) j++;
    const left = i > 0 ? score[i - 1]! : -Infinity;
    const right = j + 1 < n ? score[j + 1]! : -Infinity;
    if (v > left && v > right) {
      out.push({ time: ((i + j) / 2 + 0.5) * hopSec, score: v, reasons: ['loud'] });
    }
    i = j + 1;
  }
  return out;
}

const tie = (c: { tiebreak?: number }) => c.tiebreak ?? 2;

function distinctClips(picked: Candidate[], o: PickOptions, duration: number): Array<Moment & { tiebreak: number }> {
  const clips = picked
    .map((c) => ({
      peakTime: c.time,
      start: Math.max(0, c.time - o.pre),
      end: Math.min(duration, c.time + o.post),
      score: c.score,
      rank: 0,
      reasons: [...c.reasons],
      tiebreak: tie(c),
    }))
    .sort((a, b) => a.start - b.start);
  const merged: Array<Moment & { tiebreak: number }> = [];
  for (const clip of clips) {
    const last = merged[merged.length - 1];
    if (last && clip.start < last.end) {
      last.end = Math.max(last.end, clip.end);
      for (const r of clip.reasons) if (!last.reasons.includes(r)) last.reasons.push(r);
      if (clip.score > last.score) {
        last.score = clip.score;
        last.peakTime = clip.peakTime;
        last.tiebreak = clip.tiebreak;
      }
    } else merged.push(clip);
  }
  return merged;
}

/**
 * Greedy separated peak picking. Takes candidates from the highest score down,
 * skipping any within pre + post + spacer of a peak already taken, until
 * `count` distinct clips exist or candidates run out. Clips are clamped to the
 * video; overlapping clips merge and further candidates backfill the count.
 */
export function pickFromCandidates(
  candidates: Candidate[],
  durationSec: number,
  options: Partial<PickOptions> = {},
): Moment[] {
  const o = { ...DEFAULT_PICK, ...options };
  const radius = o.pre + o.post + o.spacerSec;
  const ordered = [...candidates].sort(
    (a, b) => b.score - a.score || tie(b) - tie(a) || a.time - b.time,
  );
  const taken: Candidate[] = [];
  let clips: Array<Moment & { tiebreak: number }> = [];
  for (const c of ordered) {
    if (clips.length >= o.count) break;
    if (taken.some((t) => Math.abs(t.time - c.time) < radius)) continue;
    taken.push(c);
    clips = distinctClips(taken, o, durationSec);
  }
  clips.sort((a, b) => b.score - a.score || b.tiebreak - a.tiebreak || a.peakTime - b.peakTime);
  return clips.map(({ tiebreak: _tiebreak, ...clip }, i) => ({ ...clip, rank: i + 1 }));
}

export function pickMoments(score: Float32Array, options: Partial<PickOptions> = {}): Moment[] {
  const o = { ...DEFAULT_PICK, ...options };
  return pickFromCandidates(localMaxima(score, o.floorDb, o.hopSec), score.length * o.hopSec, o);
}

import type { Candidate } from './picker';

// Keyword spotting on words a speech recogniser reports as the video plays.
// Words are compared by sound, not spelling, so a shouted catchphrase that the
// recogniser writes several ways still counts. Only the configured phrase, its
// time and a confidence are kept; the heard words are never stored.

export interface KeywordSpec {
  /** What a hit is called on a card, e.g. "alright". */
  label: string;
  /** Ways the recogniser may write it, e.g. ["alright", "ball right", "bull ride"]. */
  variants: string[];
  /**
   * Match the written word itself, not its sound. For short everyday words, whose
   * sound key would also match many other words ("chat" sounds like "cat", "cut", "kid").
   */
  exact?: boolean;
  /**
   * For words said all the time: a hit only labels and boosts a loud moment it is
   * said in. It never becomes a card of its own.
   */
  loudOnly?: boolean;
}

export interface HeardWord {
  text: string;
  /** Video time the word starts, seconds. */
  start: number;
  /** 0 to 1, if the recogniser gives one. */
  conf?: number;
}

export interface KeywordHit {
  phrase: string;
  time: number;
  confidence: number;
  /** From the keyword's loudOnly setting. */
  loudOnly?: boolean;
}

export interface KeywordOptions {
  /** How many sound-key edits a match may be off by. 0 = must sound the same as a listed variant. */
  maxDistance: number;
  /** A phrase may span at most this many seconds of speech. */
  maxSpanSec: number;
  /** Hits of the same phrase closer than this are one hit. */
  mergeSec: number;
  /** A hit this close to a loud peak boosts that moment instead of adding a new one. */
  nearSec: number;
  /** Added to a loud moment with a keyword nearby. Untested starting value; M6 tunes it. */
  boost: number;
  /** A loudOnly hit must be this close to the loud peak, i.e. said in the loud moment itself. */
  loudOnlyNearSec: number;
}

export const DEFAULT_KEYWORDS: KeywordOptions = {
  maxDistance: 0,
  maxSpanSec: 2.5,
  mergeSec: 2,
  nearSec: 20,
  boost: 0.15,
  loudOnlyNearSec: 5,
};

const MAX_WORDS = 4;

/**
 * Reduces text to a rough sound key: silent letters dropped, similar consonants
 * merged, every vowel run written as "a", word breaks removed.
 * "alright", "all right" -> "alrat"; "ball right", "bull ride" -> "balrat".
 */
export function soundKey(text: string): string {
  const words = text
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  let out = '';
  for (let w of words) {
    w = w.replace(/gh/g, '').replace(/ph/g, 'f').replace(/ck/g, 'k');
    if (w.length > 3) w = w.replace(/e$/, '');
    w = w.replace(/[cq]/g, 'k').replace(/z/g, 's').replace(/d/g, 't').replace(/v/g, 'f').replace(/[wh]/g, '');
    out += w.replace(/[aeiouy]+/g, 'a');
  }
  return out.replace(/(.)\1+/g, '$1');
}

/** Lower-case letters only: "Chat," and "chat" are the same. */
function letters(text: string): string {
  return text.toLowerCase().replace(/[^a-z]/g, '');
}

function editDistance(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length]!;
}

/** Finds configured phrases in a run of recognised words. */
export function findKeywordHits(
  words: HeardWord[],
  specs: KeywordSpec[],
  options: Partial<KeywordOptions> = {},
): KeywordHit[] {
  const o = { ...DEFAULT_KEYWORDS, ...options };
  const targets = specs.flatMap((spec) =>
    spec.variants
      .map((v) => ({ label: spec.label, exact: spec.exact === true, loudOnly: spec.loudOnly === true, key: spec.exact ? letters(v) : soundKey(v) }))
      .filter((t) => t.key.length >= 3),
  );
  const raw: KeywordHit[] = [];
  for (let i = 0; i < words.length; i++) {
    let joined = '';
    let conf = 0;
    for (let n = 1; n <= MAX_WORDS && i + n <= words.length; n++) {
      const w = words[i + n - 1]!;
      if (w.start - words[i]!.start > o.maxSpanSec) break;
      joined += ` ${w.text}`;
      conf += w.conf ?? 1;
      const key = soundKey(joined);
      const spelled = letters(joined);
      for (const t of targets) {
        if (t.exact) {
          if (spelled === t.key) raw.push({ phrase: t.label, time: words[i]!.start, confidence: conf / n, ...(t.loudOnly && { loudOnly: true }) });
          continue;
        }
        // Short keys must match exactly; fuzzy matching on them hits everything.
        const allowed = t.key.length >= 5 ? o.maxDistance : 0;
        const d = editDistance(key, t.key, allowed);
        if (d <= allowed) {
          raw.push({ phrase: t.label, time: words[i]!.start, confidence: (conf / n) * (1 - 0.2 * d), ...(t.loudOnly && { loudOnly: true }) });
        }
      }
    }
  }
  // Overlapping word groups and repeats of one shout collapse to the best hit.
  raw.sort((a, b) => a.time - b.time);
  const hits: KeywordHit[] = [];
  for (const hit of raw) {
    const same = hits.find((h) => h.phrase === hit.phrase && hit.time - h.time <= o.mergeSec);
    if (!same) hits.push({ ...hit });
    else if (hit.confidence > same.confidence) same.confidence = hit.confidence;
  }
  return hits;
}

/**
 * Folds keyword hits into the loud candidates. A hit near a picked loud moment
 * boosts that moment and labels it. Any other hit becomes a candidate of its
 * own, scored at the median of the picked loud moments, so a quiet punchline
 * can still make the deck. The `picked` argument is the loud-only deck;
 * without it every loud candidate counts as picked.
 */
export function addKeywordCandidates(
  loud: Candidate[],
  hits: KeywordHit[],
  fallbackScore: number,
  options: Partial<KeywordOptions> = {},
  picked?: Array<{ peakTime: number; score: number }>,
): Candidate[] {
  const o = { ...DEFAULT_KEYWORDS, ...options };
  const out = loud.map((c) => ({ ...c, reasons: [...c.reasons] }));
  const pickedTimes = picked ? new Set(picked.map((p) => p.peakTime)) : undefined;
  const boostable = out.filter((c) => !pickedTimes || pickedTimes.has(c.time));
  const sorted = (picked ?? loud).map((c) => c.score).sort((a, b) => a - b);
  const median = sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)]! : fallbackScore;
  // Stand-alone hits all get the same score, so they are ordered by how strong each is
  // within its own kind (best keyword and best funny moment first), not by time.
  const standing = new Map<KeywordHit, number>();
  for (const phrase of new Set(hits.filter((h) => !h.loudOnly).map((h) => h.phrase))) {
    const same = hits.filter((h) => h.phrase === phrase).sort((a, b) => b.confidence - a.confidence);
    same.forEach((h, i) => standing.set(h, 1 - i / same.length));
  }
  for (const hit of hits) {
    let nearest: Candidate | undefined;
    const reach = hit.loudOnly ? o.loudOnlyNearSec : o.nearSec;
    for (const c of boostable) {
      const d = Math.abs(c.time - hit.time);
      if (d <= reach && (!nearest || d < Math.abs(nearest.time - hit.time))) nearest = c;
    }
    if (nearest) {
      if (!nearest.reasons.includes(hit.phrase)) {
        nearest.reasons.push(hit.phrase);
        nearest.score += o.boost;
      }
    } else if (!hit.loudOnly) {
      out.push({ time: hit.time, score: median, reasons: [hit.phrase], tiebreak: standing.get(hit) });
    }
  }
  return out;
}

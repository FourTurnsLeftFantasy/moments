// Pure TypeScript. No Electron or Node imports here (tests/purity.test.ts enforces it).

import { addKeywordCandidates, type KeywordHit, type KeywordOptions } from './keywords';
import { DEFAULT_PICK, localMaxima, pickFromCandidates, type Moment, type PickOptions } from './picker';
import { computeScore, type ScoreOptions } from './score';
import type { Series } from './series';

export * from './kweight';
export * from './loudness';
export * from './series';
export * from './score';
export * from './picker';
export * from './keywords';
export * from './events';

/**
 * Stored series (and any stored keyword hits) in, moments out. Changing X, pre, post, weights or the floor
 * only re-runs this; no new scan is needed.
 */
export function findMoments(
  series: Series,
  options: Partial<ScoreOptions & PickOptions & KeywordOptions> = {},
  keywordHits: KeywordHit[] = [],
): Moment[] {
  const hopSec = series.hopMs / 1000;
  const o = { ...DEFAULT_PICK, ...options, hopSec };
  const score = computeScore(series, options);
  const loud = localMaxima(score, o.floorDb, hopSec);
  const duration = score.length * hopSec;
  const loudDeck = pickFromCandidates(loud, duration, o);
  if (!keywordHits.length) return loudDeck;
  // Keywords are scored against the loud-only deck, then the deck is picked again with them in it.
  const candidates = addKeywordCandidates(loud, keywordHits, o.floorDb, options, loudDeck);
  return pickFromCandidates(candidates, duration, o);
}

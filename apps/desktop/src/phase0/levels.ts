// Simple loudness helpers for Phase 0 test 1: unweighted mean square per 100 ms
// block, and automatic detection of tone sections separated by gaps.

export function meanSquare(samples: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i]! * samples[i]!;
  return samples.length ? sum / samples.length : 0;
}

export function toDb(ms: number): number {
  return ms > 1e-12 ? 10 * Math.log10(ms) : -120;
}

export interface Section {
  startSec: number;
  endSec: number;
  /** Power-domain mean level of the section, edges trimmed, in dBFS. */
  db: number;
}

/**
 * Groups consecutive blocks above a gate into sections. The gate sits `rangeDb`
 * below the loudest block, so it follows the capture level at any system volume.
 */
export function findSections(
  blockMs: number[],
  opts: { blockSec?: number; rangeDb?: number; minBlocks?: number; trimBlocks?: number } = {},
): Section[] {
  const { blockSec = 0.1, rangeDb = 55, minBlocks = 5, trimBlocks = 2 } = opts;
  if (blockMs.length === 0) return [];
  const dbs = blockMs.map(toDb);
  const peak = Math.max(...dbs);
  if (peak <= -119) return [];
  const gate = Math.max(peak - rangeDb, -110);

  const sections: Section[] = [];
  let start = -1;
  const close = (end: number) => {
    if (start >= 0 && end - start >= minBlocks) {
      const a = start + trimBlocks;
      const b = end - trimBlocks;
      const core = b > a ? blockMs.slice(a, b) : blockMs.slice(start, end);
      const mean = core.reduce((s, v) => s + v, 0) / core.length;
      sections.push({ startSec: start * blockSec, endSec: end * blockSec, db: toDb(mean) });
    }
    start = -1;
  };
  dbs.forEach((db, i) => {
    if (db > gate) {
      if (start < 0) start = i;
    } else close(i);
  });
  close(dbs.length);
  return sections;
}

/** Level of each section relative to the first, in dB. */
export function relativeLevels(sections: Section[]): number[] {
  const first = sections[0];
  return first ? sections.map((s) => s.db - first.db) : [];
}

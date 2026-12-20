import { describe, expect, it } from 'vitest';
import { findSections, meanSquare, relativeLevels, toDb } from '../apps/desktop/src/phase0/levels';

function tone(db: number, seconds: number): number[] {
  // A sine of amplitude A has mean square A^2/2.
  const amp = 10 ** (db / 20);
  const block = new Float32Array(4800);
  for (let i = 0; i < block.length; i++) block[i] = amp * Math.sin((2 * Math.PI * 1000 * i) / 48000);
  return Array(Math.round(seconds * 10)).fill(meanSquare(block));
}
const gap = (seconds: number) => Array(Math.round(seconds * 10)).fill(0);

describe('phase 0 level helpers', () => {
  it('measures a full-scale sine at -3.01 dB', () => {
    expect(toDb(tone(0, 0.1)[0]!)).toBeCloseTo(-3.01, 2);
  });

  it('finds tone sections and their relative levels', () => {
    const blocks = [...gap(1), ...tone(-20, 2), ...gap(1), ...tone(-30, 2), ...gap(1), ...tone(-50, 2), ...gap(1)];
    const sections = findSections(blocks);
    expect(sections).toHaveLength(3);
    expect(sections[0]!.startSec).toBeCloseTo(1, 5);
    expect(sections[1]!.startSec).toBeCloseTo(4, 5);
    const rel = relativeLevels(sections);
    expect(rel[1]).toBeCloseTo(-10, 3);
    expect(rel[2]).toBeCloseTo(-30, 3);
  });

  it('returns nothing for silence', () => {
    expect(findSections(gap(5))).toEqual([]);
  });
});

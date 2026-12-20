import { KWeighting } from './kweight';

export const SAMPLE_RATE = 48_000;
export const BLOCK_MS = 100;
export const BLOCK_SIZE = (SAMPLE_RATE * BLOCK_MS) / 1000;
export const MOMENTARY_BLOCKS = 4; // 400 ms
export const SHORT_TERM_BLOCKS = 30; // 3 s
export const SILENCE_DB = -120;

export function loudnessDb(meanSquare: number): number {
  return meanSquare > 1e-12 ? Math.max(SILENCE_DB, -0.691 + 10 * Math.log10(meanSquare)) : SILENCE_DB;
}

/**
 * Streaming loudness meter. Feed mono 48 kHz chunks of any size; every 100 ms
 * of audio it reports momentary (400 ms) and short-term (3 s) loudness. Memory
 * use is fixed: filter state plus the last 30 block energies.
 */
export class LoudnessStream {
  private readonly filter = new KWeighting();
  private readonly ring = new Float64Array(SHORT_TERM_BLOCKS);
  private acc = 0;
  private filled = 0;
  private blocks = 0;

  /** Number of complete 100 ms blocks seen so far. */
  get blockCount(): number {
    return this.blocks;
  }

  push(samples: Float32Array, onBlock: (index: number, momentary: number, shortTerm: number) => void): void {
    let pos = 0;
    while (pos < samples.length) {
      const take = Math.min(BLOCK_SIZE - this.filled, samples.length - pos);
      this.acc += this.filter.sumSquares(samples, pos, pos + take);
      this.filled += take;
      pos += take;
      if (this.filled === BLOCK_SIZE) {
        this.ring[this.blocks % SHORT_TERM_BLOCKS] = this.acc / BLOCK_SIZE;
        this.acc = 0;
        this.filled = 0;
        const index = this.blocks++;
        onBlock(index, this.windowLoudness(MOMENTARY_BLOCKS), this.windowLoudness(SHORT_TERM_BLOCKS));
      }
    }
  }

  // Before a window is full the missing blocks count as silence, as reference EBU R128 meters do.
  private windowLoudness(n: number): number {
    let sum = 0;
    const have = Math.min(n, this.blocks);
    for (let k = 1; k <= have; k++) {
      sum += this.ring[(this.blocks - k) % SHORT_TERM_BLOCKS]!;
    }
    return loudnessDb(sum / n);
  }
}

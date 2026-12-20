// ITU-R BS.1770 K-weighting at 48 kHz: a high-shelf stage followed by a
// high-pass stage. Coefficients are the standard's published 48 kHz values.

const S_B0 = 1.53512485958697;
const S_B1 = -2.69169618940638;
const S_B2 = 1.19839281085285;
const S_A1 = -1.69065929318241;
const S_A2 = 0.73248077421585;

const H_B0 = 1.0;
const H_B1 = -2.0;
const H_B2 = 1.0;
const H_A1 = -1.99004745483398;
const H_A2 = 0.99007225036621;

/** Streaming K-weighting filter. Holds four numbers of state; no audio is kept. */
export class KWeighting {
  private z1 = 0;
  private z2 = 0;
  private w1 = 0;
  private w2 = 0;

  /** Filters samples[from, to) and returns the sum of squares of the weighted signal. */
  sumSquares(samples: Float32Array, from: number, to: number): number {
    let { z1, z2, w1, w2 } = this;
    let sum = 0;
    for (let i = from; i < to; i++) {
      const x = samples[i]!;
      const y1 = S_B0 * x + z1;
      z1 = S_B1 * x - S_A1 * y1 + z2;
      z2 = S_B2 * x - S_A2 * y1;
      const y2 = H_B0 * y1 + w1;
      w1 = H_B1 * y1 - H_A1 * y2 + w2;
      w2 = H_B2 * y1 - H_A2 * y2;
      sum += y2 * y2;
    }
    this.z1 = z1;
    this.z2 = z2;
    this.w1 = w1;
    this.w2 = w2;
    return sum;
  }

  reset(): void {
    this.z1 = this.z2 = this.w1 = this.w2 = 0;
  }
}

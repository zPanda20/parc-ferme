/**
 * Outdoor echo: sound off the stands, the barriers and the trees. It is smeared so finely that no
 * single echo can be picked out; one or two clear ones make everything sound metallic.
 */
import { decay } from './dsp';

/** Delays (s) that smear the sound, then those that go round, none a multiple of another. */
const SMEAR = [0.0047, 0.0071, 0.0113, 0.0173];
const ROUND = [0.0411, 0.0533, 0.0677, 0.0839];
const SMEAR_GAIN = 0.62;
/** How much is left after a time round, and how dull it gets: treble is lost first. */
const KEEP = 0.62;
const TREBLE = 0.22;

interface Delay {
  line: Float32Array;
  at: number;
  low: number;
}

export class Echo {
  private readonly smear: Delay[];
  private readonly round: Delay[];
  private quiet = 0;
  private readonly quietK: number;

  constructor(sr: number) {
    const make = (s: number): Delay => ({ line: new Float32Array(Math.round(s * sr)), at: 0, low: 0 });
    this.smear = SMEAR.map(make);
    this.round = ROUND.map(make);
    this.quietK = decay(0.02, sr);
  }

  render(left: Float32Array, right: Float32Array, n: number, amount: number): void {
    const [a, b, c, d] = this.round as [Delay, Delay, Delay, Delay];
    for (let i = 0; i < n; i++) {
      let x = (left[i]! + right[i]!) * 0.5;
      for (const s of this.smear) {
        const old = s.line[s.at]!;
        const into = x + old * SMEAR_GAIN;
        s.line[s.at] = into;
        s.at = (s.at + 1) % s.line.length;
        x = old - into * SMEAR_GAIN;
      }
      // No rumble in the echo.
      this.quiet = x + (this.quiet - x) * this.quietK;
      x -= this.quiet;
      const va = a.line[a.at]!;
      const vb = b.line[b.at]!;
      const vc = c.line[c.at]!;
      const vd = d.line[d.at]!;
      const half = (va + vb + vc + vd) * 0.5;
      pass(a, x + (va - half) * KEEP);
      pass(b, x + (vb - half) * KEEP);
      pass(c, x + (vc - half) * KEEP);
      pass(d, x + (vd - half) * KEEP);
      left[i]! += (va + vc) * amount;
      right[i]! += (vb + vd) * amount;
    }
  }
}

function pass(e: Delay, x: number): void {
  e.low += (x - e.low) * TREBLE;
  e.line[e.at] = e.low;
  e.at = (e.at + 1) % e.line.length;
}

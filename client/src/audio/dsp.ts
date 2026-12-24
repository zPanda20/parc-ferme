/** Small building blocks for sound, from RallyX Manager. Plain maths, no browser code: scripts and tests run it too. */

/** A fast noise source with its own state. Only for sound: the race never uses it. */
export class Noise {
  private s: number;
  constructor(seed: number) {
    this.s = Math.imul(seed + 1, 0x9e3779b1) | 0 || 1;
  }
  /** -1..1 */
  next(): number {
    let s = this.s;
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    this.s = s;
    return s / 0x80000000;
  }
  /** 0..1 */
  unit(): number {
    return this.next() * 0.5 + 0.5;
  }
}

/** State-variable filter: low and band pass from one input. */
export class Svf {
  low = 0;
  /** Peaks at 1, whatever q is. */
  band = 0;
  private k = 1;
  private a1 = 0;
  private a2 = 0;
  private a3 = 0;
  private ic1 = 0;
  private ic2 = 0;

  constructor(
    private readonly sampleRate: number,
    freq: number,
    q: number,
  ) {
    this.set(freq, q);
  }

  set(freq: number, q: number): void {
    const g = Math.tan((Math.PI * Math.min(freq, this.sampleRate * 0.45)) / this.sampleRate);
    this.k = 1 / q;
    this.a1 = 1 / (1 + g * (g + this.k));
    this.a2 = g * this.a1;
    this.a3 = g * this.a2;
  }

  run(x: number): void {
    const v3 = x - this.ic2;
    const v1 = this.a1 * this.ic1 + this.a2 * v3;
    const v2 = this.ic2 + this.a2 * this.ic1 + this.a3 * v3;
    this.ic1 = 2 * v1 - this.ic1;
    this.ic2 = 2 * v2 - this.ic2;
    this.low = v2;
    this.band = v1 * this.k;
  }
}

/** Soft clipping: close to tanh, much cheaper. */
export function soft(x: number): number {
  if (x > 3) return 1;
  if (x < -3) return -1;
  const x2 = x * x;
  return (x * (27 + x2)) / (27 + 9 * x2);
}

export const clamp = (v: number, low: number, high: number): number => (v < low ? low : v > high ? high : v);

/** How far to move towards a target in `dt` seconds, to get most of the way there in `seconds`. */
export const ease = (dt: number, seconds: number): number => 1 - Math.exp(-dt / seconds);

/** Per-sample factor of a decay that takes `seconds` to fall to 1/e. */
export const decay = (seconds: number, sampleRate: number): number => Math.exp(-1 / (seconds * sampleRate));

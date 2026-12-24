/**
 * The V12 in assets/sounds/v12.wav: 51 engine cycles (two turns of the crank, twelve cylinders
 * firing) cut from a recording, all made equally long and lined up with each other. It holds them
 * twice: as recorded, and with the higher notes of the exhaust lifted for a race engine.
 * docs/sound.md says how it was made.
 */
import type { Noise } from './dsp';

/** Samples in a cycle. */
export const CYCLE = 768;
/** Cycles played in one go. Half of them are faded into the next group. */
const GROUP = 24;
const WAV_HEADER = 44;

export interface Recording {
  /** The same cycles in both. */
  road: Float32Array;
  race: Float32Array;
}

/** From a 16-bit mono WAV file with a plain header. */
export function readRecording(file: ArrayBuffer): Recording {
  const all = Float32Array.from(new Int16Array(file, WAV_HEADER), (v) => v / 32768);
  const half = all.length / 2;
  if (half % CYCLE !== 0) throw new Error('v12.wav does not hold whole engine cycles');
  return { road: all.slice(0, half), race: all.slice(half) };
}

/** A smooth curve through four samples. Straight lines between them would add a digital edge. */
function between(x: Float32Array, i: number, u: number): number {
  const b = x[i]!;
  const c = x[i + 1]!;
  const a = i > 0 ? x[i - 1]! : b;
  const d = x[i + 2] ?? c;
  return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
}

/** Plays the cycles at any revs. It hops between random places in the recording, so that no loop is heard. */
export class CyclePlayer {
  /** The first cycle of the two groups that overlap, and how far each has got (in cycles). */
  private readonly from: [number, number];
  private readonly at: [number, number] = [0, GROUP / 2];
  private readonly starts: number;

  constructor(
    private readonly recording: Recording,
    private readonly noise: Noise,
  ) {
    this.starts = recording.road.length / CYCLE - GROUP;
    this.from = [this.pick(), this.pick()];
  }

  private pick(): number {
    return Math.min(this.starts - 1, Math.floor(this.noise.unit() * this.starts));
  }

  /** Moves on by `step` cycles. `race` 0..1 goes from the recorded sound to the race engine's. */
  next(step: number, race: number): number {
    const { road, race: hard } = this.recording;
    let y = 0;
    for (let k = 0; k < 2; k++) {
      let at = this.at[k]! + step;
      if (at >= GROUP) {
        at -= GROUP;
        this.from[k] = this.pick();
      }
      this.at[k] = at;
      const p = (this.from[k]! + at) * CYCLE;
      const i = Math.floor(p);
      const u = p - i;
      const a = between(road, i, u);
      const b = between(hard, i, u);
      // Up and down in a soft curve: the two groups always add up to one.
      const t = 1 - Math.abs((2 * at) / GROUP - 1);
      y += (a + (b - a) * race) * t * t * (3 - 2 * t);
    }
    return y;
  }
}

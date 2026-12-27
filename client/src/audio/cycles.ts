/**
 * Recorded engines, cut into single cycles (two turns of the crank), all made equally long and lined
 * up with each other. assets/sounds/v12.wav holds 51 of a V12, twice: as recorded, and with the higher
 * notes of the exhaust lifted for a race engine. assets/sounds/v8.wav holds 25 of a V8.
 * docs/sound.md says how they were made.
 */
import type { Noise } from './dsp';

/** Samples in a cycle of each. */
export const CYCLE = 768;
export const V8_CYCLE = 1200;
/** Cycles played in one go. Half of them are faded into the next group. */
const GROUP = 24;
const WAV_HEADER = 44;

export interface Recording {
  /** The same cycles in both. */
  road: Float32Array;
  race: Float32Array;
}

/** What the mixer plays from. */
export interface Recordings {
  v12: Recording;
  /** Cycles of V8_CYCLE samples. */
  v8: Float32Array;
}

/** From 16-bit mono WAV files with a plain header. */
const samples = (file: ArrayBuffer) => Float32Array.from(new Int16Array(file, WAV_HEADER), (v) => v / 32768);

export function readRecordings(v12: ArrayBuffer, v8: ArrayBuffer): Recordings {
  const deep = samples(v8);
  if (deep.length % V8_CYCLE !== 0) throw new Error('v8.wav does not hold whole engine cycles');
  return { v12: readRecording(v12), v8: deep };
}

function readRecording(file: ArrayBuffer): Recording {
  const all = samples(file);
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
  private readonly at: [number, number];
  private readonly starts: number;

  constructor(
    private readonly recording: Recording,
    private readonly noise: Noise,
    private readonly cycle = CYCLE,
    private readonly group = GROUP,
  ) {
    this.at = [0, group / 2];
    this.starts = recording.road.length / cycle - group;
    this.from = [this.pick(), this.pick()];
  }

  private pick(): number {
    return Math.min(this.starts - 1, Math.floor(this.noise.unit() * this.starts));
  }

  /** Moves on by `step` cycles. `race` 0..1 goes from the recorded sound to the race engine's. */
  next(step: number, race: number): number {
    const { road, race: hard } = this.recording;
    const { cycle, group } = this;
    let y = 0;
    for (let k = 0; k < 2; k++) {
      let at = this.at[k]! + step;
      if (at >= group) {
        at -= group;
        this.from[k] = this.pick();
      }
      this.at[k] = at;
      const p = (this.from[k]! + at) * cycle;
      const i = Math.floor(p);
      const u = p - i;
      const a = between(road, i, u);
      const b = between(hard, i, u);
      // Up and down in a soft curve: the two groups always add up to one.
      const t = 1 - Math.abs((2 * at) / group - 1);
      y += (a + (b - a) * race) * t * t * (3 - 2 * t);
    }
    return y;
  }
}

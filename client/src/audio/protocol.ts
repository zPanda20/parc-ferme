/** What the page tells the audio thread: one row of numbers per car for each picture. */
import type { Recordings } from './cycles';
import type { EngineKind } from './engines';

/** Where each value is in a car's row. */
export const C = {
  /** Engine speed (rpm). */
  rpm: 0,
  /** Throttle, 0..1. */
  load: 1,
  /** 1 while the engine runs. */
  ignition: 2,
  /** 1 while the rev, launch or pit lane limiter cuts in. */
  limiter: 3,
  gear: 4,
  /** Road speed (m/s). */
  speed: 5,
  /** How loud the car is where the camera is. */
  gain: 6,
  /** -1 left .. 1 right. */
  pan: 7,
  /** The highest sound that gets to the camera (Hz): distance muffles. */
  cutoff: 8,
  /** Pitch factor for a car that comes or goes. */
  pitch: 9,
} as const;
export const CAR_STRIDE = 10;

export type MixerMessage =
  /** Once the page has loaded it. Until then there is no sound. */
  | { type: 'recordings'; recordings: Recordings }
  | { type: 'grid'; engines: EngineKind[] }
  | { type: 'frame'; cars: Float32Array }
  /** Fade out. */
  | { type: 'quiet' };

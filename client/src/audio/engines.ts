/** The engines a car can have, and how each sounds. Tune them here. None has a turbo. */
export const ENGINE_KINDS = ['v12', 'v10', 'v8'] as const;
export type EngineKind = (typeof ENGINE_KINDS)[number];
/** The stock cars' V8 is built another way: v8Voice.ts. */
export type OpenWheelEngine = Exclude<EngineKind, 'v8'>;

/** Levels are next to a note of about 1. */
export interface Engine {
  /** How hard each cylinder hits, in the order they fire. As many as there are cylinders. */
  cylinders: readonly number[];
  /** Its revs next to the ones in drive.ts. */
  revs: number;
  /**
   * The gap to every other cylinder is longer by this share, and the one after it shorter. 0 is an
   * even V12. A 90 degree V10 fires after 54 and 90 degrees in turn: 0.25. That is its rasp.
   */
  uneven: number;
  /** How much more every other cylinder pushes, -1..1: a growl an octave under the note. Below 0 it adds to the recording's own, above 0 it fights it. */
  growl: number;
  /** How loud the recording is in it. */
  recorded: number;
  /** Hard, separate puffs on top of the recording: how loud, and how sharp each is. */
  puffs: readonly [level: number, sharpness: number];
  /** The recorded sound turns into the race engine's between these revs. */
  race: readonly [from: number, until: number];
  /** How hard the note is pushed into the exhaust at no and at full throttle: more is harsher. */
  drive: readonly [shut: number, open: number];
  /** What the exhaust rings at (Hz), how sharply, and how loud. The higher ones are the scream. */
  exhaust: readonly (readonly [freq: number, q: number, level: number])[];
  /** Air rushing into the intakes. */
  intake: number;
  gears: number;
  /** How much the cylinders vary from one turn to the next, in time and in strength. Without it, it sounds like a synthesizer. */
  loose: readonly [time: number, strength: number];
  /** Seconds from one cylinder's hit to the next one's: shorter is choppier. */
  glide: number;
  /** Nothing much is heard above this at full throttle (Hz): lower is softer. */
  top: number;
  /** Rough, hot gas in the note itself. A clean note sounds digital. */
  grit: number;
  /** How much is left with the throttle shut. */
  shut: number;
  /** Seconds without power on an upshift, and how hard the bang after it is. */
  shift: readonly [cut: number, bang: number];
  /** Chance of a bang from each cylinder with the throttle shut at high revs. */
  bangs: number;
  /** Seconds the revs take to follow: a light engine is quicker. */
  inertia: number;
  level: number;
}

export const ENGINES: Record<OpenWheelEngine, Engine> = {
  // A baritone howl: twelve even cylinders, low, warm and smooth. It is heavy, so its revs swing slowly.
  v12: {
    cylinders: new Array<number>(12).fill(1),
    revs: 0.8,
    uneven: 0,
    growl: 0,
    recorded: 1,
    puffs: [0, 1],
    race: [4500, 9000],
    drive: [0.6, 1],
    exhaust: [
      [300, 0.8, 0.9],
      [760, 0.9, 0.5],
      [1550, 1, 0.22],
    ],
    intake: 0.3,
    gears: 0.012,
    loose: [0.02, 0.12],
    glide: 0.0012,
    top: 3400,
    grit: 0.5,
    shut: 0.4,
    shift: [0.075, 0],
    bangs: 0.004,
    inertia: 0.035,
    level: 1,
  },
  // A tearing scream: ten cylinders that fire at uneven gaps. It is light, revs higher, snaps through
  // the gears with a crack, and crackles on every lift.
  v10: {
    cylinders: [1.1, 1.43, 0.51, 0.71, 0.65, 1.41, 0.78, 1.05, 0.71, 1.64],
    revs: 1.18,
    uneven: 0.25,
    growl: -0.6,
    recorded: 0.4,
    puffs: [1.5, 9],
    race: [3500, 7000],
    drive: [1, 1.9],
    exhaust: [
      [560, 1, 0.3],
      [1700, 1.1, 1],
      [2700, 1.3, 0.55],
    ],
    intake: 0.16,
    gears: 0.02,
    loose: [0.045, 0.28],
    glide: 0.0003,
    top: 5200,
    grit: 0.75,
    shut: 0.34,
    shift: [0.03, 0.75],
    bangs: 0.05,
    inertia: 0.008,
    level: 0.62,
  },
};

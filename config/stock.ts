/**
 * The stock cars, which race on the ovals: every number that sets them apart from the open-wheel cars is
 * here. What isn't here they share. Change one, run `npm run ovals -- --cars stock` before and after, and
 * raise `version` in rules/stock/index.ts, because the same race now comes out differently.
 *
 * The idea: heavy cars with covered wheels and little wing. They run bumper to bumper and door to door,
 * push and lean on each other without breaking, and slide about, more so as the tyres wear.
 */
import type { Tuning } from '../rules/openwheel/tuning';
import { BATTLES } from './battles';
import { CONTACT } from './contact';
import { OVAL_GRIP } from './ovals';
import { SLIPSTREAM } from './overtaking';
import { SPACING } from './spacing';

/** A Gen 4 car: 5.1 m long and 1.9 m wide, with 1,540 kg. */
export const STOCK_CAR = { length: 5.1, width: 1.9, mass: 1540, wheelbase: 2.79, maxSpeed: 84, accel: 7.5, downforce: 0.00018, followGap: -4.1 };

export const STOCK_TUNING: Tuning = {
  battles: {
    ...BATTLES,
    /** From the middle of one car to the middle of the next: about half a metre between the doors. */
    room: 2.45,
    cleanRoom: 0.15,
    /** Neither lane is the quicker one, so rows of two and three last. */
    tighter: 1,
    nerve: 0.012,
  },
  contact: {
    ...CONTACT,
    /** Rubbing is part of it. */
    minSpeed: 3.5,
    /** It has no wings to lose. */
    frontWing: [Infinity, Infinity],
    rearWing: [Infinity, Infinity],
    suspension: [11, 22],
    puncture: 0.012,
    punctureMost: 0.2,
    speedLoss: 0.07,
    spin: 0.5,
    spinElsewhere: 0.1,
  },
  ovalGrip: {
    ...OVAL_GRIP,
    /** Less than an open-wheel car has: on a short, flat oval they brake for the turns. */
    most: 21,
    wear: 2.4,
    dirtyAir: { fresh: 0.006, worn: 0.06 },
    lift: 5,
  },
  slipstream: { ...SLIPSTREAM, strength: 0.13, width: 2.6 },
  spacing: { ...SPACING, tail: 0.25, side: 0.15, brake: 8, yield: 1.5 },
};

/** Leaning on the car alongside. */
export const LEANING = {
  /** Chance a second that a driver beside another starts to, for an average one. More aggressive drivers do it more. */
  chance: 0.2,
  /** For this long (s), at least and at most. */
  lasts: [0.7, 2],
  /** How far into the other car they steer (m): 0.4 is a nudge, 1.2 a shove. */
  by: [0.4, 0.75],
  /** The least of the car's length that has to overlap (share). Any less and it would hook the other's rear corner. */
  overlap: 0.45,
  /** Share of its speed the car that is leant on loses in a second, and the one that leans. */
  costs: { other: 0.006, own: 0.002 },
  /** How often the car that is leant on gets loose and spins, for an average driver. */
  spin: 0.006,
  /** Not in the scrum after the start (s). */
  settle: 10,
};

/** The tail steps out in a turn, and the driver catches it, or doesn't. */
export const SLIDES = {
  /** Chance in every turn on new tyres and on worn-out ones. */
  chance: { fresh: 0.05, worn: 0.4 },
  /** Right behind another car the air is dirty: this many times as likely. */
  dirtyAir: 1.6,
  /** How far it steps out (rad), at least and at most. */
  angle: [0.16, 0.34],
  /** Share of its speed the driver gives up to catch it. */
  lift: 0.02,
  /** How often it can't be caught, for an average driver. */
  spin: 0.006,
};

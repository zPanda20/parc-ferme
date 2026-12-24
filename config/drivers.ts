/**
 * What drivers' skills and traits do: every number to tune is here. Change one, run `npm run drama`
 * and `npm run skills` before and after, and raise `version` in rules/openwheel/index.ts, because
 * the same race now comes out differently.
 *
 * Skills go from 1 to 20. "Per point" is for each point above the average driver, or below: 15, and 12 for aggression.
 */

/** Speed gained per point, as a share, in the part of a corner a skill is for. Nobody is faster on a straight. */
export const PACE = {
  /** The slowest part of slow and medium corners. */
  cornering: 0.004,
  /** On the way in: how much more speed a driver keeps. */
  braking: 0.005,
  /** How much harder they brake before that. */
  brakingForce: 0.01,
  /** On the way out. */
  control: 0.005,
  /** And how much harder they can accelerate at low speed, before the wheels spin. It fades to nothing at `tractionUntil` (m/s). */
  traction: 0.016,
  tractionUntil: 65,
  /** Fast bends. */
  smoothness: 0.005,
  /** On a wet road control also helps all round the corner: this much per point where there is no grip at all. */
  controlInWet: 0.008,
};

/** Tyre wear saved per point of smoothness, as a share. */
export const WEAR_PER_SMOOTHNESS = 0.01;

/** How much less likely a car is to spin when it is hit or its tail steps out, per point of control. */
export const SPIN_PER_CONTROL = 0.08;

/** Dive bombs. The rest of their numbers are in overtaking.ts. */
export const DIVE_SKILL = {
  /** Added to the chance of making the corner per point of braking. Overtake artists and cautious drivers count as better and worse. */
  success: 0.03,
  /** A dive that fails ends in a spin this much less often per point of composure. */
  spin: 0.08,
};

/** Mistakes with another car close behind: the driver brakes too late and runs wide. */
export const PRESSURE = {
  /** The chance at each corner for an average driver, with a car right behind. */
  chance: 0.008,
  /** That is multiplied by this much more, or less, per point of composure. */
  perComposure: 0.2,
  /** How far behind a car is felt (m). The pressure fades evenly over this distance. */
  reach: 25,
  /** Speed lost, as a share, at least and at most, and for how long (s). */
  loss: [0.06, 0.14],
  seconds: 1.5,
  /** The share of these mistakes that end off the road, and how far past the edge (m), at least and at most. */
  offShare: 0.2,
  off: [0.5, 3],
};

export const TRAIT = {
  /** In qualifying: points added to each skill that makes a lap quick, for the one lap that counts. */
  hotlapper: { oneLap: 2 },
  bottlejob: { oneLap: -2 },
  /** Tyre wear is multiplied by this. */
  'tyre-whisperer': { wear: 0.9 },
  /** Points of braking with a car to pass this close ahead (m). `attack` and `aggression` are for fights, out of 100. */
  'overtake-artist': { braking: 3, reach: 25, attack: 15, aggression: 10 },
  /** Leaves more room, and makes fewer mistakes under pressure. */
  cautious: { attack: -10, aggression: -10, mistakes: 0.6 },
  /** Makes more mistakes, and also when close behind another car. */
  'crash-happy': { mistakes: 1.8 },
  /** In the lead: speed lost in corners, as a share, and points of composure lost. */
  nervous: { leading: 0.006, composure: 3 },
  /** On a wet road: speed gained in corners, as a share, where there is no grip at all. */
  rainmaster: { wet: 0.04 },
};

/**
 * What happens when open-wheel cars hit each other or a barrier: every number to tune is here. Raise
 * `version` in rules/openwheel/index.ts after a change. Stock cars have their own in config/stock.ts.
 */

/** All of it to be tuned. Speeds are how fast the cars came together, in m/s. */
export const CONTACT = {
  /** Slower than this is rubbing: nothing happens, and nobody is told. */
  minSpeed: 2,
  /** From these speeds a part that is hit is damaged, and broken. Luck moves them by up to `luck` either way. */
  frontWing: [5.5, 10],
  rearWing: [6, 12],
  suspension: [7.5, 15],
  luck: 0.35,
  /** Chance that a tyre that is hit goes down, per m/s above minSpeed, and the most it can be. */
  puncture: 0.02,
  punctureMost: 0.3,
  /** Share of punctures that are slow at first. */
  slowPuncture: 0.5,
  /** Speed both cars lose, at 10 m/s and above. */
  speedLoss: 0.1,
  /** Chance of a spin for a car hit on a rear corner at 10 m/s. Elsewhere it is `spinElsewhere` of that. */
  spin: 0.6,
  spinElsewhere: 0.2,
  /** A barrier gives way, so it does the damage of a car hit at this share of the speed. */
  barrier: 0.5,
  /** Into a barrier faster than this, a car spins (m/s). */
  barrierSpin: 6,
};

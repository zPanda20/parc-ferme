/**
 * How cars overtake: every number to tune is here. Change one, run `npm run drama` before and after,
 * and raise `version` in rules/openwheel/index.ts, because the same race now comes out differently.
 */

/** The tow behind another car on a straight. */
export const SLIPSTREAM = {
  /** Extra top speed right behind another car at full speed. 0.17 is 17%. Most tows give half of it or less. 0 switches it off. */
  strength: 0.17,
  /** How much stronger it is the faster the car ahead goes. 1: half the speed, half the tow. 2: a quarter. 3: an eighth. Whole numbers only. */
  speedPower: 2,
  /** How far behind the car ahead the tow reaches (seconds). There it is nothing. */
  reach: 2,
  /** It fades slowly up to this far behind (seconds), where `atKnee` of it is left, and steeply from there on. */
  knee: 1,
  atKnee: 0.5,
  /** How far to the side it reaches (metres). It fades evenly over this distance. */
  width: 3,
  /** How long a car keeps its tow after pulling out to pass (seconds). */
  fade: 2.5,
};

/** Braking far too late to get up the inside at the next corner. */
export const DIVE_BOMB = {
  /** Chance that a driver who could try it at a corner does. 0 switches it off. */
  chance: 0.13,
  /** The chance is multiplied by this for the driving mode. */
  modes: { push: 2, balanced: 1, save: 0 },
  /** Only from this close behind (metres, from the middle of one car to the middle of the other). */
  reach: 20,
  /**
   * A player's order holds for this long (seconds). The driver then tries things they wouldn't on
   * their own: from further behind than `reach`, at faster corners than `slowsTo` allows, and into a queue.
   */
  orderLasts: 45,
  orderReach: 28,
  orderSlowsTo: 0.85,
  /** Only where cars slow down to less than this share of their speed. */
  slowsTo: 0.7,
  /**
   * How much later the driver brakes (metres). The brakes are no better than anyone's, so a car that
   * brakes much later than this also gets to the corner much too fast. It never speeds up to pass.
   */
  brakeLater: 25,
  /** A dive that works is back to normal at the corner: it makes up for the late braking over this distance (metres). */
  brakeHarder: 60,
  /** Chance of making the corner, right behind the other car and from as far back as `reach`. */
  successClose: 0.8,
  successFar: 0.5,
  /** When it works: the other driver gives way, and slows by this share for so many seconds. */
  giveWay: 0.3,
  giveWayTime: 2,
  /** When it fails: the chance of losing the car altogether. Otherwise it runs wide. */
  spinShare: 0.15,
  /** Running wide takes it across the road and this far past the edge (metres), at least and at most. */
  wideOff: [1, 4],
  /** The share of its speed that costs, until it is back on its line. */
  wideLoss: 0.2,
};

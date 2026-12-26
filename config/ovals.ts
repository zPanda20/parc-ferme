/**
 * What tyres and fuel do on the ovals: every number to tune is here. Change one, run `npm run ovals`
 * before and after, and raise `version` in rules/openwheel/index.ts, because the same race now comes
 * out differently. Nothing here touches the other circuits.
 *
 * The idea: on fresh tyres a big oval is flat out, so the slipstream keeps the field in a pack. As
 * the tyres wear, drivers have to lift in the turns, some sooner than others, and the pack comes apart.
 */
import type { Mode } from '../shared/race';

export const OVAL_GRIP = {
  /**
   * How hard a car can turn on new mediums (m/s², sideways, on top of what the banking gives). A short
   * flat oval asks for more than this at full speed, so there drivers slow down on any tyres.
   */
  most: 33,
  /**
   * Teams run no more wing than they need. Where the turns ask for less than `most`, a car on new
   * mediums and an empty tank can take the hardest one this much faster than its top speed (share).
   */
  spare: 0.032,
  /** Speed in the turns lost with a full tank, as a share. */
  fullTank: 0.012,
  /**
   * Speed in the turns lost to wear counts this many times as much as on other circuits. All of it is
   * hidden by `spare` at first.
   */
  wear: 2.2,
  /**
   * And lost right behind another car, in its dirty air: on new tyres, and on worn-out ones. It fades away
   * with the slipstream. Cars on worn tyres can't stay as close, which is what pulls the pack apart.
   */
  dirtyAir: { fresh: 0.005, worn: 0.07 },
  /** How hard drivers slow down for a turn (m/s²): a lift, or a dab of the brakes. */
  lift: 7,
};

/**
 * Ovals where everyone races low in the turns: how far up from the inside line the middle of a car in the
 * upper of the two lanes is (m). A car alone can be anywhere below that, and one that goes round another a bit
 * higher. On the straights they use the whole road, and a third car side by side still gets room further up.
 */
export const TWO_LANES: Record<string, number> = { 'bristol-oval': 4.9 };

/** Fuel is counted in laps in balanced mode, alone on the road, whatever the length of the oval. */
export const FUEL = {
  /** A full tank. A race of 11 laps, the longest without a required stop, can be done on one. */
  tank: 12,
  /** What is put in on top of what the rest of the race needs. */
  spare: 0.5,
  /** Fuel used, next to balanced. */
  modes: { push: 1.2, balanced: 1, save: 0.82 } satisfies Record<Mode, number>,
  /** The share saved right behind another car at full speed. It fades with the slipstream. */
  tow: 0.2,
  /** Laps of fuel that go in per second at a stop. The tyres are changed meanwhile. */
  perSecond: 1.6,
  /** The crew has a car come in with at least about this left (laps). */
  reserve: 0.15,
  /** Out of fuel, a car rolls on at this share of top speed. */
  dry: 0.35,
};

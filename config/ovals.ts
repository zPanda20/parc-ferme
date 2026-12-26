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

/** The lines on an oval where cars don't race all over the road, but in two lanes down low and on one line by the wall. */
export interface OvalLines {
  /**
   * How far up from the inside line the middle of a car in the upper of the two low lanes is, in the turns (m). A car
   * alone can be anywhere below that, and one that goes round another a bit higher. On the straights they use the whole
   * road, and a third car side by side still gets room further up.
   */
  low: number;
  /** From the outside edge of the road to the middle of a car on the high line (m). It stays there all the way round. */
  wall: number;
}
export const OVAL_LINES: Record<string, OvalLines> = { 'bristol-oval': { low: 4.9, wall: 1.7 } };

/** The high line is the longer way round, but the banking is steeper there and the air is clean. */
export const HIGH_LINE = {
  /** A driver held up in the low lanes for this long (s), by a car within this distance (m), thinks about it. */
  patience: 1.2,
  reach: 16,
  /** The chance a second that an average driver then goes up. Late brakers do it more, by up to half. */
  chance: 0.35,
  /** They give it at least this long (s), and come down after so long if it doesn't work, when there is room. */
  least: 6,
  most: 30,
  /** Room they want below before they come down: from the middle of their car to the middle of one ahead or behind (m). */
  clear: 9,
  /** Cars down low leave the wall free, also on the straights, for one up there within this distance (m). */
  leave: 25,
  /** And they stay this far away from it, from the middle of one car to the middle of the other (m). */
  room: 3.6,
};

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

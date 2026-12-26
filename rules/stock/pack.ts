/**
 * How stock cars run in a pack: bumper to bumper, leaning on the car beside them, and with a tail that
 * steps out now and then. The numbers are in config/stock.ts.
 */
import type { Car, DriveTarget, Race } from 'race-manager-3d-engine';
import { LEANING, SLIDES } from '../../config/stock';
import type { OpenWheelCar, OpenWheelRace } from '../openwheel';
import { spinRisk } from '../openwheel/drivers';
import { tuningOf } from '../openwheel/tuning';
import { gripOf } from '../openwheel/weather';

/** One car's part of this in `car.ext`. */
export interface Packing {
  /** The car it is leaning on, or -1, how hard, and until when (race time). */
  leanOn: number;
  by: number;
  leanUntil: number;
  /** In a turn, and when in it the tail steps out (race time). Infinity: it doesn't. */
  turning: boolean;
  slideAt: number;
}

export type StockCar = OpenWheelCar & { packing: Packing };
type R = Race<StockCar, OpenWheelRace>;
type C = Car<StockCar>;

export const newPacking = (): Packing => ({ leanOn: -1, by: 0, leanUntil: 0, turning: false, slideAt: Infinity });

/** A turn of an oval is sharper than this (1/m), and a straight less than half as sharp. */
const TURN = 1 / 700;
/** Seconds a slide lasts: the engine's own snap. */
const SNAP = 1.5;
/** Closer to the edge of the road than this (m), nobody leans outwards on them: there is the wall. */
const WALL = 2;

const between = ([least, most]: readonly number[], share: number) => least! + share * (most! - least!);

/** In charge of itself, and racing. */
const fit = (car: C) => car.path === 'main' && car.state === 'drive' && !car.finished && car.ext.limp === 1 && car.off <= 0 && car.phaseT <= 0 && car.mistakeTimer <= 0;

/** How far `other` is ahead of the car and to its right (m), as the road runs here. */
function from(car: C, other: C): { along: number; across: number } {
  const [x, z] = [other.x - car.x, other.z - car.z];
  return { along: x * car.tx + z * car.tz, across: z * car.tx - x * car.tz };
}

/** In `drive`: right behind another car, the engine would let it come closer than the cars are long. */
export function follow(race: R, car: C, target: DriveTarget): void {
  if (car.path !== 'main' || car.finished) return;
  const { length, width } = race.rules.vehicle;
  const { tail } = tuningOf(race).spacing;
  for (const other of race.cars) {
    if (other === car || other.path !== 'main' || other.state !== 'drive' || !race.racing(other)) continue;
    const { along, across } = from(car, other);
    if (along <= length / 2 || along > 3 * length || Math.abs(across) >= width) continue;
    target.v = Math.min(target.v, Math.max(0, other.v + 0.9 * (along - length - tail)));
  }
}

/** In `drive`: door to door, some drivers use the other car. */
export function lean(race: R, car: C, target: DriveTarget): void {
  const own = car.ext.packing;
  const { battle } = car.ext;
  if (!fit(car) || battle.left + battle.right === 0 || race.t < race.startTime + LEANING.settle) {
    own.leanOn = -1;
    return;
  }
  const { length, width } = race.rules.vehicle;
  const reach = length * (1 - LEANING.overlap);
  const beside = (other: C) => {
    const { along, across } = from(car, other);
    return fit(other) && Math.abs(along) < reach && Math.abs(across) >= width - 0.3 && Math.abs(across) < width + 1.2 ? across : 0;
  };
  if (own.leanOn < 0) {
    const chance = (LEANING.chance * Math.max(0, car.aggr - 20)) / 40 / 60;
    if (race.rng() >= chance || car.ext.driver.traits.includes('cautious')) return;
    const half = race.pathOf(car).halfAt(car.s);
    const other = race.cars.find((o) => {
      if (o === car || o.ext.packing.leanOn >= 0) return false;
      const across = beside(o);
      // Not into the wall, nor into a third car.
      return across !== 0 && half - Math.abs(o.d) > WALL && (across > 0 ? o.ext.battle.right : o.ext.battle.left) === 0;
    });
    if (!other) return;
    Object.assign(own, { leanOn: other.idx, by: between(LEANING.by, race.rng()), leanUntil: race.t + between(LEANING.lasts, race.rng()) });
    race.event('lean', [car.idx, other.idx], car.lap);
  }
  const other = race.cars[own.leanOn]!;
  const across = beside(other);
  if (race.t > own.leanUntil || across === 0) {
    own.leanOn = -1;
    // Let go of again, a car that took the push badly comes round.
    if (across !== 0 && race.rng() < LEANING.spin * spinRisk(other)) {
      race.startSpin(other, Math.sign(across) * (3 + race.rng() * 2));
      race.event('spin', [other.idx, car.idx], other.lap);
    }
    return;
  }
  target.lean = { car: other.idx, by: own.by };
  target.v *= 1 - LEANING.costs.own;
}

/** Before every tick: a car that is leant on scrubs off speed. */
export function rub(race: R, dt: number): void {
  for (const car of race.cars) {
    const { leanOn } = car.ext.packing;
    if (leanOn < 0 || !race.racing(car)) continue;
    const other = race.cars[leanOn]!;
    if (other.state === 'drive') other.v *= 1 - LEANING.costs.other * dt;
  }
}

/** In `drive`: in every turn the tail may step out. */
export function slide(race: R, car: C, target: DriveTarget): void {
  const own = car.ext.packing;
  const bend = race.line(car).k[car.i]!;
  if (!fit(car) || Math.abs(bend) < TURN / 2) {
    own.turning = false;
    own.slideAt = Infinity;
    return;
  }
  const { tyre, overtaking, driver, battle } = car.ext;
  if (!own.turning && Math.abs(bend) > TURN) {
    own.turning = true;
    const [luck, when] = [race.rng(), race.rng()];
    const { fresh, worn } = SLIDES.chance;
    const dirty = 1 + (SLIDES.dirtyAir - 1) * Math.min(1, overtaking.tow / tuningOf(race).slipstream.strength);
    // Drivers with better car control have fewer.
    const chance = ((fresh + (worn - fresh) * Math.min(1, tyre.wear)) * dirty * (1 + (15 - driver.skills.control) / 15)) / gripOf(car);
    own.slideAt = luck < chance ? race.t + 0.5 + when * 3 : Infinity;
  }
  // The driver's hands are full for a moment.
  if (car.snapT > 0) target.v *= 1 - SLIDES.lift;
  if (race.t < own.slideAt) return;
  own.slideAt = Infinity;
  // Nobody hangs the tail out with a car beside them.
  if (car.snapT > 0 || battle.left + battle.right > 0) return;
  const way = Math.sign(bend);
  const [how, caught] = [race.rng(), race.rng()];
  if (caught < SLIDES.spin * spinRisk(car)) {
    // The nose goes into the turn: left is positive.
    race.startSpin(car, -way * (3 + how * 2));
    race.event('spin', [car.idx], car.lap, 'oversteer');
    return;
  }
  car.snapT = SNAP;
  car.snapAngle = -way * between(SLIDES.angle, how);
  race.event('slide', [car.idx], car.lap);
}

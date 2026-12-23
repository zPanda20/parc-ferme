/**
 * How damage makes a car handle. Without its front wing the front slides: it understeers and runs
 * wide. Without its rear wing the back slides: it oversteers, and sometimes comes round.
 */
import type { Car, DriveTarget, Race } from 'race-manager-3d-engine';
import type { CarDamage } from '../../shared/damage';
import type { DamageState } from './damage';
import { spinRisk, type DriverState } from './drivers';

/** To be tuned. Pairs are for a bent wing and a broken one. */
export const HANDLING = {
  /** How far towards the outside a car drifts in a bend (m), for each half of the front wing. */
  drift: [0.5, 0.9],
  /** The chance, at each corner, of running wide of the road, for each half of the front wing. */
  wide: [0.012, 0.03],
  /** Then it goes this far past the edge (m), at least and at most, and loses this share of its speed. */
  wideOff: [0.5, 3],
  wideLoss: 0.12,
  /** The chance, at each corner, that the tail steps out, and how often the driver doesn't catch it. */
  snap: [0.2, 0.45],
  spin: 0.025,
  /** How far it steps out (rad), at least and at most. */
  angle: [0.3, 0.55],
  /** Share of these chances left for a car that limps: it takes care. */
  limping: 0.3,
};

/** Seconds a slide lasts: the engine's own snap. */
const SNAP = 1.5;
/** A bend sharper than this (1/m) is a corner. */
const BEND = 1 / 200;

const either = (level: number, pair: readonly number[]) => (level ? pair[level - 1]! : 0);
/** Half a wing on each side: both count. */
const front = ({ frontWingLeft, frontWingRight }: CarDamage, pair: readonly number[]) => either(frontWingLeft, pair) + either(frontWingRight, pair);

/** In `drive`, for every car on the lap. */
export function handle(race: Race, car: Car<DamageState & { driver: DriverState }>, target: DriveTarget): void {
  const { damage, limp } = car.ext;
  const wings = damage.frontWingLeft + damage.frontWingRight + damage.rearWing;
  if (wings === 0 || car.path !== 'main' || car.finished || car.mistakeTimer > 0) return;
  const H = HANDLING;
  const line = race.line(car);
  const bend = line.k[car.i]!;
  // A limping car keeps to its side.
  if (limp === 1 && Math.abs(bend) > BEND) {
    const edge = race.pathOf(car).width / 2 - 1.1;
    target.d = Math.max(-edge, Math.min(edge, target.d - Math.sign(bend) * front(damage, H.drift)));
  }

  const corner = line.corners.find(({ entry }) => car.s >= entry && car.s < entry + 15);
  if (!corner) return;
  const here = `${car.lap}/${corner.entry}`;
  if (car.ext.corner === here) return;
  car.ext.corner = here;
  const { rng } = race;
  const [wide, tail, how, caught] = [rng(), rng(), rng(), rng()];
  const care = limp < 1 ? H.limping : 1;
  if (wide < front(damage, H.wide) * care) {
    race.runWide(car, -corner.dir, H.wideOff[0]! + how * (H.wideOff[1]! - H.wideOff[0]!), H.wideLoss);
    race.event('mistake', [car.idx], car.lap, 'understeer');
  } else if (tail < either(damage.rearWing, H.snap) * care) {
    if (caught < H.spin * spinRisk(car)) {
      // The nose goes into the corner: left is positive.
      race.startSpin(car, -corner.dir * (3 + how * 2));
      race.event('spin', [car.idx], car.lap, 'oversteer');
    } else {
      car.snapT = SNAP;
      car.snapAngle = -corner.dir * (H.angle[0]! + how * (H.angle[1]! - H.angle[0]!));
    }
  }
}

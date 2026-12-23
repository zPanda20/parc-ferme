/**
 * Badly damaged cars: they limp round to the pits at the side of the road, and the others go past
 * on the other side of it. How the crew calls them in is in pits.ts.
 */
import type { Car, DriveTarget, Race } from 'race-manager-3d-engine';
import type { DamageState } from './damage';
import type { PitLane } from './pits';

type R = Race<DamageState, { pits: PitLane | null }>;
type C = Car<DamageState>;

/** To be tuned. */
export const LIMPING = {
  /** The share of the speed it has left that a car limps at, by what is broken. The worst one counts. */
  frontWing: 0.9,
  rearWing: 0.84,
  tyre: 0.75,
  suspension: 0.5,
  /** Room to its own edge of the road, and between its middle and that of a car going past (m). */
  edge: 1.3,
  pass: 3.3,
  /** Others start to move over this far behind it (m), and stay there until this far past it. */
  moveOver: 130,
  past: 9,
  /** Nobody attacks anyone this close before a limping car (m). */
  noPassing: 90,
};

/** Too bad to race with: broken, not just bent. */
export function limpPace({ ext: { damage }, puncture }: C): number {
  const L = LIMPING;
  let pace = 1;
  if (damage.frontWingLeft === 2 || damage.frontWingRight === 2) pace = L.frontWing;
  if (damage.rearWing === 2) pace = Math.min(pace, L.rearWing);
  if (puncture || damage.tyreFL === 2 || damage.tyreFR === 2 || damage.tyreRL === 2 || damage.tyreRR === 2) pace = Math.min(pace, L.tyre);
  if (beyondRepair(damage)) pace = L.suspension;
  return pace;
}

/** Broken suspension can't be repaired during a race. */
export const beyondRepair = (damage: DamageState['damage']): boolean =>
  damage.suspensionFL === 2 || damage.suspensionFR === 2 || damage.suspensionRL === 2 || damage.suspensionRR === 2;

/** Every tick, before anybody decides anything. */
export function findLimping(race: R): void {
  for (const car of race.cars) car.ext.limp = race.racing(car) && !car.finished ? limpPace(car) : 1;
}

/** Limping on the lap itself, where it can be in the way. */
const inTheWay = (car: C) => car.ext.limp < 1 && car.path === 'main';

/** The side of the road they keep to: where the pit lane leaves it. */
const sideOf = (race: R) => race.state.pits?.entrySide ?? 1;

/** How far ahead on the lap (m, negative behind). */
function ahead(race: R, car: C, other: C): number {
  const lap = race.lapLength;
  const along = other.s - car.s;
  return along > lap / 2 ? along - lap : along < -lap / 2 ? along + lap : along;
}

/** In `drive`: a limping car is slow and keeps to the side, and the others leave it that side. */
export function driveRoundLimping(race: R, car: C, target: DriveTarget): void {
  if (car.path !== 'main' || car.finished) return;
  const L = LIMPING;
  const side = sideOf(race);
  const half = race.pathOf(car).width / 2;
  const { limp } = car.ext;
  if (limp < 1) {
    target.v *= limp;
    target.d = side * (half - L.edge);
    target.follow = false;
    // It neither attacks nor defends.
    car.passSide = 0;
    car.passTarget = -1;
    car.defendTimer = 0;
    car.defendCooldown = 1;
  }
  for (const other of race.cars) {
    // One that limps faster goes past as well.
    if (other === car || !inTheWay(other) || other.state !== 'drive' || other.ext.limp >= limp) continue;
    const along = ahead(race, car, other);
    if (along < -L.past || along > L.moveOver) continue;
    const free = side * (other.d - side * L.pass);
    // It hasn't got to its side yet and there is no way past there: wait.
    if (free < 1.1 - half || side * target.d <= free) continue;
    target.d = side * free;
    target.follow = false;
  }
}

/** Is there a limping car just ahead? Then this is no place to attack somebody. */
export function limpingAhead(race: R, car: C): boolean {
  return race.cars.some((other) => {
    if (other === car || !inTheWay(other)) return false;
    const along = ahead(race, car, other);
    return along > -LIMPING.past && along < LIMPING.noPassing;
  });
}

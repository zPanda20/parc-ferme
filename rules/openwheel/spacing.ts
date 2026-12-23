/** Looking where you are going: a driver lifts when they are about to run into the car ahead. */
import type { Car, Race } from 'race-manager-3d-engine';
import { gripOf } from './weather';

/** To be tuned. */
export const SPACING = {
  /** How far ahead a driver judges it (s). Shorter means more contact. */
  lookAhead: 0.5,
  /** Room they try to keep, nose to tail and side to side (m). */
  tail: 0.8,
  side: 0.25,
  /** How hard they count on braking on a dry road (m/s²), before downforce: the faster a car goes, the harder it can brake. */
  brake: 12,
  /** How much slower than a car alongside they go when the two are closing in (m/s). */
  yield: 2.5,
};

/**
 * The speed that keeps a car out of the ones ahead, given that it wants to go at `v`. The engine
 * keeps cars apart that are in one lane or side by side. This is for the moments in between: when
 * one moves across into the path of the other, the car behind gives way. Not to the car `except`.
 */
export function leaveRoom(race: Race, car: Car, v: number, except = -1): number {
  if (car.phaseT > 0 || car.finished) return v;
  const { length, width, downforce } = race.rules.vehicle;
  const S = SPACING;
  const path = race.pathOf(car);
  const brake = S.brake * gripOf(car) * (1 + downforce * car.v * car.v);
  for (const other of race.cars) {
    if (other === car || other.idx === except || !race.racing(other) || other.phaseT > 0) continue;
    const dx = other.x - car.x;
    const dz = other.z - car.z;
    if (dx * dx + dz * dz > 3600 || race.apart(car, other)) continue;
    // Along the road where both are on the same one: in a bend, the car ahead is not straight ahead.
    const sameRoad = other.path === car.path && other.state === 'drive';
    let along = dx * car.tx + dz * car.tz;
    if (sameRoad) {
      along = other.s - car.s;
      if (path.closed && Math.abs(along) > path.length / 2) along -= Math.sign(along) * path.length;
    }
    if (along <= 0.5) continue;
    const across = sameRoad ? other.d - car.d : dz * car.tx - dx * car.tz;
    const theirs = sameRoad ? other.v : other.vx * car.tx + other.vz * car.tz;
    const gap = along - length - S.tail;
    // Will the two be in one lane by the time this car gets there, or within the look-ahead?
    const catching = car.v - theirs;
    const wait = gap <= 0 ? S.lookAhead : catching > 0.1 ? Math.min(S.lookAhead, gap / catching) : S.lookAhead;
    const theirSide = sameRoad ? other.dDot : other.vz * car.tx - other.vx * car.tz;
    const closing = (theirSide - car.dDot) * wait;
    const then = across + closing;
    const lane = width + S.side;
    const meet = Math.abs(across) < lane || Math.abs(then) < lane || across * then < 0;
    if (!meet) continue;
    if (gap > 0) v = Math.min(v, Math.sqrt(Math.max(0, theirs) * Math.max(0, theirs) + 2 * brake * gap));
    else if (Math.abs(across) >= width - 0.1) v = Math.min(v, Math.max(0, theirs - S.yield));
  }
  return v;
}

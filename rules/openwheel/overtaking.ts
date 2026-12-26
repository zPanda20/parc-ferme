/** The slipstream and the dive bomb. The numbers to tune are in config/overtaking.ts. */
import { TICK, type Car, type DriveTarget, type Race } from 'race-manager-3d-engine';
import { DIVE_BOMB } from '../../config/overtaking';
import { DIVE_ORDERS, DIVE_STATES, type DiveState, type Mode } from '../../shared/race';
import type { Battling } from './battles';
import type { CarState } from './carSetup';
import type { DamageState } from './damage';
import { diveSkill, diveSpinRisk, type DriverState } from './drivers';
import { limpingAhead } from './limping';
import type { PitLane } from './pits';
import { tuningOf, type Tuning } from './tuning';

/** One car's part of this in `car.ext`. */
export interface Overtaking {
  /** Its own pace, without a tow. */
  pace: Record<string, number>;
  /** Extra speed from the tow it is in, as a share. */
  tow: number;
  dive: Dive | null;
  /** A player wants a dive at the next chance, until then (race time). 0: no order. */
  orderedUntil: number;
  /** The last corner it thought about diving into: lap and apex. */
  thoughtAt: string;
  /** Giving way to a car that dived past, until then (race time). */
  giveWayUntil: number;
}

interface Dive {
  target: number;
  /** Samples of the lap's line where cars brake for the corner, and its slowest point. */
  brake: number;
  apex: number;
  works: boolean;
  until: number;
  /** The slowest it has been since the braking started, here or for the car ahead: it doesn't speed up again. */
  top: number;
}

interface OvertakingExt extends DamageState {
  driver: DriverState;
  car: CarState;
  mode: Mode;
  overtaking: Overtaking;
  battle: Battling;
}
type OvertakingRace = Race<OvertakingExt, { pits: PitLane | null }>;
type OvertakingCar = Car<OvertakingExt>;

/** A bend gentler than this (1/m) is a straight. */
const STRAIGHT = 1 / 250;
/** Where the lap allows this share of top speed, here and a little further on (m), nobody has to slow down. */
const FLAT_OUT = 0.985;
const CARRY_AHEAD = 60;
/** A car that is only just too fast still slows down by this much (m/s²). */
const LEAST_DRAG = 0.1;
/** Look this far ahead (m) for the end of the straight, and for a corner to dive into. */
const NEAR_BRAKING = 25;
const LOOK_AHEAD = 320;
/** Seconds a driver needs to pull out before braking. */
const PULL_OUT = 1.4;
/** No dive if there is another car this close ahead of the one to pass (m): there would be nowhere to go. */
const ROOM = 14;
/** No dives in the scrum after the start (s). */
const SETTLE = 12;

export const newOvertaking = (pace: Record<string, number>): Overtaking => ({
  pace: { ...pace },
  tow: 0,
  dive: null,
  orderedUntil: 0,
  thoughtAt: '',
  giveWayUntil: 0,
});

/** On the lap and driving: not in the pit lane, spinning or home. */
const onLap = (car: OvertakingCar) => car.path === 'main' && car.state === 'drive' && !car.finished;

/** How far `other` is ahead of the car and to its right (m), as the road runs here. */
function from(car: OvertakingCar, other: OvertakingCar): { along: number; across: number } {
  const x = other.x - car.x;
  const z = other.z - car.z;
  return { along: x * car.tx + z * car.tz, across: z * car.tx - x * car.tz };
}

/** The share of the tow that is left this far behind the car ahead (s). */
function towLeft(seconds: number, { reach, knee, atKnee }: Tuning['slipstream']): number {
  if (seconds <= knee) return 1 - (1 - atKnee) * (Math.max(0, seconds) / knee);
  const left = Math.max(0, (reach - seconds) / (reach - knee));
  return atKnee * left * left;
}

/** Before every tick: how much of a tow each car is in. */
export function slipstream(race: OvertakingRace, dt: number): void {
  const { length, maxSpeed } = race.rules.vehicle;
  const air = tuningOf(race).slipstream;
  for (const car of race.cars) {
    const own = car.ext.overtaking;
    let tow = 0;
    if (onLap(car) && Math.abs(race.line(car).k[car.i]!) < STRAIGHT) {
      const lap = race.pathOf(car).length;
      for (const other of race.cars) {
        if (other === car || !onLap(other)) continue;
        // Along the road, because 2 seconds is a long way: hardly any straight is straight for that long.
        const along = (other.s - car.s + lap) % lap;
        if (along <= length / 2 || along > lap / 2) continue;
        const inLine = 1 - Math.abs(other.d - car.d) / air.width;
        if (inLine <= 0) continue;
        let share = inLine * towLeft((along - length) / Math.max(1, car.v), air);
        // Not Math.pow, which may differ between browsers.
        for (let p = 0; p < air.speedPower; p++) share *= Math.min(1, other.v / maxSpeed);
        tow = Math.max(tow, share * air.strength * other.ext.car.tow);
      }
    }
    own.tow = Math.max(tow, own.tow - (air.strength * dt) / air.fade);
    for (const surface of Object.keys(own.pace)) car.pace[surface] = own.pace[surface]! * (1 + own.tow);
  }
}

/** In `drive`: what a car aims for because of a tow or a dive. */
export function drive(race: OvertakingRace, car: OvertakingCar, target: DriveTarget): void {
  const own = car.ext.overtaking;
  if (!onLap(car)) {
    own.dive = null;
    return;
  }
  const { vCap, k, path } = race.line(car);
  // The tow is for the straight: it doesn't get a car round a corner any faster.
  const slowing = vCap[path.indexAt(car.s + NEAR_BRAKING)]! < vCap[car.i]! * 0.98;
  if (own.tow > 0 && (slowing || Math.abs(k[car.i]!) >= STRAIGHT)) target.v /= 1 + own.tow;

  if (race.t < own.giveWayUntil) target.v *= 1 - DIVE_BOMB.giveWay;
  if (own.dive) keepDiving(race, car, own.dive, target);
  else considerDive(race, car);
}

/**
 * In `drive`, after everything a car wants for itself: pulled out of a tow, it keeps its speed and only
 * drag slows it. Without this it would brake down to its own top speed at once, and never get past.
 */
export function carrySpeed(race: OvertakingRace, car: OvertakingCar, target: DriveTarget): void {
  if (!onLap(car) || car.ext.limp < 1 || car.mistakeTimer > 0 || race.t < car.ext.overtaking.giveWayUntil) return;
  const { accel, maxSpeed } = race.rules.vehicle;
  const own = maxSpeed * car.ext.car.top;
  if (car.v <= target.v || car.v <= own * FLAT_OUT) return;
  const { vCap, path } = race.line(car);
  if (Math.min(vCap[car.i]!, vCap[path.indexAt(car.s + CARRY_AHEAD)]!) < maxSpeed * FLAT_OUT) return;
  const ratio = car.v / own;
  target.v = Math.max(target.v, car.v - Math.max(LEAST_DRAG, accel * (ratio * ratio - 1)) * TICK);
}

/** A player's order. The answer is true, or why not. */
export function orderDive(race: OvertakingRace, car: OvertakingCar, value: unknown): true | string {
  const own = car.ext.overtaking;
  const order = DIVE_ORDERS.find((d) => d === value);
  if (!order) return 'no such order';
  if (!race.racing(car)) return 'out of the race';
  if (order === 'cancel') {
    own.orderedUntil = 0;
    return true;
  }
  if (own.dive) return 'already diving';
  if (car.ext.limp < 1) return 'the car is too badly damaged';
  own.orderedUntil = race.t + DIVE_BOMB.orderLasts;
  // The driver may just have decided against this corner.
  own.thoughtAt = '';
  return true;
}

/** For the screen: an index into DIVE_STATES. */
export function diveChannel(race: OvertakingRace, car: OvertakingCar): number {
  const { dive, orderedUntil } = car.ext.overtaking;
  const state: DiveState = dive ? 'diving' : race.t < orderedUntil && race.racing(car) ? 'ordered' : 'no';
  return DIVE_STATES.indexOf(state);
}

const busy = ({ ext: { battle } }: OvertakingCar) => battle.left + battle.right > 0;

function considerDive(race: OvertakingRace, car: OvertakingCar): void {
  if (race.t < race.startTime + SETTLE || car.mistakeTimer > 0 || car.ext.limp < 1 || car.engine) return;
  let victim: OvertakingCar | null = null;
  const own = car.ext.overtaking;
  const ordered = race.t < own.orderedUntil;
  let gap = ordered ? DIVE_BOMB.orderReach : DIVE_BOMB.reach;
  for (const other of race.cars) {
    if (other === car || !onLap(other) || race.apart(car, other)) continue;
    const { along, across } = from(car, other);
    if (along > race.rules.vehicle.length / 2 && along < gap && Math.abs(across) < tuningOf(race).slipstream.width) {
      victim = other;
      gap = along;
    }
  }
  if (!victim) return;
  const corner = cornerAhead(race, car, ordered ? DIVE_BOMB.orderSlowsTo : DIVE_BOMB.slowsTo);
  // A car that limps is easily passed without, and it needs the room.
  if (!corner || limpingAhead(race, car)) return;
  // Cars that are racing side by side already fill the road. Told to go, a driver goes all the same.
  if (!ordered && (busy(car) || busy(victim))) return;
  for (const other of race.cars) {
    // Told to go, a driver goes, room or not.
    if (ordered || other === car || other === victim || !race.racing(other) || race.apart(car, other)) continue;
    const { along } = from(car, other);
    if (along > 0 && along < gap + ROOM) return;
  }
  const thought = `${car.lap}/${corner.apex}`;
  if (own.thoughtAt === thought) return;
  own.thoughtAt = thought;

  const { rng } = race;
  const wants = rng() < DIVE_BOMB.chance * DIVE_BOMB.modes[car.ext.mode] * (0.4 + car.aggr / 100);
  const far = gap / DIVE_BOMB.reach;
  const works = rng() < DIVE_BOMB.successClose + (DIVE_BOMB.successFar - DIVE_BOMB.successClose) * far + diveSkill(car);
  if (!wants && !ordered) return;
  own.orderedUntil = 0;
  own.dive = { target: victim.idx, brake: corner.brake, apex: corner.apex, works, until: race.t + 8, top: Infinity };
  car.passSide = corner.dir;
  car.passTarget = victim.idx;
  car.passTimer = 6;
  race.event('dive', [car.idx, victim.idx], car.lap);
}

/** The corner the car is about to brake for, if it is a slow enough one. */
function cornerAhead(race: OvertakingRace, car: OvertakingCar, slowsTo: number): { brake: number; apex: number; dir: number } | null {
  const { vCap, k, path } = race.line(car);
  const at = (distance: number) => path.indexAt(car.s + distance);
  const pullOut = car.v * PULL_OUT;
  let brake = 0;
  while (brake < pullOut && vCap[at(brake)]! > car.v) brake++;
  // Already braking, or not near enough yet.
  if (brake < pullOut * 0.7 || brake >= pullOut) return null;
  let apex = brake;
  while (apex < LOOK_AHEAD && vCap[at(apex + 1)]! < vCap[at(apex)]!) apex++;
  if (vCap[at(apex)]! > car.v * slowsTo) return null;
  return { brake: at(brake), apex: at(apex), dir: Math.sign(k[at(apex)]!) };
}

function keepDiving(race: OvertakingRace, car: OvertakingCar, dive: Dive, target: DriveTarget): void {
  const own = car.ext.overtaking;
  const { vCap, path } = race.line(car);
  const past = (index: number) => {
    const d = car.s - path.ss[index]!;
    return d < -path.length / 2 ? d + path.length : d > path.length / 2 ? d - path.length : d;
  };
  const victim = race.cars[dive.target]!;
  const committed = past(dive.brake) > 0;
  // The gap closed before the braking started, or it took too long: think better of it.
  if ((!committed && (car.passSide === 0 || limpingAhead(race, car))) || race.t > dive.until || !race.racing(victim)) {
    own.dive = null;
    return;
  }
  // Held up so much that it is slower than the corner allows: there is nothing left to brake late for.
  if (committed && past(dive.apex) < 0 && car.v < vCap[dive.apex]! * 0.95) {
    own.dive = null;
    return;
  }
  const toApex = -past(dive.apex);
  if (toApex > 0) {
    // Brake later, and never speed up again: not once it is time to brake, nor when the car ahead already does.
    const later = DIVE_BOMB.brakeLater * (dive.works ? Math.min(1, toApex / DIVE_BOMB.brakeHarder) : 1);
    target.v *= Math.max(1, vCap[path.indexAt(car.s - later)]! / vCap[car.i]!);
    if (committed || victim.v < car.v - 1) dive.top = Math.min(dive.top, car.v);
    target.v = Math.min(target.v, dive.top);
    return;
  }

  // At the apex: did it work?
  own.dive = null;
  const { along } = from(car, victim);
  if (dive.works) {
    // There is only a place to give up if it got alongside.
    if (along < 2 * race.rules.vehicle.length) victim.ext.overtaking.giveWayUntil = race.t + DIVE_BOMB.giveWayTime;
    return;
  }
  const { rng } = race;
  const out = -Math.sign(race.line(car).k[dive.apex]!);
  if (rng() < DIVE_BOMB.spinShare * diveSpinRisk(car)) {
    race.startSpin(car, -out * (3 + rng() * 2));
    race.event('spin', [car.idx], car.lap, 'dive bomb');
    return;
  }
  const [least, most] = DIVE_BOMB.wideOff;
  race.runWide(car, out, least! + rng() * (most! - least!), DIVE_BOMB.wideLoss);
  car.passTarget = -1;
  race.event('mistake', [car.idx], car.lap, 'dive bomb');
}

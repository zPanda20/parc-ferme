/** Cars hitting each other: how hard, where on each car, and what that breaks. */
import { dmath as D, type BarrierInfo, type Car, type ContactInfo, type Race } from 'race-manager-3d-engine';
import type { DamagePart } from '../../shared/damage';
import { breakPart, type DamageState } from './damage';
import { spinRisk, type DriverState } from './drivers';

type Damaged = Car<DamageState>;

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

/** Where the parts are, in metres from the car's middle: see assets/cars/build/openWheel.ts. */
const NOSE = 1.9;
const TAIL = -2.1;
const FRONT_AXLE = 0.6;
const REAR_AXLE = -0.8;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

interface Hit {
  /** Speed along the line of the blow, before the cars pushed each other away (m/s). */
  speed: number;
  /** From the first car into the second. */
  nx: number;
  nz: number;
  /** Where they touched. */
  x: number;
  z: number;
}

/**
 * How two cars met, from their shapes and the speeds they had before the blow: the engine's
 * `closing` is what the collision left of it.
 */
function meet(a: Car, b: Car, length: number, width: number): Hit {
  const [hl, hw] = [length / 2, width / 2];
  const axes = [a, b].map((c) => ({ c, fx: D.sin(c.yaw), fz: D.cos(c.yaw) }));
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  // The direction in which the two boxes overlap least is the direction of the blow.
  let least = Infinity;
  let [nx, nz] = [0, 1];
  const reach = (f: { fx: number; fz: number }, x: number, z: number) =>
    hl * Math.abs(f.fx * x + f.fz * z) + hw * Math.abs(-f.fz * x + f.fx * z);
  for (const { fx, fz } of axes) {
    for (const [x, z] of [[fx, fz], [-fz, fx]] as const) {
      const apart = dx * x + dz * z;
      const overlap = reach(axes[0]!, x, z) + reach(axes[1]!, x, z) - Math.abs(apart);
      if (overlap >= least) continue;
      least = overlap;
      [nx, nz] = apart < 0 ? [-x, -z] : [x, z];
    }
  }
  // They touch at the corners of one that are in, or almost in, the other.
  const near = Math.max(0, -least) + 0.25;
  let [x, z, corners] = [0, 0, 0];
  for (const [mine, other] of [[axes[0]!, axes[1]!], [axes[1]!, axes[0]!]] as const) {
    for (const [along, across] of [[hl, hw], [hl, -hw], [-hl, hw], [-hl, -hw]] as const) {
      const px = mine.c.x + along * mine.fx - across * mine.fz;
      const pz = mine.c.z + along * mine.fz + across * mine.fx;
      const [ox, oz] = [px - other.c.x, pz - other.c.z];
      if (Math.abs(ox * other.fx + oz * other.fz) > hl + near || Math.abs(-ox * other.fz + oz * other.fx) > hw + near) continue;
      x += px;
      z += pz;
      corners++;
    }
  }
  if (corners) [x, z] = [x / corners, z / corners];
  else [x, z] = [(a.x + b.x) / 2, (a.z + b.z) / 2];
  return { speed: (a.cvx - b.cvx) * nx + (a.cvz - b.cvz) * nz, nx, nz, x, z };
}

/** A place on a car: metres ahead of its middle and to its right. */
function placeOn(car: Car, x: number, z: number): { along: number; across: number } {
  const [fx, fz] = [D.sin(car.yaw), D.cos(car.yaw)];
  const [dx, dz] = [x - car.x, z - car.z];
  return { along: dx * fx + dz * fz, across: -dx * fz + dz * fx };
}

/** What a blow to this place does. Also for blows from anything else, such as a barrier. */
export function takeHit(race: Race, car: Damaged, along: number, across: number, speed: number, by?: Car): void {
  const { rng } = race;
  const C = CONTACT;
  const luck = 1 + (rng() * 2 - 1) * C.luck;
  const [tyreGoes, slowly] = [rng(), rng() < C.slowPuncture];
  const hit = (part: DamagePart, limits: readonly number[], share = 1) => {
    const force = speed * luck * share;
    if (force >= limits[0]!) breakPart(race, car, part, force >= limits[1]! ? 2 : 1, by);
  };
  const right = across > 0;
  if (along > NOSE) {
    // Square on the nose takes both halves, a corner only its own.
    hit('frontWingLeft', C.frontWing, right ? clamp(1.2 - across, 0, 1) : 1);
    hit('frontWingRight', C.frontWing, right ? 1 : clamp(1.2 + across, 0, 1));
  } else if (along < TAIL) hit('rearWing', C.rearWing);
  const corner = along > FRONT_AXLE ? (right ? 'FR' : 'FL') : along < REAR_AXLE ? (right ? 'RR' : 'RL') : null;
  if (corner) {
    // The wings take some of a blow from the front or behind, and most of it in the middle.
    const middle = Math.abs(across) <= 0.5;
    const behindWing = along > NOSE || along < TAIL;
    hit(`suspension${corner}`, C.suspension, middle ? 0.4 : behindWing ? 0.6 : 1);
    if (!middle && tyreGoes < Math.min(C.punctureMost, C.puncture * (speed - C.minSpeed))) breakPart(race, car, `tyre${corner}`, slowly ? 1 : 2, by);
  }
  // The rest of the car: smoke, and trouble later.
  car.damage += speed * 0.08;
}

export function onContact(race: Race<DamageState>, { hitter: a, victim: b }: ContactInfo<DamageState & { driver: DriverState }>): void {
  const { length, width } = race.rules.vehicle;
  const { speed, nx, nz, x, z } = meet(a, b, length, width);
  if (speed < CONTACT.minSpeed) return;
  // Who ran into whom: the one that was moving more towards the other, along the blow.
  const push = (car: Car) => (car.cvx * nx + car.cvz * nz) * (car === a ? 1 : -1);
  const [hitter, victim] = push(a) >= push(b) ? [a, b] : [b, a];
  const places = new Map([hitter, victim].map((car) => [car, placeOn(car, x, z)]));
  const { along, across } = places.get(victim)!;
  const kind = along < TAIL ? 'rear' : along > NOSE ? 'front' : 'side';
  race.event('contact', [hitter.idx, victim.idx], speed, kind);

  const hard = Math.min(1, speed / 10);
  for (const car of [hitter, victim]) {
    car.v *= 1 - CONTACT.speedLoss * hard;
    car.unsettleT = Math.max(car.unsettleT, 0.4 + hard);
    const place = places.get(car)!;
    takeHit(race, car, place.along, place.across, speed, car === hitter ? victim : hitter);
  }

  // A tap on a rear corner turns a car round.
  const turned = along < REAR_AXLE && Math.abs(across) > 0.4;
  const chance = CONTACT.spin * hard * (turned ? 1 : CONTACT.spinElsewhere) * 0.9 * spinRisk(victim);
  const [luck, side, rate] = [race.rng(), race.rng(), race.rng()];
  if (victim.state === 'drive' && luck < chance) {
    // The tail goes away from the blow.
    const dir = Math.abs(across) > 0.1 ? -Math.sign(across) : side < 0.5 ? -1 : 1;
    race.startSpin(victim, dir * (3.5 + rate * 2.5));
    race.event('spin', [victim.idx, hitter.idx], victim.lap);
  } else if (hitter.state === 'drive' && luck > 1 - chance * 0.12) {
    race.startSpin(hitter, (side < 0.5 ? -1 : 1) * (3 + rate * 2));
    race.event('spin', [hitter.idx, victim.idx], hitter.lap);
  }
}

/** Into the barrier: it breaks what it hits, as another car would, and a hard hit turns the car round. */
export function onBarrier(race: Race<DamageState>, car: Damaged, { speed, along, across }: BarrierInfo): void {
  const force = speed * CONTACT.barrier;
  if (force >= CONTACT.minSpeed) takeHit(race, car, along, across, force);
  // Without a pit lane, broken suspension has ended its race already.
  if (speed <= CONTACT.barrierSpin || car.state !== 'drive') return;
  race.startSpin(car, (across > 0 ? -1 : 1) * Math.min(4, speed * 0.3));
  race.event('spin', [car.idx], car.lap);
}

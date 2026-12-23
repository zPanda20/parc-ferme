/** What is broken on a car, what that costs it, and putting it right. */
import type { Car, Race } from 'race-manager-3d-engine';
import { DAMAGE_PARTS, type CarDamage, type DamageLevel, type DamagePart } from '../../shared/damage';

/** The part of `car.ext` that belongs to this file. */
export interface DamageState {
  damage: CarDamage;
  /** Seconds until a slow puncture is a flat tyre. */
  punctureT: number;
}

type Damaged = Car<DamageState>;

/**
 * Share of its speed a car loses to each part, damaged and broken. `corners` is lost where the car
 * is slow and depends on grip, `always` everywhere.
 */
const COST: Record<'frontWing' | 'rearWing' | 'suspension' | 'tyre', { corners: [number, number]; always: [number, number] }> = {
  // For each half of the wing.
  frontWing: { corners: [0.015, 0.04], always: [0.001, 0.003] },
  // Without it there is less drag, but nothing holds the back down.
  rearWing: { corners: [0.025, 0.09], always: [0.002, 0] },
  // Collapsed suspension ends the car's race.
  suspension: { corners: [0.03, 0], always: [0.012, 0] },
  // On top of what the engine takes off for a puncture (16%).
  tyre: { corners: [0.015, 0.08], always: [0.01, 0.06] },
};

/** How long a repair takes in the pits, in seconds, by level. A new nose does both halves of the front wing at once. */
const REPAIR: Record<keyof typeof COST, [number, number]> = {
  frontWing: [7, 7],
  rearWing: [10, 14],
  suspension: [12, 12],
  tyre: [0, 0],
};

const kindOf = (part: DamagePart): keyof typeof COST =>
  part.startsWith('frontWing') ? 'frontWing' : part.startsWith('suspension') ? 'suspension' : part.startsWith('tyre') ? 'tyre' : 'rearWing';
const PARTS = DAMAGE_PARTS.map((part) => ({ part, kind: kindOf(part) }));
export const TYRES = DAMAGE_PARTS.filter((part) => kindOf(part) === 'tyre');

const costs = ({ damage }: DamageState) => {
  let corners = 1;
  let always = 1;
  for (const { part, kind } of PARTS) {
    const level = damage[part];
    if (level === 0) continue;
    corners *= 1 - COST[kind].corners[level - 1]!;
    always *= 1 - COST[kind].always[level - 1]!;
  }
  return { corners, always };
};

/** What damage leaves of a car's speed at a place where it would do `v` (m/s) undamaged. */
export function damagedSpeed(car: Damaged, v: number, topSpeed: number): number {
  const { corners, always } = costs(car.ext);
  // All of the corner cost at half of the top speed and below, none of it flat out.
  const flatOut = Math.max(0, Math.min(1, (v / topSpeed - 0.5) * 2));
  return v * always * (1 - (1 - corners) * (1 - flatOut));
}

/** Roughly what is left of the car's pace over a lap: 1 is undamaged. For deciding on a stop. */
export function damagePace(car: Damaged): number {
  const { corners, always } = costs(car.ext);
  return always * (1 - (1 - corners) * 0.5) * (car.puncture ? 0.84 : 1);
}

/** How long a stop has to last to put everything right (s), on top of changing the tyres. */
export function repairSeconds(car: Damaged): number {
  const longest = { frontWing: 0, rearWing: 0, suspension: 0, tyre: 0 };
  for (const { part, kind } of PARTS) {
    const level = car.ext.damage[part];
    if (level) longest[kind] = Math.max(longest[kind], REPAIR[kind][level - 1]!);
  }
  // Different crews work on the front, the back and the corners at the same time.
  return Math.max(longest.frontWing, longest.rearWing, longest.suspension);
}

/** Put parts right: all of them unless told which. */
export function repair(_race: Race, car: Damaged, parts: readonly DamagePart[] = DAMAGE_PARTS): void {
  for (const part of parts) car.ext.damage[part] = 0;
  if (parts === DAMAGE_PARTS) car.damage = 0;
  if (TYRES.every((tyre) => car.ext.damage[tyre] === 0)) {
    car.puncture = false;
    car.ext.punctureT = 0;
  }
}

/** Break a part, if it wasn't as bad already. Collapsed suspension retires the car. `by`: the car that did it. */
export function breakPart(race: Race, car: Damaged, part: DamagePart, level: DamageLevel, by?: Car): void {
  if (car.ext.damage[part] >= level || !race.racing(car)) return;
  car.ext.damage[part] = level;
  race.event('damage', by ? [car.idx, by.idx] : [car.idx], level, part);
  const kind = kindOf(part);
  if (kind === 'tyre') {
    if (level === 2) {
      if (!car.puncture) race.fail(car, 'puncture');
    } else car.ext.punctureT = 20 + race.rng() * 60;
  } else if (kind === 'suspension' && level === 2) race.fail(car, 'retired');
}

/** Every tick: slow punctures get worse, and punctures the engine made are given a tyre. */
export function wearDamage(race: Race<DamageState>, dt: number): void {
  for (const car of race.cars) {
    if (!race.racing(car)) continue;
    const { damage } = car.ext;
    if (car.puncture && TYRES.every((tyre) => damage[tyre] !== 2)) damage[TYRES[Math.floor(race.rng() * TYRES.length)]!] = 2;
    if (car.ext.punctureT <= 0) continue;
    car.ext.punctureT -= dt;
    if (car.ext.punctureT <= 0) for (const tyre of TYRES) if (damage[tyre] === 1) breakPart(race, car, tyre, 2);
  }
}

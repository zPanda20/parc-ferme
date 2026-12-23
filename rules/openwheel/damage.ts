/** What is broken on a car, what that costs it, and putting it right. */
import type { Car, Race } from 'race-manager-3d-engine';
import { DAMAGE_PARTS, noDamage, type CarDamage, type DamageLevel, type DamagePart } from '../../shared/damage';

/** The part of `car.ext` that belongs to this file. */
export interface DamageState {
  damage: CarDamage;
  /** Seconds until a slow puncture is a flat tyre. */
  punctureT: number;
  /** The share of its speed it limps at because of what is broken. 1 for a car that can race. See limping.ts. */
  limp: number;
  /** The crew has asked it to come in for that. */
  calledIn: boolean;
  /** Told to stay out in spite of it, until this lap. */
  stayUntil: number;
  /** The last corner where a broken wing could catch it out: lap and entry. See handling.ts. */
  corner: string;
}

export const newDamage = (): DamageState => ({ damage: noDamage(), punctureT: 0, limp: 1, calledIn: false, stayUntil: 0, corner: '' });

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
  // With broken suspension it only limps to the pits.
  suspension: { corners: [0.03, 0], always: [0.012, 0] },
  // On top of what the engine takes off for a puncture (16%).
  tyre: { corners: [0.015, 0.08], always: [0.01, 0.06] },
};

/**
 * How long a car stands in its box for a repair, in seconds, at least and at most: bent and broken.
 * A new nose does both halves of the front wing at once. Tyres are changed at every stop, and
 * broken suspension can't be repaired.
 */
export const REPAIR: Record<'frontWing' | 'rearWing' | 'suspension', [bent: Range, broken: Range]> = {
  frontWing: [[5, 6], [5.5, 7]],
  rearWing: [[9, 12], [11, 15]],
  suspension: [[5, 7], [5, 7]],
};
type Range = [least: number, most: number];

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

/** How long a stop has to last to put everything right (s). `luck`: 0 for the quickest work, 1 for the slowest. */
export function repairSeconds(car: Damaged, luck = 0.5): number {
  let longest = 0;
  for (const { part, kind } of PARTS) {
    const level = car.ext.damage[part];
    if (level === 0 || kind === 'tyre') continue;
    const [least, most] = REPAIR[kind][level - 1]!;
    // Different crews work on the front, the back and the corners at the same time.
    longest = Math.max(longest, least + luck * (most - least));
  }
  return longest;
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

/** Break a part, if it wasn't as bad already. `by`: the car that did it. */
export function breakPart(race: Race, car: Damaged, part: DamagePart, level: DamageLevel, by?: Car): void {
  if (car.ext.damage[part] >= level || !race.racing(car)) return;
  car.ext.damage[part] = level;
  race.event('damage', by ? [car.idx, by.idx] : [car.idx], level, part);
  const kind = kindOf(part);
  if (kind === 'tyre') {
    if (level === 2) {
      if (!car.puncture) race.fail(car, 'puncture');
    } else car.ext.punctureT = 20 + race.rng() * 60;
  } else if (kind === 'suspension' && level === 2 && !race.track.branch('pit')) {
    // It would limp to the pits and retire there. Without pits it stops beside the road.
    race.fail(car, 'retired');
  }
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

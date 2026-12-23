/** What can break on a car, for the simulation, the screens and the car model. */

/** Left and right are the car's own. The order is the wire format: only add at the end. */
export const DAMAGE_PARTS = [
  'frontWingLeft',
  'frontWingRight',
  'rearWing',
  'suspensionFL',
  'suspensionFR',
  'suspensionRL',
  'suspensionRR',
  'tyreFL',
  'tyreFR',
  'tyreRL',
  'tyreRR',
] as const;
export type DamagePart = (typeof DAMAGE_PARTS)[number];

/**
 * 0: fine. 1: damaged (a bent wing or suspension arm, a slow puncture).
 * 2: broken (wing gone, suspension collapsed, tyre flat).
 */
export type DamageLevel = 0 | 1 | 2;

export type CarDamage = Record<DamagePart, DamageLevel>;

/** The value our rules add to each car's frame: see decodeDamage. */
export const DAMAGE_CHANNEL = 'damage';

export const noDamage = (): CarDamage => Object.fromEntries(DAMAGE_PARTS.map((part) => [part, 0])) as CarDamage;

/** Two bits a part, so that it fits in one number of a frame. A frame holds whole numbers up to 2^24. */
export const encodeDamage = (damage: CarDamage): number =>
  DAMAGE_PARTS.reduce((bits, part, i) => bits | (damage[part] << (2 * i)), 0);

export const decodeDamage = (bits: number): CarDamage =>
  Object.fromEntries(DAMAGE_PARTS.map((part, i) => [part, (bits >> (2 * i)) & 3])) as CarDamage;

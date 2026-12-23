/** Damage in words. */
import { DAMAGE_PARTS, type CarDamage, type DamagePart } from '../../../shared/damage';

const CORNERS: Record<string, string> = { FL: 'front left', FR: 'front right', RL: 'rear left', RR: 'rear right' };

function describe(part: DamagePart, level: number): string {
  if (part === 'frontWingLeft' || part === 'frontWingRight') {
    return `front wing ${level === 2 ? 'broken' : 'bent'} on the ${part === 'frontWingLeft' ? 'left' : 'right'}`;
  }
  if (part === 'rearWing') return level === 2 ? 'rear wing gone' : 'rear wing bent';
  const corner = CORNERS[part.slice(-2)]!;
  if (part.startsWith('tyre')) return `${level === 2 ? 'puncture' : 'slow puncture'}, ${corner}`;
  return `${corner} suspension ${level === 2 ? 'broken' : 'bent'}`;
}

/** What to say when it happens, or null: a flat tyre and a retirement have news of their own. */
export function damageNews(part: DamagePart, level: number): string | null {
  return level === 2 && part.startsWith('tyre') ? null : describe(part, level);
}

/** Everything wrong with a car, and how bad the worst of it is. */
export function brokenParts(damage: CarDamage): { worst: number; text: string } {
  const parts = DAMAGE_PARTS.filter((part) => damage[part] > 0);
  return {
    worst: Math.max(0, ...parts.map((part) => damage[part])),
    text: parts.map((part) => describe(part, damage[part])).join('; '),
  };
}

/// <reference types="vite/client" />
/** Which livery a car wears, and how to put it on. The list is liveries.json; see README.md. */
import { type Livery, type NumberStyle, type RaceCar } from 'race-manager-3d-engine/render';
import file from './liveries.json';

export interface LiveryEntry {
  id: string;
  /** A PNG in this folder, painted on the template. */
  image?: string;
  /** Who wears it: a whole team, or one driver. */
  team?: string;
  driver?: string;
  /** What shows through transparent parts. Default: the team's own two colours. */
  paint?: string;
  paint2?: string;
  number?: NumberStyle;
}

export const LIVERIES = (file as { liveries: LiveryEntry[] }).liveries;

/** The number goes straight on the paint unless a livery asks for a plate. */
const PLAIN_NUMBER: NumberStyle = { plate: 'none' };

/** The entry for a driver: their own, or else their team's. */
export function findLivery(
  who: { driverId: string; teamId: string },
  entries: readonly LiveryEntry[] = LIVERIES,
): LiveryEntry | undefined {
  return entries.find((l) => l.driver === who.driverId) ?? entries.find((l) => !l.driver && l.team === who.teamId);
}

const images = import.meta.glob<string>('./*.png', { eager: true, query: '?url', import: 'default' });

/** An entry and the team's colours, as the engine wants them. Without an entry: just the team's colours. */
export function toLivery(entry: LiveryEntry | undefined, [colour1, colour2]: readonly [string, string]): Livery {
  const image = entry?.image ? images[`./${entry.image}`] : undefined;
  if (entry?.image && !image) console.warn(`Livery ${entry.id}: liveries/${entry.image} not found, using the team's colours`);
  return {
    image: image ?? null,
    paint: entry?.paint ?? colour1,
    paint2: entry?.paint2 ?? colour2,
    number: entry?.number ?? PLAIN_NUMBER,
  };
}

/**
 * Put a livery on a car. Without an image the car shows its own two-colour design,
 * which the engine's `applyLivery` would cover with a generated one.
 */
export async function wearLivery(car: RaceCar, livery: Livery, number: number | string): Promise<void> {
  car.setNumber(number, livery.number ?? PLAIN_NUMBER);
  if (livery.image) return car.applyLivery(livery);
  car.setColours(livery.paint, livery.paint2);
  car.setLiveryTexture(null);
}

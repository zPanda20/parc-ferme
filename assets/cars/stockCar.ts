/**
 * What the engine's `loadCar()` needs to know about the stock cars. All ten share one body, so also the places of
 * their numbers and the livery box. They come from the livery garage: see README.md.
 */
import type { CarSpec, PlateSpot } from 'race-manager-3d-engine/render';
import spec from './stock-car/spec.json';

export const STOCK_SPEC = {
  livery: spec.livery as Record<string, 1 | 2>,
  lamps: spec.lamps,
  engine: [0, 0.75, 1.6] as [number, number, number],
  // The numbers are not on plates: they are laid over the paint.
  plates: [],
} satisfies CarSpec;

/** Where the big race numbers go: on the doors, and on the roof to be read from the car's left. */
export const STOCK_NUMBERS = spec.plates as unknown as PlateSpot[];

/** The cars' 3D models, in their liveries. */
import { loadCar, RaceCar, type CarTemplate } from 'race-manager-3d-engine/render';
import { loadCarParts, type CarParts } from '../../../assets/cars/damage';
import carUrl from '../../../assets/cars/open-wheel.glb?url';
import partsUrl from '../../../assets/cars/open-wheel-parts.glb?url';
import { OPEN_WHEEL } from '../../../assets/cars/openWheel';
import { LAYOUT } from '../../../liveries/layout';
import { findLivery, toLivery, wearLivery } from '../../../liveries/liveries';
import type { RaceSetup } from '../../../shared/race';

/** Loaded once for every race on this page. */
let model: Promise<CarTemplate> | null = null;
let parts: Promise<CarParts> | null = null;

/** The pieces of a broken car, or null if they won't load: then cars look whole. */
export async function loadParts(): Promise<CarParts | null> {
  parts ??= loadCarParts(partsUrl);
  try {
    return await parts;
  } catch (error) {
    parts = null; // So that the next race tries again.
    console.error('The pieces of broken cars did not load.', error);
    return null;
  }
}

export async function buildCars(
  setup: RaceSetup,
  colours: readonly (readonly [string, string])[],
): Promise<RaceCar[]> {
  model ??= loadCar(carUrl, { ...OPEN_WHEEL, layout: LAYOUT });
  try {
    const template = await model;
    return await Promise.all(
      setup.entries.map(async (entry, i) => {
        const car = new RaceCar(template);
        await wearLivery(car, toLivery(findLivery(entry), colours[i]!), entry.number);
        return car;
      }),
    );
  } catch (error) {
    model = null; // So that the next race tries again.
    throw error;
  }
}

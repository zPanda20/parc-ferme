/** The cars' 3D models, in their liveries. */
import { loadCar, RaceCar, type CarTemplate } from 'race-manager-3d-engine/render';
import { loadCarParts, type CarParts } from '../../../assets/cars/damage';
import highUrl from '../../../assets/cars/open-wheel.glb?url';
import highPartsUrl from '../../../assets/cars/open-wheel-parts.glb?url';
import lowUrl from '../../../assets/cars/open-wheel-low.glb?url';
import lowPartsUrl from '../../../assets/cars/open-wheel-low-parts.glb?url';
import stockUrl from '../../../assets/cars/stock-car.glb?url';
import { STOCK_SPEC } from '../../../assets/cars/stockCar';
import { CARS } from '../../../assets/cars/openWheel';
import { LAYOUT } from '../../../liveries/layout';
import { findLivery, toLivery, wearLivery } from '../../../liveries/liveries';
import type { CarType, Chassis } from '../../../shared/carSetup';
import type { RaceEntry, RaceSetup } from '../../../shared/race';

/** Which model a car has. The stock cars share one, a stand-in for now. */
type Model = Chassis | Exclude<CarType, 'open-wheel'>;

const FILES: Record<Chassis, { car: string; parts: string }> = {
  'high-downforce': { car: highUrl, parts: highPartsUrl },
  'low-downforce': { car: lowUrl, parts: lowPartsUrl },
};

const modelOf = (setup: RaceSetup, entry: RaceEntry): Model => (setup.cars === 'stock' ? 'stock' : chassisOf(entry));

/** Races from before teams could choose have no chassis. */
const chassisOf = (entry: RaceEntry): Chassis => entry.chassis ?? 'high-downforce';

/** Loads a file once for every race on this page, and again after it failed. */
function once<K, T>(load: (which: K) => Promise<T>): (which: K) => Promise<T> {
  const loading = new Map<K, Promise<T>>();
  return (which) => {
    let file = loading.get(which);
    if (!file) {
      loading.set(which, (file = load(which)));
      file.catch(() => loading.delete(which));
    }
    return file;
  };
}
const model = once<Model, CarTemplate>((which) =>
  which === 'stock' ? loadCar(stockUrl, { ...STOCK_SPEC, layout: LAYOUT }) : loadCar(FILES[which].car, { ...CARS[which], layout: LAYOUT }),
);
const pieces = once<Chassis, CarParts>((chassis) => loadCarParts(FILES[chassis].parts));

/** The pieces of each car for when it breaks, in entry order, or null if they won't load or there are none, as for stock cars: then cars look whole. */
export async function loadParts(setup: RaceSetup): Promise<CarParts[] | null> {
  if (setup.cars === 'stock') return null;
  try {
    return await Promise.all(setup.entries.map((entry) => pieces(chassisOf(entry))));
  } catch (error) {
    console.error('The pieces of broken cars did not load.', error);
    return null;
  }
}

export async function buildCars(
  setup: RaceSetup,
  colours: readonly (readonly [string, string])[],
): Promise<RaceCar[]> {
  return Promise.all(
    setup.entries.map(async (entry, i) => {
      const car = new RaceCar(await model(modelOf(setup, entry)));
      // The liveries are painted for the open-wheel cars.
      const livery = setup.cars === 'stock' ? undefined : findLivery(entry);
      await wearLivery(car, toLivery(livery, colours[i]!), entry.number);
      return car;
    }),
  );
}

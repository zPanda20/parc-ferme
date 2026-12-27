/** The cars' 3D models, in their liveries. */
import { loadCar, RaceCar, type CarTemplate } from 'race-manager-3d-engine/render';
import { loadCarParts, type CarParts } from '../../../assets/cars/damage';
import highUrl from '../../../assets/cars/open-wheel.glb?url';
import highPartsUrl from '../../../assets/cars/open-wheel-parts.glb?url';
import lowUrl from '../../../assets/cars/open-wheel-low.glb?url';
import lowPartsUrl from '../../../assets/cars/open-wheel-low-parts.glb?url';
import { CARS } from '../../../assets/cars/openWheel';
import { LAYOUT } from '../../../liveries/layout';
import { findLivery, toLivery, wearLivery } from '../../../liveries/liveries';
import { STOCK_CARS, type StockLivery } from '../../../liveries/stock-car/cars';
import type { Chassis } from '../../../shared/carSetup';
import type { RaceEntry, RaceSetup } from '../../../shared/race';
import { buildStockCar, loadStockCar } from './stockCars';

const FILES: Record<Chassis, { car: string; parts: string }> = {
  'high-downforce': { car: highUrl, parts: highPartsUrl },
  'low-downforce': { car: lowUrl, parts: lowPartsUrl },
};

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
const model = once<Chassis, CarTemplate>((which) => loadCar(FILES[which].car, { ...CARS[which], layout: LAYOUT }));
const stockModel = once(loadStockCar);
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

/** @param stock what each car wears if they are stock cars, in entry order */
export async function buildCars(
  setup: RaceSetup,
  colours: readonly (readonly [string, string])[],
  stock: readonly StockLivery[] | null,
): Promise<RaceCar[]> {
  if (stock) return Promise.all(stock.map(async (livery) => buildStockCar(await stockModel(STOCK_CARS.find((car) => car.liveries.includes(livery))!), livery)));
  return Promise.all(
    setup.entries.map(async (entry, i) => {
      const car = new RaceCar(await model(chassisOf(entry)));
      await wearLivery(car, toLivery(findLivery(entry), colours[i]!), entry.number);
      return car;
    }),
  );
}

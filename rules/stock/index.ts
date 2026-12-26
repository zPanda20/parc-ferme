/**
 * The stock cars' rules: the open-wheel race with a heavier car, covered wheels, and packs that lean and
 * slide. They race on the ovals only. Every number is in config/stock.ts.
 *
 * Runs in the simulation, so the engine's rules on determinism hold here too: see rules/openwheel/index.ts.
 */
import type { RulesPlugin } from 'race-manager-3d-engine';
import { STOCK_CAR, STOCK_TUNING } from '../../config/stock';
import { openWheel, type OpenWheelRace } from '../openwheel';
import type { Tuning } from '../openwheel/tuning';
import { follow, lean, newPacking, rub, slide, type StockCar } from './pack';

export type { StockCar };

export const stockCar: RulesPlugin<StockCar, OpenWheelRace> & { tuning: Tuning } = {
  ...(openWheel as unknown as RulesPlugin<StockCar, OpenWheelRace>),
  id: 'stock',
  // Change this whenever the same race would come out differently because of something here. A change to the
  // open-wheel rules counts too: both versions are in the sim's id.
  version: '1',
  vehicle: STOCK_CAR,
  tuning: STOCK_TUNING,
  surfaces: {
    ...openWheel.surfaces,
    // Less grip and softer brakes, and a car that hangs its tail out a little all the way round a turn.
    asphalt: { ...openWheel.surfaces.asphalt!, grip: 1.2, brake: 10, slide: 0.085 },
  },

  setupCar(ctx) {
    const setup = openWheel.setupCar(ctx);
    return { ...setup, ext: { ...setup.ext, packing: newPacking() } };
  },

  beforeTick(race, dt) {
    openWheel.beforeTick!(race, dt);
    rub(race, dt);
  },

  drive(race, car, target) {
    openWheel.drive!(race, car, target);
    follow(race, car, target);
    slide(race, car, target);
    lean(race, car, target);
  },
};

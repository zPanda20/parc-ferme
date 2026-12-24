/** How a team's chassis and engine change the way its cars drive. The numbers to tune are in config/cars.ts. */
import { TICK, type Car, type DriveTarget, type Race, type RaceSetup } from 'race-manager-3d-engine';
import { CHASSIS_EFFECT, ENGINE_EFFECT } from '../../config/cars';
import type { CarSetup } from '../../shared/carSetup';
import { gripOf } from './weather';

/** What the engine's race setup carries for us. */
export type CarEntry = RaceSetup['entries'][number] & { car?: Partial<CarSetup> };

/** One car's part of this in `car.ext`: how many times a car in between. */
export interface CarState {
  slow: number;
  fast: number;
  top: number;
  push: number;
  tow: number;
}

export function newCar({ chassis, engine }: Partial<CarSetup> = {}): CarState {
  const body = chassis ? CHASSIS_EFFECT[chassis] : { slow: 0, fast: 0, top: 0, tow: 0 };
  const power = engine ? ENGINE_EFFECT[engine] : { push: 0, top: 0 };
  return { slow: 1 + body.slow, fast: 1 + body.fast, top: (1 + body.top) * (1 + power.top), push: 1 + power.push, tow: 1 + body.tow };
}

/** How many times as fast as usual a car wears its tyres. */
export const engineWear = (engine?: CarSetup['engine']): number => 1 + (engine ? ENGINE_EFFECT[engine].wear : 0);

/** Slower than this share of top speed is a corner, all of it from 0.2 below. The same as for tyres. */
const FULL_CORNER = 0.8;

/** In `drive`. The car's pace already holds its top speed, so corners get theirs in place of that. */
export function driveCar(race: Race<{ car: CarState }>, car: Car<{ car: CarState }>, target: DriveTarget): void {
  const own = car.ext.car;
  const { maxSpeed, accel } = race.rules.vehicle;
  const flatOut = race.line(car).vCap[car.i]! / maxSpeed;
  const cornering = Math.max(0, Math.min(1, (1 - flatOut) / (1 - FULL_CORNER)));
  const corner = own.slow + (own.fast - own.slow) * Math.min(1, flatOut / FULL_CORNER);
  target.v *= 1 + (corner / own.top - 1) * cornering;

  if (car.v < target.v && car.path === 'main' && car.state === 'drive') {
    const speed = car.v / (maxSpeed * own.top);
    const push = accel * gripOf(car) * (own.push - 1) * Math.max(0, 1 - speed * speed);
    car.v = Math.max(0, Math.min(target.v, car.v + push * TICK));
  }
}

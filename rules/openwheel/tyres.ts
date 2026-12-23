/**
 * Tyres: how much each compound grips, how long it lasts, and how it goes off.
 *
 * Wear is counted in laps, not kilometres, so a soft tyre means the same on every circuit.
 */
import type { Car, Race } from 'race-manager-3d-engine';
import type { DryCompound, Mode } from '../../shared/race';
import type { OpenWheelCar, OpenWheelRace } from './index';

export interface TyreCar {
  compound: DryCompound;
  /** 0 new, 1 worn out, and on from there. */
  wear: number;
}

interface CompoundDef {
  /** Speed through corners on a new one, next to a new medium. */
  grip: number;
  /** Laps until it is worn out, in balanced mode. */
  life: number;
}

/** Intermediates and wets need rain before they are any use, so they have no numbers yet. */
export const TYRES: Record<DryCompound, CompoundDef> = {
  soft: { grip: 1.012, life: 7 },
  medium: { grip: 1, life: 12 },
  hard: { grip: 0.99, life: 19 },
};

/** Corner speed lost by the time a tyre is worn out, and for each further life after that. */
const WORN_LOSS = 0.035;
const DEAD_LOSS = 0.16;

export const MODE_WEAR: Record<Mode, number> = { push: 1.35, balanced: 1, save: 0.7 };


/** Speed through corners on a tyre, next to a new medium. */
export const cornerSpeed = (compound: DryCompound, wear: number): number =>
  TYRES[compound].grip - WORN_LOSS * Math.min(1, wear) - DEAD_LOSS * Math.max(0, wear - 1);

/** What its tyres do to a car's speed here: all of it in corners and braking zones, nothing flat out. */
export function tyreGrip(race: Race<OpenWheelCar, OpenWheelRace>, car: Car<OpenWheelCar>): number {
  const { compound, wear } = car.ext.tyre;
  const flatOut = race.line(car).vCap[car.i]! / race.rules.vehicle.maxSpeed;
  const cornering = Math.max(0, Math.min(1, (1 - flatOut) * 5));
  return 1 + (cornerSpeed(compound, wear) - 1) * cornering;
}

/** After the start: until then the cars stand still. */
export function wearTyres(race: Race<OpenWheelCar, OpenWheelRace>, car: Car<OpenWheelCar>, dt: number): void {
  const { tyre, mode } = car.ext;
  tyre.wear += ((car.v * dt) / race.lapLength / TYRES[tyre.compound].life) * MODE_WEAR[mode];
}

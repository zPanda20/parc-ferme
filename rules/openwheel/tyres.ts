/**
 * Tyres: how much each compound grips, how long it lasts, and how it goes off.
 *
 * Wear is counted in laps, not kilometres, so a soft tyre means much the same on every circuit. Those
 * with more cornering wear it somewhat faster: circuitWear().
 */
import { TICK, type Car, type DriveTarget, type Race, type Track } from 'race-manager-3d-engine';
import type { Compound, Mode } from '../../shared/race';
import type { OpenWheelCar, OpenWheelRace } from './index';
import { isOval } from './ovals';
import { gripOf, measuredAt } from './weather';

export interface TyreCar {
  compound: Compound;
  /** 0 new, 1 worn out, and on from there. */
  wear: number;
}

interface CompoundDef {
  /** Speed through corners on a new one, next to a new medium. */
  grip: number;
  /** Laps until it is worn out, in balanced mode. */
  life: number;
  /** The share of the dry road's grip that is left with this much water on it (0 to 1). In between it changes evenly. */
  water: [water: number, grip: number][];
  /** On a dry road it wears this many times as fast, less and less until there is this much water. */
  overheats?: { times: number; until: number };
}

/** Next to no water already costs slicks a lot. */
const SLICK: CompoundDef['water'] = [[0, 1], [0.1, 0.9], [0.3, 0.68], [0.6, 0.5], [1, 0.4]];

export const TYRES: Record<Compound, CompoundDef> = {
  soft: { grip: 1.018, life: 7, water: SLICK },
  medium: { grip: 1, life: 12, water: SLICK },
  hard: { grip: 0.982, life: 19, water: SLICK },
  // Quicker than slicks from about 0.15, and slower than wets from about 0.6.
  intermediate: {
    grip: 1,
    life: 14,
    water: [[0, 0.88], [0.15, 0.86], [0.4, 0.78], [0.6, 0.7], [1, 0.52]],
    overheats: { times: 3, until: 0.15 },
  },
  wet: {
    grip: 1,
    life: 18,
    water: [[0, 0.78], [0.4, 0.73], [0.6, 0.7], [1, 0.62]],
    overheats: { times: 4, until: 0.4 },
  },
};

/** Corner speed lost by the time a tyre is worn out, and for each further life after that. */
const WORN_LOSS = 0.065;
const DEAD_LOSS = 0.16;

/**
 * Tyres scrub off speed in a bend that is flat out: a drag that grows with how hard the car turns.
 * This is its share of the sideways acceleration, for each 1% that a new tyre grips less than a new
 * soft, and for a tyre that is worn out. On the ovals ovals.ts adds what they do in the turns.
 */
export const SCRUB = { grip: 0.0021, worn: 0.017 };

/** Out of slow corners worn-out tyres lose this share of the drive. It fades to nothing at `until` (m/s). */
export const WORN_TRACTION = { loss: 0.06, until: 65 };
/** Both of these stop growing here: by then the corners are slow enough. */
const MOST_WEAR = 1.5;

/** How much faster tyres wear on a circuit where they count for more of the lap, the share where they last as TYRES says, and the least wear. On the ovals tyres last as TYRES says. */
export const CIRCUIT_WEAR = { perCorners: 1, usual: 0.58, least: 0.8 };

/** How many times as fast as usual this circuit wears the tyres. Without it the same plan would be the best everywhere. */
export const circuitWear = (track: Track): number =>
  isOval(track) ? 1 : Math.max(CIRCUIT_WEAR.least, 1 + CIRCUIT_WEAR.perCorners * (measuredAt(track).corners - CIRCUIT_WEAR.usual));

export const MODE_WEAR: Record<Mode, number> = { push: 1.35, balanced: 1, save: 0.7 };

/** Speed through corners on a tyre, next to a new medium. */
export const cornerSpeed = (compound: Compound, wear: number): number =>
  TYRES[compound].grip - WORN_LOSS * Math.min(1, wear) - DEAD_LOSS * Math.max(0, wear - 1);

/** The share of the dry grip these tyres have with this much water on the road. */
export function waterGrip(compound: Compound, water: number): number {
  const points = TYRES[compound].water;
  const next = points.findIndex(([at]) => at > water);
  if (next < 0) return points.at(-1)![1];
  const [[a, from], [b, to]] = [points[next - 1]!, points[next]!];
  return from + ((to - from) * (water - a)) / (b - a);
}

/** How much longer a corner takes with this much water on the road, as a share: its speed goes with the square root of the grip. */
export const waterSlows = (compound: Compound, water: number): number => 1 / Math.sqrt(waterGrip(compound, water)) - 1;

/** How many times as fast a tyre wears with this much water on the road. */
export function waterWear(compound: Compound, water: number): number {
  const { overheats } = TYRES[compound];
  return overheats ? 1 + (overheats.times - 1) * Math.max(0, 1 - water / overheats.until) : 1;
}

/** What wear and compound do to a car's speed here: all of it in corners and braking zones. Flat out there is only dragTyres(). Water is not in it: see weather.ts. */
export function tyreGrip(race: Race<OpenWheelCar, OpenWheelRace>, car: Car<OpenWheelCar>): number {
  const { compound, wear } = car.ext.tyre;
  return 1 + (cornerSpeed(compound, wear) - 1) * cornering(race, car);
}

/** 0 where the lap is flat out, 1 in corners at 80% of top speed or less. */
function cornering(race: Race<OpenWheelCar, OpenWheelRace>, car: Car<OpenWheelCar>): number {
  const flatOut = race.line(car).vCap[car.i]! / race.rules.vehicle.maxSpeed;
  return Math.max(0, Math.min(1, (1 - flatOut) * 5));
}

/** In `drive`, once it is clear how fast the car wants to go: scrub in fast bends, and wheels that spin on the way out of slow ones. */
export function dragTyres(race: Race<OpenWheelCar, OpenWheelRace>, car: Car<OpenWheelCar>, target: DriveTarget): void {
  if (car.path !== 'main' || car.state !== 'drive') return;
  const { compound } = car.ext.tyre;
  const wear = Math.min(MOST_WEAR, car.ext.tyre.wear);
  const sideways = car.v * car.v * Math.abs(race.line(car).k[car.i]!) * (1 - cornering(race, car));
  let lost = sideways * (SCRUB.grip * (TYRES.soft.grip - TYRES[compound].grip) * 100 + SCRUB.worn * wear);
  if (car.v < target.v) lost += race.rules.vehicle.accel * gripOf(car) * WORN_TRACTION.loss * wear * Math.max(0, 1 - car.v / WORN_TRACTION.until);
  car.v = Math.max(0, car.v - lost * TICK);
}

/** After the start: until then the cars stand still. */
export function wearTyres(race: Race<OpenWheelCar, OpenWheelRace>, car: Car<OpenWheelCar>, dt: number): void {
  const { tyre, mode, wearing } = car.ext;
  const water = race.state.weather?.waterAt(race.t) ?? 0;
  tyre.wear += ((car.v * dt) / race.lapLength / TYRES[tyre.compound].life) * MODE_WEAR[mode] * wearing * waterWear(tyre.compound, water);
}

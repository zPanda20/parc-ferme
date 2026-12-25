/**
 * The ovals: how fast a car can take the turns on its tyres, and its fuel. The numbers are in
 * config/ovals.ts. On every other circuit nothing here does anything, and cars have no fuel to mind.
 */
import type { Car, DriveTarget, Race, RacingLine, Track } from 'race-manager-3d-engine';
import { FUEL, OVAL_GRIP } from '../../config/ovals';
import { PACE } from '../../config/drivers';
import { SLIPSTREAM } from '../../config/overtaking';
import type { Mode } from '../../shared/race';
import type { OpenWheelCar, OpenWheelRace } from './index';
import { cornerSpeed } from './tyres';
import { gripOf } from './weather';

type R = Race<OpenWheelCar, OpenWheelRace>;
type C = Car<OpenWheelCar>;

/** One car's part of this in `car.ext`. */
export interface FuelState {
  /** Laps left in the tank, in balanced mode. null: not on an oval, so it doesn't matter. */
  fuel: number | null;
  /** A player has chosen the mode: from then on the driver leaves it alone. */
  modeSet: boolean;
}

const G = 9.81;
/** A turn is felt over this distance either way (m): the measured banking and line wander from metre to metre. */
const SMOOTH = 80;
/** Look this far ahead for a turn (m), in steps of this. */
const LOOK = 240;
const STEP = 12;

/** The whole lap is on the oval: not a road course that uses part of one. */
export function isOval(track: Track): boolean {
  const oval = track.def.data?.oval as { runs: [number, number][] } | undefined;
  const run = oval?.runs.length === 1 ? oval.runs[0]! : null;
  return run !== null && run[0] === 0 && run[1] > track.lapLength * 0.98;
}

/** The turns along a line: how sharp they are (1/m) and what the banking gives (m/s²), smoothed. */
interface Turns {
  k: Float64Array;
  help: Float64Array;
  /** Sideways grip of a car on new mediums, set up for this oval (m/s²). */
  grip: number;
}

/** Worked out once for each line. It only depends on the line, so it is not part of a race's state. */
const turnsOf = new WeakMap<RacingLine, Turns>();

function turns(line: RacingLine, maxSpeed: number): Turns {
  const known = turnsOf.get(line);
  if (known) return known;
  const n = line.k.length;
  const reach = Math.round((SMOOTH * n) / line.path.length);
  const k = new Float64Array(n);
  const help = new Float64Array(n);
  let asked = 0;
  for (let i = 0; i < n; i++) {
    let [bend, bank] = [0, 0];
    for (let j = -reach; j <= reach; j++) {
      const at = (i + j + n) % n;
      bend += line.k[at]!;
      bank += line.slopes?.bank[at] ?? 0;
    }
    bend /= 2 * reach + 1;
    k[i] = Math.abs(bend);
    help[i] = (G * Math.sign(bend) * bank) / (2 * reach + 1);
    asked = Math.max(asked, maxSpeed * maxSpeed * k[i]! - help[i]!);
  }
  const spare = 1 + OVAL_GRIP.spare;
  const result = { k, help, grip: Math.min(OVAL_GRIP.most, asked * spare * spare) };
  turnsOf.set(line, result);
  return result;
}

/** In `drive`, once it is clear how fast the car wants to go: no faster than its tyres can take the turns. */
export function driveOval(race: R, car: C, target: DriveTarget): void {
  const { fuel, tyre, driver, overtaking, car: own } = car.ext;
  if (fuel === null || car.path !== 'main' || car.state !== 'drive' || car.finished) return;
  const { maxSpeed } = race.rules.vehicle;
  if (fuel <= 0) target.v = Math.min(target.v, maxSpeed * FUEL.dry);
  const line = race.line(car);
  const { k, help, grip } = turns(line, maxSpeed);
  const worn = Math.min(1, tyre.wear);
  const dirty = OVAL_GRIP.dirtyAir.fresh + (OVAL_GRIP.dirtyAir.worn - OVAL_GRIP.dirtyAir.fresh) * worn;
  const fresh = cornerSpeed(tyre.compound, 0);
  const speed =
    (fresh - OVAL_GRIP.wear * (fresh - cornerSpeed(tyre.compound, tyre.wear))) *
    own.fast *
    (1 + PACE.smoothness * (driver.skills.smoothness - 15)) *
    (1 - (OVAL_GRIP.fullTank * fuel) / FUEL.tank) *
    (1 - dirty * Math.min(1, overtaking.tow / SLIPSTREAM.strength));
  const hold = grip * speed * speed * gripOf(car);
  for (let ahead = 0; ahead <= LOOK; ahead += STEP) {
    const i = line.path.indexAt(car.s + ahead);
    if (k[i]! < 1e-4) continue;
    const most = Math.max(1, hold + help[i]!) / k[i]!;
    target.v = Math.min(target.v, Math.sqrt(most + 2 * OVAL_GRIP.lift * ahead));
  }
}

/** What goes in the tank with this many laps to go. */
export const fuelFor = (laps: number): number => Math.min(FUEL.tank, laps + FUEL.spare);

/** Before the start. */
export const newFuel = (track: Track, laps: number): FuelState => ({ fuel: isOval(track) ? fuelFor(laps) : null, modeSet: false });

/** After the start: until then the cars stand still. */
export function burnFuel(race: R, car: C, dt: number): void {
  const { ext } = car;
  if (ext.fuel === null) return;
  const tow = 1 - FUEL.tow * Math.min(1, ext.overtaking.tow / SLIPSTREAM.strength);
  ext.fuel = Math.max(0, ext.fuel - ((car.v * dt) / race.lapLength) * FUEL.modes[ext.mode] * tow);
}

/** Laps to the finish from where a car is on the lap. */
const toFinish = (race: R, car: C) => race.setup.laps - car.lap + 1 - car.s / race.lapLength;

/** It can't do another lap and come in after that, nor get to the finish by saving. `toBox`: from here to its box (m), if it came in now. */
export function needsFuel(race: R, car: C, toBox: number): boolean {
  const { fuel, mode } = car.ext;
  if (fuel === null || fuel >= toFinish(race, car) * FUEL.modes.save) return false;
  return fuel / FUEL.modes[mode] < 1 + toBox / race.lapLength + FUEL.reserve;
}

/**
 * Drivers save when the fuel is short, and push home if there is enough. Once a player has chosen the mode,
 * they only save when they would run dry before the finish otherwise, and not a moment sooner.
 */
export function minding(race: R, car: C): void {
  const { ext } = car;
  if (ext.fuel === null || car.path !== 'main' || car.lap < 1) return;
  const left = toFinish(race, car);
  if (ext.modeSet) {
    const least = left * FUEL.modes.save;
    if (ext.fuel < least + LAST_MOMENT && ext.fuel > least) ext.mode = 'save';
    return;
  }
  const { plan } = ext.pit;
  const until = plan ? Math.min(left, plan.lap - car.lap + 1 - car.s / race.lapLength) : left;
  const enough = (mode: Mode) => ext.fuel! >= until * FUEL.modes[mode] + (plan ? FUEL.reserve : 0);
  // Some way apart, so that nobody keeps changing their mind.
  if (!enough('balanced')) ext.mode = 'save';
  else if (!plan && left < PUSH_HOME && enough('push')) ext.mode = 'push';
  else if (ext.mode !== 'save' || ext.fuel > until + 2 * FUEL.reserve) ext.mode = 'balanced';
}

/** Fuel to spare when a driver starts saving against a player's wishes (laps). */
const LAST_MOMENT = 0.1;
/** The last laps. */
const PUSH_HOME = 2.5;

/** How long it takes to fill up for the laps that are left (s). */
export const fillTime = (fuel: number, laps: number): number => Math.max(0, fuelFor(laps) - fuel) / FUEL.perSecond;

/** How much longer than for tyres alone a usual stop takes, with the fuel (s): it puts back rather more than half a tank. */
export const fillCost = (track: Track, tyres: number): number => (isOval(track) ? Math.max(0, (0.6 * FUEL.tank) / FUEL.perSecond - tyres) : 0);

/** How many laps a full tank lasts in balanced mode, with some to spare. Infinity where fuel doesn't matter. */
export const range = (track: Track): number => (isOval(track) ? Math.floor(FUEL.tank - FUEL.reserve) : Infinity);

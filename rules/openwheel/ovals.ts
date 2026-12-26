/**
 * The ovals: how fast a car can take the turns on its tyres, and its fuel. The numbers are in
 * config/ovals.ts. On every other circuit nothing here does anything, and cars have no fuel to mind.
 */
import { bankAt, type Car, type DriveTarget, type Race, type RacingLine, type Track } from 'race-manager-3d-engine';
import { BATTLES } from '../../config/battles';
import { FUEL, OVAL_GRIP, TWO_LANES } from '../../config/ovals';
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
  /** Which way: +1 right, -1 left. */
  way: Int8Array;
  help: Float64Array;
  /** The most of `k`. */
  sharpest: number;
  /** On progressive banking: the same at every metre across the road, from `-reach` to `reach` m right of its middle. */
  lanes: { reach: number; help: Float64Array[] } | null;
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
  const way = new Int8Array(n);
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
    way[i] = Math.sign(bend);
    help[i] = (G * Math.sign(bend) * bank) / (2 * reach + 1);
    asked = Math.max(asked, maxSpeed * maxSpeed * k[i]! - help[i]!);
  }
  const spare = 1 + OVAL_GRIP.spare;
  const result = { k, way, help, sharpest: k.reduce((a, b) => Math.max(a, b)), lanes: lanesOf(line, way, reach), grip: Math.min(OVAL_GRIP.most, asked * spare * spare) };
  turnsOf.set(line, result);
  return result;
}

/** What the banking gives in every lane, smoothed along the lap like the line's. */
function lanesOf(line: RacingLine, way: Int8Array, reach: number): Turns['lanes'] {
  const { slopes, path } = line;
  if (!slopes?.lanes) return null;
  const n = way.length;
  const wide = Math.ceil(path.halves.reduce((a, b) => Math.max(a, b)));
  const help = Array.from({ length: 2 * wide + 1 }, (_, lane) => {
    const out = new Float64Array(n);
    let bank = 0;
    for (let j = -reach; j <= reach; j++) bank += bankAt(slopes, (j + n) % n, lane - wide);
    for (let i = 0; i < n; i++) {
      out[i] = (G * way[i]! * bank) / (2 * reach + 1);
      bank += bankAt(slopes, (i + reach + 1) % n, lane - wide) - bankAt(slopes, (i - reach + n) % n, lane - wide);
    }
    return out;
  });
  return { reach: wide, help };
}

/** How sharp the turn is for a car `off` metres right of the line, and what the banking gives it there. Both change smoothly across the road. */
function turnAt(line: RacingLine, { k, way, help, lanes }: Turns, i: number, off: number): { bend: number; help: number } {
  if (!lanes) return { bend: k[i]!, help: help[i]! };
  const at = Math.max(0, Math.min(2 * lanes.reach, line.d[i]! + off + lanes.reach));
  const low = Math.min(2 * lanes.reach - 1, Math.floor(at));
  const [a, b] = [lanes.help[low]![i]!, lanes.help[low + 1]![i]!];
  // Further out, the turn is wider.
  return { bend: k[i]! / (1 - way[i]! * k[i]! * off), help: a + (b - a) * (at - low) };
}

/** In `drive`, once it is clear how fast the car wants to go: no faster than its tyres can take the turns. */
export function driveOval(race: R, car: C, target: DriveTarget): void {
  const { fuel, tyre, driver, overtaking, car: own } = car.ext;
  if (fuel === null || car.path !== 'main' || car.state !== 'drive' || car.finished) return;
  const { maxSpeed } = race.rules.vehicle;
  if (fuel <= 0) target.v = Math.min(target.v, maxSpeed * FUEL.dry);
  const line = race.line(car);
  const known = turns(line, maxSpeed);
  const off = car.d - line.d[car.i]!;
  const worn = Math.min(1, tyre.wear);
  const dirty = OVAL_GRIP.dirtyAir.fresh + (OVAL_GRIP.dirtyAir.worn - OVAL_GRIP.dirtyAir.fresh) * worn;
  const fresh = cornerSpeed(tyre.compound, 0);
  const speed =
    (fresh - OVAL_GRIP.wear * (fresh - cornerSpeed(tyre.compound, tyre.wear))) *
    own.fast *
    (1 + PACE.smoothness * (driver.skills.smoothness - 15)) *
    (1 - (OVAL_GRIP.fullTank * fuel) / FUEL.tank) *
    (1 - dirty * Math.min(1, overtaking.tow / SLIPSTREAM.strength));
  const hold = known.grip * speed * speed * gripOf(car);
  for (let ahead = 0; ahead <= LOOK; ahead += STEP) {
    const i = line.path.indexAt(car.s + ahead);
    if (known.k[i]! < 1e-4) continue;
    const { bend, help } = turnAt(line, known, i, off);
    const most = Math.max(1, hold + help) / bend;
    target.v = Math.min(target.v, Math.sqrt(most + 2 * OVAL_GRIP.lift * ahead));
  }
}

/** Room to the edge of the road from the middle of a car (m), as in the engine. */
const EDGE = 1.1;
/** How far ahead drivers mind the next turn (s). */
const COME_DOWN = 0.8;
/** How far beside the other car, and beside its own line, the engine puts a car that passes or defends (m). */
const PASS_WIDE = 2.7;
const DEFEND_WIDE = 2.4;
/** Two cars don't fit their lanes to the centimetre: a pass may go this much higher (m). */
const PASS_ROOM = 1.6;

/** In `drive`, after the battles: on some ovals everyone keeps to the two lowest lanes in the turns. */
export function keepLow(race: R, car: C, target: DriveTarget): void {
  const low = TWO_LANES[race.track.def.id];
  if (low === undefined || car.path !== 'main' || car.state !== 'drive' || car.finished || car.off > 0) return;
  const { k, way, sharpest } = turns(race.line(car), race.rules.vehicle.maxSpeed);
  const half = race.pathOf(car).halfAt(car.s);
  // They come down as the road starts to bend: moving over takes about a second. They may run wide again as it straightens.
  const soon = race.pathOf(car).indexAt(car.s + car.v * COME_DOWN);
  const bent = Math.min(1, (2 * Math.max(k[car.i]!, k[soon]!)) / sharpest);
  const side = way[car.i]!; // the inside of the turn: +1 is on the right
  const { left, right } = car.ext.battle;
  const [inside, outside] = side > 0 ? [right, left] : [left, right];
  const lane = Math.max(EDGE, low + (Math.max(1, inside) - 1 - outside) * BATTLES.room);
  const most = bent * lane + (1 - bent) * (2 * half - EDGE);
  /** How far up from the inside line a place across the road is. */
  const upAt = (d: number) => half - side * d;
  const room = most + PASS_ROOM;
  if (car.passSide === -side) {
    // Nobody goes round the top of a car that is high already. They go underneath, if there is room.
    const theirs = upAt(race.cars[car.passTarget]!.d);
    if (theirs + PASS_WIDE > room) {
      if (theirs - PASS_WIDE >= EDGE) car.passSide = side;
      else {
        car.passSide = 0;
        car.passTarget = -1;
      }
    }
  }
  if (car.defendSide === -side && upAt(race.line(car).d[car.i]!) + DEFEND_WIDE > room) car.defendTimer = 0;
  if (upAt(target.d) <= most) return;
  target.d = side * (half - most);
  // The way across the road of its line would carry it up again.
  target.follow = false;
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

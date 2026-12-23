/**
 * How a driver's skills and traits change the way the car is driven. The numbers to tune are in
 * config/drivers.ts, and docs/race.md explains it all.
 */
import { TICK, type Car, type DriverRatings, type DriveTarget, type Race, type RacingLine } from 'race-manager-3d-engine';
import { DIVE_SKILL, PACE, PRESSURE, SPIN_PER_CONTROL, TRAIT, WEAR_PER_SMOOTHNESS } from '../../config/drivers';
import { averageSkills, paceOf, SKILLS, TRAITS, type Skills, type Trait } from '../../shared/drivers';
import type { DamageState } from './damage';
import { gripOf } from './weather';

/** One car's part of this in `car.ext`. */
export interface DriverState {
  skills: Skills;
  traits: readonly Trait[];
  /** The last corner where it could have made a mistake under pressure: lap and entry. */
  corner: string;
}

type DriverExt = DamageState & { driver: DriverState };

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Skills and traits as the engine's ratings, from 0 to 100. The first five are the engine's own. An
 * average driver has 75, and 60 for aggression. `attack` and `composure` are for wheel-to-wheel
 * fights, with the traits already in `attack`.
 */
export function ratingsOf(skills: Skills, traits: readonly Trait[] = []): DriverRatings {
  const sum = (key: 'attack' | 'aggression') =>
    traits.reduce((total, trait) => total + ((TRAIT[trait] as Partial<Record<typeof key, number>>)[key] ?? 0), 0);
  return {
    ...Object.fromEntries(SKILLS.map((skill) => [skill, skills[skill] * 5])),
    ...Object.fromEntries(traits.map((trait) => [trait, 1])),
    pace: paceOf(skills) * 5,
    consistency: skills.consistency * 5,
    aggression: clamp(skills.aggression * 5 + sum('aggression'), 0, 100),
    racecraft: (skills.braking + skills.composure) * 2.5,
    starts: (skills.control + skills.composure) * 2.5,
    attack: clamp(skills.braking * 5 + sum('attack'), 0, 100),
  };
}

/** Back from the ratings. A driver with only the engine's five is as good at everything as their pace. */
export function newDriver(ratings: DriverRatings): DriverState {
  const plain = averageSkills(ratings.pace / 5, ratings.consistency / 5);
  return {
    skills: Object.fromEntries(SKILLS.map((skill) => [skill, skill === 'aggression' ? ratings.aggression / 5 : (ratings[skill] ?? plain[skill] * 5) / 5])) as Skills,
    traits: TRAITS.filter((trait) => ratings[trait]),
    corner: '',
  };
}

/** How many times as fast as usual a driver wears the tyres. */
export const wearRate = ({ smoothness }: Pick<Skills, 'smoothness'>, traits: readonly Trait[]): number =>
  (1 - WEAR_PER_SMOOTHNESS * (smoothness - 15)) * (traits.includes('tyre-whisperer') ? TRAIT['tyre-whisperer'].wear : 1);

/** How likely this driver is to spin, next to an average one, when something upsets the car. */
export const spinRisk = (car: Car<{ driver: DriverState }>): number => clamp(1 - SPIN_PER_CONTROL * (car.ext.driver.skills.control - 15), 0.3, 2);

/** What braking adds to the chance that a dive makes the corner. `attack` has 5 points for each point of braking. */
export const diveSkill = (car: Car): number => (DIVE_SKILL.success * ((car.entry.driver.ratings.attack ?? 75) - 75)) / 5;

/** How likely a failed dive is to end in a spin, next to an average driver's. */
export const diveSpinRisk = (car: Car<{ driver: DriverState }>): number => clamp(1 - DIVE_SKILL.spin * (car.ext.driver.skills.composure - 15), 0.3, 2);

/** For each sample of a line, how much each part of a corner counts there, from 0 to 1. */
interface Zones {
  braking: Float64Array;
  cornering: Float64Array;
  control: Float64Array;
  smoothness: Float64Array;
  /** The speed at the end of the braking zone this sample is in, or 0. */
  brakeTo: Float64Array;
}

/** Slower than this share of top speed is a corner, all of it from 0.2 below. The same as for tyres. */
const FLAT_OUT = 1;
const FULL_CORNER = 0.8;
/** Corners at this share of top speed or more are fast bends, for smoothness. */
const FAST = 0.68;
/** The slowest part of a corner: within this share of its lowest speed. */
const NEAR_APEX = 0.06;

/** Worked out once for each line. It only depends on the line, so it is not part of a race's state. */
const zonesOf = new WeakMap<RacingLine, Zones>();

function zones(line: RacingLine, maxSpeed: number): Zones {
  const known = zonesOf.get(line);
  if (known) return known;
  const { vCap, path } = line;
  const n = vCap.length;
  const next = (i: number) => (i + 1 < n ? i + 1 : path.closed ? 0 : i);
  const before = (i: number) => (i > 0 ? i - 1 : path.closed ? n - 1 : 0);
  // The lowest speed ahead while it only gets slower, and behind while it only got faster.
  const [ahead, behind] = [Float64Array.from(vCap), Float64Array.from(vCap)];
  // Twice round, because a corner can lie across the start line.
  for (let j = 2 * n - 1; j >= 0; j--) if (vCap[next(j % n)]! < vCap[j % n]!) ahead[j % n] = ahead[next(j % n)]!;
  for (let j = 0; j < 2 * n; j++) if (vCap[before(j % n)]! < vCap[j % n]!) behind[j % n] = behind[before(j % n)]!;

  const result: Zones = {
    braking: new Float64Array(n),
    cornering: new Float64Array(n),
    control: new Float64Array(n),
    smoothness: new Float64Array(n),
    brakeTo: new Float64Array(n),
  };
  for (let i = 0; i < n; i++) {
    const v = vCap[i]!;
    const corner = clamp((FLAT_OUT - v / maxSpeed) / (FLAT_OUT - FULL_CORNER), 0, 1);
    const lowest = Math.min(ahead[i]!, behind[i]!);
    const middle = v <= lowest * (1 + NEAR_APEX);
    if (ahead[i]! < v) result.brakeTo[i] = ahead[i]!;
    if (middle) result[v >= FAST * maxSpeed ? 'smoothness' : 'cornering'][i] = corner;
    else result[ahead[i]! < v ? 'braking' : 'control'][i] = corner;
  }
  zonesOf.set(line, result);
  return result;
}

/** On the lap and driving: not in the pit lane, spinning or home. */
const onLap = (car: Car) => car.path === 'main' && car.state === 'drive' && !car.finished;

/** Metres from `car` to `other` along the lap: more than 0 when the other is ahead. */
function ahead(race: Race, car: Car, other: Car): number {
  const lap = race.lapLength;
  const d = (((other.s - car.s) % lap) + lap) % lap;
  return d > lap / 2 ? d - lap : d;
}

/** The nearest car on the lap within `reach` metres, ahead (1) or behind (-1), as a distance. Infinity: none. */
function nearest(race: Race, car: Car, side: 1 | -1, reach: number): number {
  let best = Infinity;
  for (const other of race.cars) {
    if (other === car || !onLap(other) || race.apart(car, other)) continue;
    const d = ahead(race, car, other) * side;
    if (d > 0 && d < reach && d < best) best = d;
  }
  return best;
}

/** In `drive`: the speed this driver takes here, next to an average one. */
export function driveBySkill(race: Race<DriverExt>, car: Car<DriverExt>, target: DriveTarget): void {
  if (!onLap(car)) return;
  const { skills, traits } = car.ext.driver;
  const line = race.line(car);
  const zone = zones(line, race.rules.vehicle.maxSpeed);
  const { i } = car;
  const has = (trait: Trait) => traits.includes(trait);
  const over = (skill: 'cornering' | 'control' | 'smoothness') => skills[skill] - 15;
  const artist = TRAIT['overtake-artist'];

  let braking = skills.braking - 15;
  if (has('overtake-artist') && (car.passSide !== 0 || nearest(race, car, 1, artist.reach) < artist.reach)) braking += artist.braking;

  // Harder braking: more speed the further the corner still is, and none at its slowest point.
  const to = zone.brakeTo[i]!;
  if (to > 0) {
    const v = line.vCap[i]!;
    target.v *= Math.sqrt(to * to + (v * v - to * to) * Math.max(0, 1 + PACE.brakingForce * braking)) / v;
  }

  const corner = zone.braking[i]! + zone.cornering[i]! + zone.control[i]! + zone.smoothness[i]!;
  const slippery = 1 - gripOf(car);
  let gain =
    PACE.braking * braking * zone.braking[i]! +
    PACE.cornering * over('cornering') * zone.cornering[i]! +
    PACE.control * over('control') * zone.control[i]! +
    PACE.smoothness * over('smoothness') * zone.smoothness[i]! +
    slippery * PACE.controlInWet * over('control') * corner;
  if (has('rainmaster')) gain += slippery * TRAIT.rainmaster.wet * corner;
  if (has('nervous') && leads(race, car)) gain -= TRAIT.nervous.leading * corner;
  target.v *= 1 + gain;

  // Getting the power down: on top of what the engine's cars all do.
  if (car.v < target.v && car.v < PACE.tractionUntil) {
    const push = race.rules.vehicle.accel * gripOf(car) * PACE.traction * over('control') * (1 - car.v / PACE.tractionUntil);
    car.v = Math.max(0, Math.min(target.v, car.v + push * TICK));
  }

  feelPressure(race, car);
}

const leads = (race: Race, car: Car) => race.positionOf(car.idx) === 0;

/** At each corner: does the car behind force a mistake? */
function feelPressure(race: Race<DriverExt>, car: Car<DriverExt>): void {
  const { driver, limp } = car.ext;
  if (car.lap < 1 || limp < 1 || car.off > 0 || car.mistakeTimer > 0) return;
  const corner = race.line(car).corners.find(({ entry }) => car.s >= entry && car.s < entry + 15);
  if (!corner) return;
  const here = `${car.lap}/${corner.entry}`;
  if (driver.corner === here) return;
  driver.corner = here;

  const has = (trait: Trait) => driver.traits.includes(trait);
  let gap = nearest(race, car, -1, PRESSURE.reach);
  if (has('crash-happy')) gap = Math.min(gap, nearest(race, car, 1, PRESSURE.reach));
  if (gap === Infinity) return;
  const composure = driver.skills.composure - (has('nervous') && leads(race, car) ? TRAIT.nervous.composure : 0);
  let chance = PRESSURE.chance * (1 - gap / PRESSURE.reach) * Math.max(0, 1 + PRESSURE.perComposure * (15 - composure));
  if (has('cautious')) chance *= TRAIT.cautious.mistakes;
  if (has('crash-happy')) chance *= TRAIT['crash-happy'].mistakes;

  const { rng } = race;
  const [makes, off, how] = [rng(), rng(), rng()];
  if (makes >= chance) return;
  const between = ([least, most]: readonly number[]) => least! + how * (most! - least!);
  if (off < PRESSURE.offShare) race.runWide(car, -corner.dir, between(PRESSURE.off), between(PRESSURE.loss));
  else {
    car.mistakeTimer = PRESSURE.seconds;
    car.mistakeDir = -corner.dir;
    car.mistakeLoss = between(PRESSURE.loss);
    car.mistakeWide = 0;
    car.passSide = 0;
  }
  race.event('mistake', [car.idx], car.lap, 'under pressure');
}

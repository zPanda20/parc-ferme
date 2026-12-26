/**
 * Parc Fermé's rules for race-manager-3d-engine: one open-wheel car, driving modes, and the end of
 * the race at the winner's flag. Tyres are in tyres.ts, pit stops in pits.ts, rain in weather.ts, and the ovals with their fuel in
 * ovals.ts. The safety car is still to come.
 *
 * Runs in the simulation, so the engine's rules on determinism hold here: random numbers from
 * `race.rng` only, `dmath` instead of Math.sin and friends, all state in `car.ext`.
 */
import { drawStart, type RaceKnobs, type RulesPlugin } from 'race-manager-3d-engine';
import { DAMAGE_CHANNEL, encodeDamage } from '../../shared/damage';
import { DIVE_CHANNEL, FUEL_CHANNEL, LATER_CHANNEL, MODE_CHANNEL, MODES, PLAN_CHANNEL, STOPS_CHANNEL, TYRE_CHANNEL, WEAR_CHANNEL, type Mode } from '../../shared/race';
import type { Strategy } from '../../shared/strategy';
import { battle, findBattles, newBattling, type Battling } from './battles';
import { driveCar, engineWear, newCar, type CarEntry, type CarState } from './carSetup';
import { onBarrier, onContact } from './contact';
import { damagedSpeed, newDamage, wearDamage, type DamageState } from './damage';
import { driveBySkill, newDriver, wearRate, type DriverState } from './drivers';
import { dragSpins, driveInGravel } from './gravel';
import { handle } from './handling';
import { driveRoundLimping, findLimping, limpingAhead } from './limping';
import { burnFuel, driveOval, keepLines, minding, newFuel, type FuelState } from './ovals';
import { carrySpeed, diveChannel, drive as driveToPass, newOvertaking, orderDive, slipstream, type Overtaking } from './overtaking';
import {
  callPit,
  changePlan,
  comesIn,
  driveInPits,
  enterPits,
  intoGarage,
  leavePits,
  missedStop,
  PIT_BRANCH,
  pitChannels,
  pitLaneOf,
  planRace,
  runPits,
  type PitCar,
  type PitLane,
} from './pits';
import { grass, recovery, runoff } from './runoff';
import { leaveRoom } from './spacing';
import { circuitWear, dragTyres, tyreGrip, wearTyres, type TyreCar } from './tyres';
import type { RaceWeather } from '../../shared/weather';
import { gripOn, runWeather, weatherOf, type WeatherSetup } from './weather';

export interface OpenWheelCar extends DamageState, FuelState {
  mode: Mode;
  car: CarState;
  /** How many times as fast as usual the car, its driver and the circuit wear the tyres. */
  wearing: number;
  driver: DriverState;
  overtaking: Overtaking;
  battle: Battling;
  tyre: TyreCar;
  pit: PitCar;
}

export interface OpenWheelRace {
  /** Null on a track without a pit lane. */
  pits: PitLane | null;
  /** Null in a dry race. */
  weather: RaceWeather | null;
  /** The last weather report, and when the next is due. */
  report: string;
  reportAt: number;
}

const MODE_PACE: Record<Mode, number> = { push: 1.012, balanced: 1, save: 0.985 };

/** Wheelspin at the start is this many times as likely again on a soaked road. */
const WET_WHEELSPIN = 1.5;

const knobs: RaceKnobs = {
  startHold: 3,
  lapVariation: 0.003,
  mistakeRate: 0.01,
  mistakeSpeedLoss: 0.15,
  mistakeSpinShare: 0.05,
  overtakeAttemptPerSecond: 1,
  defendChance: 0.4,
  // Ours is in overtaking.ts.
  slipstream: 0,
  offLinePenaltyInside: 0.04,
  offLinePenaltyOutside: 0.04,
  // Contact is in contact.ts, which measures every touch itself. These four are not used.
  contactSpeedLoss: 0,
  contactMinClosing: -Infinity,
  spinChance: 0,
  contactPunctureChance: 0,
  failureRate: 0.01,
  damageFailureFactor: 0.02,
  reactionBase: 0.18,
  reactionSpread: 0.25,
  launchSpread: 0.1,
  jumpStartChance: 0.003,
  jumpStartPenalty: 5,
  stallChance: 0.004,
  wheelspinChance: 0.08,
  hairpinDrift: 0.12,
};

export const openWheel: RulesPlugin<OpenWheelCar, OpenWheelRace> = {
  id: 'openwheel',
  // Change this whenever the same race would come out differently.
  version: '23',
  vehicle: {
    // The size of assets/cars/open-wheel.glb.
    length: 5,
    width: 2,
    mass: 800,
    wheelbase: 2.92,
    maxSpeed: 88,
    accel: 12,
    downforce: 0.0006,
    followGap: 6.2,
  },
  surfaces: {
    asphalt: {
      grip: 1.5,
      brake: 16,
      accel: 1,
      loose: false,
      slide: 0.03,
      tightSlide: 1,
      mistakes: 1,
      spins: 1,
      outsideLoss: 1,
      insidePass: 0.75,
      spinDrag: 12,
    },
    grass,
  },
  // Hills and banking change speed and grip, not just the picture.
  slopes: true,
  // On a wet road drivers make more mistakes, spin more, and catch slides on the way into corners.
  slip: (setup) => ({ mistakes: 5, spins: 8, wheelspin: 3, drift: { asphalt: 3, grass: 2 }, snaps: (setup as WeatherSetup).weatherPlan ? 0.15 : 0 }),
  // Cars can leave the road, and a spin costs time.
  runoff,
  recovery,
  knobs,
  lapSeconds: 65,
  // A race is called off after this long per lap. Le Mans takes well over the engine's default of 120 s.
  maxLapSeconds: 400,
  channels: [MODE_CHANNEL, DAMAGE_CHANNEL, TYRE_CHANNEL, WEAR_CHANNEL, STOPS_CHANNEL, PLAN_CHANNEL, LATER_CHANNEL, DIVE_CHANNEL, FUEL_CHANNEL],
  branches: PIT_BRANCH,

  createState: ({ track, setup }) => ({ pits: pitLaneOf(track, setup), weather: weatherOf(track, setup), report: '', reportAt: 0 }),

  setupCar: ({ track, setup, entry, rng }) => {
    const { aggression, starts } = entry.driver.ratings;
    const driver = newDriver(entry.driver.ratings);
    const setupOf = (entry as CarEntry).car;
    const own = newCar(setupOf);
    const wearing = wearRate(driver.skills, driver.traits) * engineWear(setupOf?.engine) * circuitWear(track);
    // On a straight only the chassis and the engine count. Better drivers gain in the corners: drivers.ts.
    const ownPace = { asphalt: own.top, grass: 1 };
    const water = weatherOf(track, setup)?.waterAt(0) ?? 0;
    const start = drawStart(knobs, rng, starts, 'normal', 1 + WET_WHEELSPIN * water);
    const plan = planRace(track, setup, entry.calls as Strategy | null, rng, wearing);
    return {
      pace: ownPace,
      grip: gripOn(plan.tyre.compound, water),
      aggression,
      // The engine lets a clean driver leave more room.
      style: driver.traits.includes('cautious') ? 'clean' : 'balanced',
      start,
      ext: { mode: 'balanced', car: own, wearing, driver, overtaking: newOvertaking(ownPace), battle: newBattling(), ...newDamage(), ...newFuel(track, setup.laps), ...plan },
    };
  },

  command(race, car, { type, value }) {
    if (!car) return 'say which car';
    if (type === 'pit') return callPit(race, car, value);
    if (type === 'strategy') return changePlan(race, car, value);
    if (type === 'dive') return orderDive(race, car, value);
    if (type !== 'mode') return 'no such command';
    const mode = MODES.find((m) => m === value);
    if (!mode) return 'no such mode';
    car.ext.mode = mode;
    car.ext.modeSet = true;
    return true;
  },

  beforeTick(race, dt) {
    runWeather(race);
    wearDamage(race, dt);
    dragSpins(race, dt);
    findLimping(race);
    for (const car of race.cars) {
      if (!race.racing(car)) continue;
      wearTyres(race, car, dt);
      burnFuel(race, car, dt);
      minding(race, car);
    }
    runPits(race, dt);
    slipstream(race, dt);
    findBattles(race);
  },

  drive(race, car, target) {
    target.v = damagedSpeed(car, target.v * MODE_PACE[car.ext.mode] * tyreGrip(race, car), race.rules.vehicle.maxSpeed);
    driveCar(race, car, target);
    driveBySkill(race, car, target);
    handle(race, car, target);
    driveToPass(race, car, target);
    battle(race, car, target);
    keepLines(race, car, target);
    carrySpeed(race, car, target);
    driveOval(race, car, target);
    driveRoundLimping(race, car, target);
    // A diving driver doesn't lift for the car they are diving past.
    target.v = leaveRoom(race, car, target.v, car.ext.overtaking.dive?.target);
    driveInPits(race, car, target);
    dragTyres(race, car, target);
    driveInGravel(race, car, target);
  },
  mayPass: (race, car) => !race.onBranch(car) && car.ext.limp === 1 && !limpingAhead(race, car),

  takeBranch: (race, car) => comesIn(race, car),
  onBranchIn: enterPits,
  onBranchOut: leavePits,

  onContact,
  onBarrier,
  afterMove: intoGarage,

  /** Once the winner is home, everyone else finishes the next time they cross the line. */
  isFinished: (race, car) => car.lap >= race.setup.laps || race.cars.some((other) => other.finished),
  onFinish: missedStop,

  channelValues: (race, car) => [MODES.indexOf(car.ext.mode), encodeDamage(car.ext.damage), ...pitChannels(car), diveChannel(race, car), car.ext.fuel ?? -1],
  result: (_race, car) => ({ stops: car.ext.pit.stops }),
};

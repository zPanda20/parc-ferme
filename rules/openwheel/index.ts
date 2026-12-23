/**
 * Parc Fermé's rules for race-manager-3d-engine: one open-wheel car, driving modes, and the end of
 * the race at the winner's flag. Pit stops, tyres, fuel and the safety car are for milestone 2.
 *
 * Runs in the simulation, so the engine's rules on determinism hold here: random numbers from
 * `race.rng` only, `dmath` instead of Math.sin and friends, all state in `car.ext`.
 */
import { drawStart, type RaceKnobs, type RulesPlugin } from 'race-manager-3d-engine';
import { DAMAGE_CHANNEL, encodeDamage, noDamage } from '../../shared/damage';
import { MODE_CHANNEL, MODES, type Mode } from '../../shared/race';
import { grass, recovery, runoff } from './runoff';
import { onContact } from './contact';
import { damagedSpeed, wearDamage, type DamageState } from './damage';
import { drive as driveToPass, newOvertaking, slipstream, type Overtaking } from './overtaking';
import { leaveRoom } from './spacing';

export interface OpenWheelCar extends DamageState {
  mode: Mode;
  overtaking: Overtaking;
}

const MODE_PACE: Record<Mode, number> = { push: 1.012, balanced: 1, save: 0.985 };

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

export const openWheel: RulesPlugin<OpenWheelCar> = {
  id: 'openwheel',
  // Change this whenever the same race would come out differently.
  version: '7',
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
  // Cars can leave the road, and a spin costs time.
  runoff,
  recovery,
  knobs,
  lapSeconds: 65,
  // A race is called off after this long per lap. Le Mans takes well over the engine's default of 120 s.
  maxLapSeconds: 400,
  channels: [MODE_CHANNEL, DAMAGE_CHANNEL],

  setupCar: ({ entry, rng }) => {
    const { pace, aggression, starts } = entry.driver.ratings;
    const ownPace = { asphalt: 1 + (pace - 75) / 1250, grass: 1 };
    return {
      pace: ownPace,
      grip: { asphalt: 1, grass: 1 },
      aggression,
      style: 'balanced',
      start: drawStart(knobs, rng, starts),
      ext: { mode: 'balanced', overtaking: newOvertaking(ownPace), damage: noDamage(), punctureT: 0 },
    };
  },

  command(_race, car, { type, value }) {
    if (type !== 'mode' || !car) return 'no such command';
    const mode = MODES.find((m) => m === value);
    if (!mode) return 'no such mode';
    car.ext.mode = mode;
    return true;
  },

  beforeTick(race, dt) {
    wearDamage(race, dt);
    slipstream(race, dt);
  },

  drive(race, car, target) {
    target.v = damagedSpeed(car, target.v * MODE_PACE[car.ext.mode], race.rules.vehicle.maxSpeed);
    driveToPass(race, car, target);
    // A diving driver doesn't lift for the car they are diving past.
    target.v = leaveRoom(race, car, target.v, car.ext.overtaking.dive?.target);
  },

  onContact,

  /** Once the winner is home, everyone else finishes the next time they cross the line. */
  isFinished: (race, car) => car.lap >= race.setup.laps || race.cars.some((other) => other.finished),

  channelValues: (_race, car) => [MODES.indexOf(car.ext.mode), encodeDamage(car.ext.damage)],
};

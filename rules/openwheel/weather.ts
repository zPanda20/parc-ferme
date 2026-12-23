/**
 * Rain in the rules: how much grip each car's tyres find on a wet road, and what everyone is told
 * about the weather. The weather itself is in shared/weather.ts, the tyres' numbers in tyres.ts.
 */
import type { Car, Race, RaceSetup, SurfaceGrip, Track } from 'race-manager-3d-engine';
import type { Compound } from '../../shared/race';
import { RaceWeather, type WeatherPlan, type WeatherReport } from '../../shared/weather';
import type { OpenWheelCar, OpenWheelRace } from './index';
import lapTimes from './lapTimes.json';
import { waterGrip } from './tyres';

/** The engine passes on what it doesn't know. */
export type WeatherSetup = RaceSetup & { weatherPlan?: WeatherPlan | null };

/** Average speed of a lap where it was never measured (m/s). */
const LAP_SPEED = 58;

/** Grass gets slippery: it loses this share of its grip on soaked ground. */
const GRASS_LOSS = 0.3;
/** Grip follows the water in steps: the engine works out the racing line's speeds for each value once. */
const STEPS = 20;
/** Seconds between reports. */
const REPORT_EVERY = 3;

/** What `npm run lap-times` measured, by circuit. See there for what the numbers mean. */
const MEASURED: Record<string, { lap: number; corners: number; rain: number; pit?: number }> = lapTimes;

/** A circuit nobody has measured yet gets likely numbers. */
export const measuredAt = (track: Track) => MEASURED[track.def.id] ?? { lap: track.lapLength / LAP_SPEED, corners: 0.52, rain: 1.2 };

/** About what a lap takes on a dry road. */
export const lapSecondsOf = (track: Track): number => measuredAt(track).lap;

/** null: a dry race. */
export function weatherOf(track: Track, setup: RaceSetup): RaceWeather | null {
  const { weatherPlan } = setup as WeatherSetup;
  return weatherPlan ? new RaceWeather(weatherPlan, setup.laps, lapSecondsOf(track)) : null;
}

const stepOf = (water: number) => Math.round(water * STEPS) / STEPS;

/** The share of the dry grip that a car on these tyres has. */
export function gripOn(compound: Compound, water: number): SurfaceGrip {
  const step = stepOf(water);
  return { asphalt: waterGrip(compound, step), grass: 1 - GRASS_LOSS * step };
}

/** Before every tick. */
export function runWeather(race: Race<OpenWheelCar, OpenWheelRace>): void {
  const { weather } = race.state;
  if (!weather) {
    if (!race.state.report) tell(race, DRY_REPORT);
    return;
  }
  const water = weather.waterAt(race.t);
  for (const car of race.cars) {
    const grip = gripOn(car.ext.tyre.compound, water);
    if (grip.asphalt !== car.grip.asphalt || grip.grass !== car.grip.grass) race.setGrip(car, grip);
  }
  if (race.t < race.state.reportAt) return;
  race.state.reportAt = race.t + REPORT_EVERY;
  tell(race, weather.report(race.t, Math.max(1, ...race.cars.map((c) => c.lap))));
}

/** Only news. */
function tell(race: Race<OpenWheelCar, OpenWheelRace>, weather: WeatherReport): void {
  const report = JSON.stringify(weather);
  if (report === race.state.report) return;
  race.state.report = report;
  race.event('weather', [], undefined, report);
}

/** A dry race says so once. */
const DRY_REPORT: WeatherReport = { rain: 0, water: 0, forecast: [] };

/** The share of its dry grip a car has here and now. */
export const gripOf = (car: Car): number => car.grip.asphalt ?? 1;

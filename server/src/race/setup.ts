import { Track } from 'race-manager-3d-engine';
import { lapSecondsOf } from '../../../rules/openwheel/weather';
import { TRAIT } from '../../../config/drivers';
import { paceOf } from '../../../shared/drivers';
import type { RaceSetup } from '../../../shared/race';
import { DRY, drawWeather, RaceWeather, type ForecastLap, type Weather, type WeatherPlan } from '../../../shared/weather';
import { createRng } from '../../../shared/rng';
import type { Strategy } from '../../../shared/strategy';
import { trackDef } from '../../../shared/track';
import type { DriverRow, SeasonData } from '../db/roomStore';

/** From the web's own `crypto`, which Node has too: the offline game makes its races in the browser. */
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]!;

/** How quick a driver is over the one lap that counts, out of 100, before luck. */
export const gridPace = ({ skills, traits }: Pick<DriverRow, 'skills' | 'traits'>): number =>
  paceOf(skills) * 5 +
  (traits.includes('hotlapper') ? TRAIT.hotlapper.grid : 0) +
  (traits.includes('bottlejob') ? TRAIT.bottlejob.grid : 0);

/** A race for the whole field. Until there is qualifying, the grid is by pace with some luck. */
export function newRaceSetup(
  season: SeasonData,
  trackId: string,
  laps: number,
  seed = randomSeed(),
  /** The players' plans, by driver id. */
  strategies: ReadonlyMap<string, Strategy> = new Map(),
  weather: WeatherPlan | null = null,
): RaceSetup {
  const rng = createRng(seed);
  const grid = season.drivers
    .map((driver) => ({ driver, score: gridPace(driver) + rng() * 20 }))
    .sort((a, b) => b.score - a.score);
  return {
    seed,
    trackId,
    laps,
    weather,
    entries: grid.map(({ driver: d }) => ({
      driverId: d.id,
      teamId: d.teamId,
      name: d.name,
      code: d.code,
      number: d.number,
      skills: d.skills,
      traits: d.traits,
      ...(strategies.has(d.id) && { strategy: strategies.get(d.id)! }),
    })),
  };
}

export const newWeather = (weather: Weather, seed = randomSeed()): WeatherPlan | null => drawWeather(weather, createRng(seed));

const lapSeconds = new Map<string, number>();
/** What the forecast says before the start of a race, lap by lap. */
export function forecastBefore(plan: WeatherPlan | null, trackId: string, laps: number): ForecastLap[] {
  let seconds = lapSeconds.get(trackId);
  if (seconds === undefined) lapSeconds.set(trackId, (seconds = lapSecondsOf(new Track(trackDef(trackId)))));
  return new RaceWeather(plan ?? DRY, laps, seconds).forecast(0, 1);
}

/** What the clients get: without when it is going to rain, and without the players' plans, which are nobody else's business. */
export const publicSetup = ({ weather: _, ...setup }: RaceSetup): RaceSetup => ({
  ...setup,
  entries: setup.entries.map(({ strategy: _, ...entry }) => entry),
});

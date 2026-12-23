import type { RaceSetup } from '../../../shared/race';
import type { WeatherPlan } from '../../../shared/weather';
import { createRng } from '../../../shared/rng';
import type { Strategy } from '../../../shared/strategy';
import type { SeasonData } from '../db/roomStore';
import { randomSeed } from './weather';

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
    .map((driver) => ({ driver, score: driver.pace + rng() * 20 }))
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
      pace: d.pace,
      consistency: d.consistency,
      ...(strategies.has(d.id) && { strategy: strategies.get(d.id)! }),
    })),
  };
}

/** What the clients get: without when it is going to rain, and without the players' plans, which are nobody else's business. */
export const publicSetup = ({ weather: _, ...setup }: RaceSetup): RaceSetup => ({
  ...setup,
  entries: setup.entries.map(({ strategy: _, ...entry }) => entry),
});

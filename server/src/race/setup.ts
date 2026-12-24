import type { RaceSetup } from '../../../shared/race';
import type { WeatherPlan } from '../../../shared/weather';
import type { Strategy } from '../../../shared/strategy';
import type { SeasonData } from '../db/roomStore';
import { randomSeed } from './weather';

/**
 * A race for the whole field, in the order of `season.drivers`. That is the order in which they go out
 * in qualifying, and qualify() (rules/openwheel/qualifying.ts) makes the grid of it.
 */
export function newRaceSetup(
  season: SeasonData,
  trackId: string,
  laps: number,
  seed = randomSeed(),
  /** The players' plans, by driver id. */
  strategies: ReadonlyMap<string, Strategy> = new Map(),
  weather: WeatherPlan | null = null,
): RaceSetup {
  const cars = new Map(season.teams.map(({ id, chassis, engine }) => [id, { chassis, engine }]));
  return {
    seed,
    trackId,
    laps,
    weather,
    entries: season.drivers.map((d) => ({
      driverId: d.id,
      teamId: d.teamId,
      seat: d.seat,
      name: d.name,
      code: d.code,
      number: d.number,
      skills: d.skills,
      traits: d.traits,
      ...cars.get(d.teamId),
      ...(strategies.has(d.id) && { strategy: strategies.get(d.id)! }),
    })),
  };
}

/** What the clients get: without when it is going to rain, and without the players' plans, which are nobody else's business. */
export const publicSetup = ({ weather: _, ...setup }: RaceSetup): RaceSetup => ({
  ...setup,
  entries: setup.entries.map(({ strategy: _, ...entry }) => entry),
});

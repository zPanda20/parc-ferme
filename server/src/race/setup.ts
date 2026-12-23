import type { RaceSetup } from '../../../shared/race';
import { createRng } from '../../../shared/rng';
import type { Strategy } from '../../../shared/strategy';
import type { SeasonData } from '../db/roomStore';

/** From the web's own `crypto`, which Node has too: the offline game makes its races in the browser. */
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]!;

/** A race for the whole field. Until there is qualifying, the grid is by pace with some luck. */
export function newRaceSetup(
  season: SeasonData,
  trackId: string,
  laps: number,
  seed = randomSeed(),
  /** The players' plans, by driver id. */
  strategies: ReadonlyMap<string, Strategy> = new Map(),
): RaceSetup {
  const rng = createRng(seed);
  const grid = season.drivers
    .map((driver) => ({ driver, score: driver.pace + rng() * 20 }))
    .sort((a, b) => b.score - a.score);
  return {
    seed,
    trackId,
    laps,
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

/** What the clients get: without the players' plans, which are nobody else's business. */
export const publicSetup = (setup: RaceSetup): RaceSetup => ({
  ...setup,
  entries: setup.entries.map(({ strategy: _, ...entry }) => entry),
});

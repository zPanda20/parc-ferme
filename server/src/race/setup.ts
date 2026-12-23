import type { RaceSetup } from '../../../shared/race';
import { createRng } from '../../../shared/rng';
import type { SeasonData } from '../db/roomStore';

/** From the web's own `crypto`, which Node has too: the offline game makes its races in the browser. */
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]!;

/** A race for the whole field. Until there is qualifying, the grid is by pace with some luck. */
export function newRaceSetup(season: SeasonData, trackId: string, laps: number, seed = randomSeed()): RaceSetup {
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
    })),
  };
}

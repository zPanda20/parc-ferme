import { randomInt } from 'node:crypto';
import type { RaceSetup } from '../../../shared/race';
import { createRng } from '../../../shared/rng';
import type { SeasonData } from '../db/roomStore';

/** A race for the whole field. Until there is qualifying, the grid is by pace with some luck. */
export function newRaceSetup(season: SeasonData, trackId: string, laps: number, seed = randomInt(2 ** 32)): RaceSetup {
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

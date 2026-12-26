import { Track } from 'race-manager-3d-engine';
import type { CarType } from '../../../shared/carSetup';
import { gridGain } from '../../../rules/openwheel/carSetup';
import { trackDef } from '../../../shared/track';
import { TRAIT } from '../../../config/drivers';
import { paceOf } from '../../../shared/drivers';
import type { RaceSetup } from '../../../shared/race';
import type { WeatherPlan } from '../../../shared/weather';
import { createRng } from '../../../shared/rng';
import type { Strategy } from '../../../shared/strategy';
import type { DriverRow, SeasonData } from '../db/roomStore';
import { randomSeed } from './weather';

/** How quick a driver is over the one lap that counts, out of 100, before luck. */
export const gridPace = ({ skills, traits }: Pick<DriverRow, 'skills' | 'traits'>): number =>
  paceOf(skills) * 5 +
  (traits.includes('hotlapper') ? TRAIT.hotlapper.grid : 0) +
  (traits.includes('bottlejob') ? TRAIT.bottlejob.grid : 0);

/** A race for the whole field. Until there is qualifying, the grid is by pace, the driver's and the car's, with some luck. */
export function newRaceSetup(
  season: SeasonData,
  trackId: string,
  laps: number,
  seed = randomSeed(),
  /** The players' plans, by driver id. */
  strategies: ReadonlyMap<string, Strategy> = new Map(),
  weather: WeatherPlan | null = null,
  cars: CarType = 'open-wheel',
): RaceSetup {
  const rng = createRng(seed);
  const track = new Track(trackDef(trackId));
  // Stock cars are all the same.
  const setups = new Map(cars === 'stock' ? [] : season.teams.map(({ id, chassis, engine }) => [id, { chassis, engine }]));
  const grid = season.drivers
    .map((driver) => ({ driver, score: gridPace(driver) + gridGain(setups.get(driver.teamId), track) + rng() * 20 }))
    .sort((a, b) => b.score - a.score);
  return {
    seed,
    trackId,
    laps,
    weather,
    ...(cars !== 'open-wheel' && { cars }),
    entries: grid.map(({ driver: d }) => ({
      driverId: d.id,
      teamId: d.teamId,
      seat: d.seat,
      name: d.name,
      code: d.code,
      number: d.number,
      skills: d.skills,
      traits: d.traits,
      ...setups.get(d.teamId),
      ...(strategies.has(d.id) && { strategy: strategies.get(d.id)! }),
    })),
  };
}

/** What the clients get: without when it is going to rain, and without the players' plans, which are nobody else's business. */
export const publicSetup = ({ weather: _, ...setup }: RaceSetup): RaceSetup => ({
  ...setup,
  entries: setup.entries.map(({ strategy: _, ...entry }) => entry),
});

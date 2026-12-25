import { createRace, createRaceContext, initPhysics, step, Track, type RaceContext } from 'race-manager-3d-engine';
import { beforeAll, expect, test } from 'vitest';
import { openWheel, type OpenWheelCar, type OpenWheelRace } from '../rules/openwheel';
import { bestStrategies } from '../rules/openwheel/pits';
import type { Compound } from '../shared/race';
import { REAL_TRACKS, trackDef } from '../shared/track';

let street: RaceContext;
let oval: RaceContext;
beforeAll(async () => {
  await initPhysics();
  street = createRaceContext(new Track(trackDef('norisring')), openWheel);
  oval = createRaceContext(new Track(trackDef('indianapolis-oval')), openWheel);
}, 180_000);

const ratings = { pace: 75, racecraft: 75, aggression: 60, consistency: 100, starts: 75 };

/** The best of two flying laps for one car alone, on tyres that stay as worn as this (s). */
function lapOn(context: RaceContext, compound: Compound, wear: number): number {
  const entries = [{ driver: { id: 'a', team: 'a', name: 'A', code: 'A', number: 1, ratings }, calls: { start: compound, stops: [] } }];
  const race = createRace<OpenWheelCar, OpenWheelRace>(context, { seed: 2, laps: 4, entries }, { frames: 'none' });
  const car = race.cars[0]!;
  let [lap, since, best] = [0, 0, Infinity];
  while (!car.finished) {
    car.ext.tyre.wear = wear;
    step(race);
    if (car.lap === lap) continue;
    if (lap > 1) best = Math.min(best, race.t - since);
    [lap, since] = [car.lap, race.t];
  }
  return best;
}

test('the choice of tyres shows in the lap time, and so does wear', () => {
  const [soft, medium, hard] = (['soft', 'medium', 'hard'] as const).map((c) => lapOn(street, c, 0));
  expect(medium! - soft!).toBeGreaterThan(0.1);
  expect(hard! - medium!).toBeGreaterThan(0.1);
  expect(lapOn(street, 'medium', 1) - medium!).toBeGreaterThan(1);
}, 60_000);

test('on a big oval any new tyre is nearly flat out, and a worn one is not', () => {
  const [soft, hard, medium, worn] = [lapOn(oval, 'soft', 0), lapOn(oval, 'hard', 0), lapOn(oval, 'medium', 0), lapOn(oval, 'medium', 1)];
  expect(hard - soft).toBeGreaterThan(0.08);
  expect(hard - soft).toBeLessThan(0.4);
  expect(lapOn(oval, 'medium', 0.3) - medium).toBeLessThan(0.3);
  expect(worn - medium).toBeGreaterThan(0.8);
}, 60_000);

test('no starting tyre is the best on every circuit', () => {
  for (const laps of [8, 10]) {
    const starts = REAL_TRACKS.filter((id) => !id.endsWith('-oval')).map((id) => bestStrategies(new Track(trackDef(id)), laps, 1)[0]!.start);
    expect(new Set(starts).size, `${laps} laps`).toBeGreaterThan(1);
  }
});

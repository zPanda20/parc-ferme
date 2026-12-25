import { createRace, createRaceContext, initPhysics, step, Track, type RaceContext } from 'race-manager-3d-engine';
import { beforeAll, expect, test } from 'vitest';
import { FUEL } from '../config/ovals';
import { openWheel, type OpenWheelCar, type OpenWheelRace } from '../rules/openwheel';
import { fuelFor, isOval, range } from '../rules/openwheel/ovals';
import { bestStrategies } from '../rules/openwheel/pits';
import type { Compound, Mode } from '../shared/race';
import type { PlannedStop } from '../shared/strategy';
import { REAL_TRACKS, trackDef } from '../shared/track';

let oval: RaceContext;
let street: RaceContext;
beforeAll(async () => {
  await initPhysics();
  oval = createRaceContext(new Track(trackDef('indianapolis-oval')), openWheel);
  street = createRaceContext(new Track(trackDef('norisring')), openWheel);
}, 180_000);

const ratings = { pace: 75, racecraft: 75, aggression: 60, consistency: 100, starts: 75 };

/** One car alone. `each` sees it after every tick. */
function drive(
  context: RaceContext,
  laps: number,
  { mode, stops = [], start = 'hard' }: { mode?: Mode; stops?: PlannedStop[]; start?: Compound } = {},
  each: (car: ReturnType<typeof createRace<OpenWheelCar, OpenWheelRace>>['cars'][number]) => void = () => {},
) {
  const entries = [{ driver: { id: 'a', team: 'a', name: 'A', code: 'A', number: 1, ratings }, calls: { start, stops } }];
  const race = createRace<OpenWheelCar, OpenWheelRace>(context, { seed: 2, laps, entries }, { frames: 'none' });
  const car = race.cars[0]!;
  let first = true;
  while (!race.finished) {
    step(race, first && mode ? [{ tick: 1, car: 0, type: 'mode', value: mode }] : []);
    first = false;
    each(car);
  }
  return car;
}

test('only a lap that is all oval counts as one', () => {
  const ovals = REAL_TRACKS.filter((id) => isOval(new Track(trackDef(id))));
  expect(ovals).toContain('daytona-oval');
  expect(ovals).toContain('indianapolis-oval');
  expect(ovals.every((id) => id.endsWith('-oval'))).toBe(true);
});

test('there is fuel to mind on an oval, and nowhere else', () => {
  let least = Infinity;
  drive(oval, 3, {}, (car) => (least = Math.min(least, car.ext.fuel!)));
  expect(least).toBeGreaterThan(0);
  expect(least).toBeLessThan(1);
  expect(drive(street, 2).ext.fuel).toBeNull();
}, 60_000);

test('pushing burns more fuel, and saving less', () => {
  const left = (['save', 'balanced', 'push'] as const).map((mode) => {
    let fuel = 0;
    drive(oval, 4, { mode }, (car) => {
      if (car.lap <= 3) fuel = car.ext.fuel!;
    });
    return fuelFor(4) - fuel;
  });
  expect(left[0]! / left[1]!).toBeCloseTo(FUEL.modes.save, 1);
  expect(left[2]! / left[1]!).toBeCloseTo(FUEL.modes.push, 1);
}, 60_000);

test('a stint that is too long for the tank ends early, and the car is filled up', () => {
  let [emptiest, stops, stopLap] = [Infinity, 0, 0];
  const car = drive(oval, 18, { mode: 'push', stops: [{ lap: 16, tyre: 'medium' }] }, ({ ext, lap }) => {
    emptiest = Math.min(emptiest, ext.fuel!);
    if (ext.pit.stops > stops) [stops, stopLap] = [ext.pit.stops, lap];
  });
  expect(car.ext.pit.stops).toBeGreaterThan(0);
  expect(emptiest).toBeGreaterThan(0);
  expect(stopLap).toBeLessThan(12);
}, 60_000);

test('the longest race without a required stop can be done on one tank', () => {
  expect(range(oval.track)).toBeGreaterThanOrEqual(11);
  expect(drive(oval, 11, { mode: 'balanced' }).ext.pit.stops).toBe(0);
}, 60_000);

test('no suggested plan has a stint that the fuel does not last', () => {
  for (const laps of [12, 16, 20])
    for (const { stops } of bestStrategies(oval.track, laps, 3)) {
      const ends = [0, ...stops.map((s) => s.lap), laps];
      expect(Math.max(...ends.slice(1).map((lap, i) => lap - ends[i]!))).toBeLessThanOrEqual(range(oval.track));
    }
});

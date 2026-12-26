import { bankAt, createRace, createRaceContext, initPhysics, step, Track, type RaceContext } from 'race-manager-3d-engine';
import { beforeAll, expect, test } from 'vitest';
import { FUEL } from '../config/ovals';
import { openWheel, type OpenWheelCar, type OpenWheelRace } from '../rules/openwheel';
import { fuelFor, isOval, range } from '../rules/openwheel/ovals';
import { bestStrategies } from '../rules/openwheel/pits';
import { F, type Compound, type Mode } from '../shared/race';
import type { PlannedStop } from '../shared/strategy';
import { racingField } from '../server/src/db/roomStore';
import { newSeason } from '../server/src/offline/offlineGame';
import { newRaceSetup } from '../server/src/race/setup';
import { sim } from '../server/src/sim';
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

test('Homestead gets steeper towards the wall, and a car up there carries more speed through the turns', () => {
  const homestead = createRaceContext(new Track(trackDef('homestead-oval')), openWheel);
  const line = homestead.lines.main!;
  const { slopes } = line;
  const all = Array.from(slopes!.bank, Math.abs);
  const middle = all.indexOf(Math.max(...all));
  const tilt = (d: number) => (Math.atan(-bankAt(slopes!, middle, d)) * 180) / Math.PI;
  expect(tilt(-5)).toBeCloseTo(18, 0);
  expect(tilt(0)).toBeCloseTo(19, 0);
  expect(tilt(5)).toBeCloseTo(20, 0);

  /** The slowest it goes on the third lap, all of it `d` metres right of the middle. */
  const slowest = (d: number) => {
    let least = Infinity;
    drive({ ...homestead, rules: { ...openWheel, drive: (race, car, target) => {
      if (car.lap >= 2) Object.assign(target, { d, follow: false });
      openWheel.drive!(race, car, target);
    } } as typeof openWheel }, 3, {}, (car) => {
      if (car.lap === 3 && !car.finished) least = Math.min(least, car.v);
    });
    return least;
  };
  const speeds = [-5, -2.5, 0, 2.5, 5].map(slowest);
  // Also between two lanes, and never by a jump.
  for (let i = 1; i < speeds.length; i++) {
    expect(speeds[i]! - speeds[i - 1]!).toBeGreaterThan(0.1);
    expect(speeds[i]! - speeds[i - 1]!).toBeLessThan(1.5);
  }
}, 120_000);

test('Bristol gets steeper towards the wall, and the field races in two lanes down low and one by the wall', async () => {
  const id = 'bristol-oval';
  const { slopes, path } = createRaceContext(new Track(trackDef(id)), openWheel).lines.main!;
  const all = Array.from(slopes!.bank, Math.abs);
  const middle = all.indexOf(Math.max(...all));
  const [inside, outside] = [-3, 3].map((d) => (Math.atan(-bankAt(slopes!, middle, d)) * 180) / Math.PI);
  expect(outside! - inside!).toBeGreaterThan(2);

  await sim.prepare(id);
  const race = await sim.create(newRaceSetup(racingField(newSeason()), id, 10, 1));
  const { carCount, stride } = race.info;
  const frame = new Float32Array(carCount * stride);
  const up: number[] = [];
  while (!race.finished) {
    race.step([]);
    if (race.tick % 30) continue;
    race.writeFrame(frame);
    for (let at = 0; at < frame.length; at += stride) {
      const { s, lateral } = path.project(frame[at + F.x]!, frame[at + F.z]!);
      const half = path.halfAt(s);
      // Racing, on the road, in a turn.
      if (frame[at + F.lap]! > 1 && frame[at + F.speed]! > 40 && Math.abs(lateral) < half && path.ks[path.indexAt(s)]! < -0.01) up.push((lateral + half) / (2 * half));
    }
  }
  race.dispose();
  expect(up.length).toBeGreaterThan(500);
  const share = (from: number, to: number) => up.filter((u) => u >= from && u < to).length / up.length;
  // Most are down low, and not all in one line.
  expect(share(0, 0.55)).toBeGreaterThan(0.6);
  expect(share(0.25, 0.55)).toBeGreaterThan(0.1);
  // Some are by the wall, and hardly anyone in between.
  expect(share(0.77, 1)).toBeGreaterThan(0.08);
  expect(share(0.55, 0.77)).toBeLessThan(0.1);
}, 120_000);

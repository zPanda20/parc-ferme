import { createRace, createRaceContext, initPhysics, step, Track, type Race, type RaceContext } from 'race-manager-3d-engine';
import { beforeAll, expect, test } from 'vitest';
import { DIVE_BOMB, SLIPSTREAM } from '../config/overtaking';
import { openWheel, type OpenWheelCar } from '../rules/openwheel';
import { diveChannel, slipstream } from '../rules/openwheel/overtaking';
import { MODES, type Mode } from '../shared/race';
import { trackDef } from '../shared/track';

let context: RaceContext;
beforeAll(async () => {
  await initPhysics();
  context = createRaceContext(new Track(trackDef('test-circuit')), openWheel);
}, 60_000);

function newRace(cars: number, seed = 5): Race<OpenWheelCar> {
  const ratings = { pace: 75, racecraft: 75, aggression: 60, consistency: 75, starts: 75 };
  const entries = Array.from({ length: cars }, (_, i) => ({
    driver: { id: `d${i}`, team: 't', name: `D${i}`, code: `D${i}`, number: i, ratings },
    calls: null,
  }));
  return createRace(context, { seed, laps: 3, entries }, { frames: 'none' }) as Race<OpenWheelCar>;
}

/** The tow of a car this far behind another, on a straight. */
function towAt(gap: number, speed: number, across = 0, change: (race: Race<OpenWheelCar>) => void = () => undefined): number {
  const race = newRace(2);
  const line = race.line(Object.assign(race.cars[0]!, { path: 'main' }));
  const straight = line.k.findIndex((k) => Math.abs(k) < 1 / 1000);
  race.cars.forEach((car, i) => {
    const ahead = i === 0 ? gap : 0;
    Object.assign(car, { path: 'main', i: straight, v: speed, tx: 0, tz: 1, x: i === 0 ? across : 0, z: ahead });
  });
  change(race);
  slipstream(race, 1 / 60);
  const [, car] = race.cars;
  expect(car!.pace.asphalt).toBeCloseTo(car!.ext.overtaking.pace.asphalt! * (1 + car!.ext.overtaking.tow), 12);
  return car!.ext.overtaking.tow;
}

test('the slipstream is stronger at higher speeds and closer behind', () => {
  const { maxSpeed } = openWheel.vehicle;
  expect(towAt(5, maxSpeed)).toBeCloseTo(SLIPSTREAM.strength, 6);
  expect(towAt(15, 80)).toBeGreaterThan(towAt(15, 60));
  expect(towAt(15, 60)).toBeGreaterThan(towAt(15, 30));
  expect(towAt(15, 80)).toBeGreaterThan(towAt(40, 80));
  expect(towAt(SLIPSTREAM.reach + 10, 80)).toBe(0);
  expect(towAt(15, 80, SLIPSTREAM.width + 0.1)).toBe(0);
  expect(towAt(-15, 80)).toBe(0);
});

test('no tow in the pit lane, or behind a car that is there', () => {
  for (const i of [0, 1]) expect(towAt(15, 80, 0, (race) => void (race.cars[i]!.path = 'pit'))).toBe(0);
});

test('drivers dive, and some dives work and some go wrong, but nobody dives while saving the car', () => {
  const run = (mode: Mode) => {
    const counts = { dives: 0, wrong: 0, off: 0 };
    for (const seed of [1, 2, 3, 4]) {
      const race = newRace(16, seed);
      const orders = race.cars.map((car) => ({ type: 'mode', value: mode, car: car.idx }));
      expect(MODES).toContain(mode);
      let events = step(race, orders).events;
      while (!race.finished) events = events.concat(step(race).events);
      counts.dives += events.filter((e) => e.type === 'dive').length;
      counts.wrong += events.filter((e) => e.note === 'dive bomb').length;
      const wide = events.filter((e) => e.type === 'mistake' && e.note === 'dive bomb');
      counts.off += wide.filter((m) => events.some((e) => e.type === 'off' && e.cars[0] === m.cars[0] && e.t > m.t && e.t < m.t + 8)).length;
    }
    return counts;
  };
  const { dives, wrong, off } = run('push');
  expect(DIVE_BOMB.modes.save).toBe(0);
  expect(wrong).toBeGreaterThan(0);
  expect(dives).toBeGreaterThan(wrong);
  expect(off).toBeGreaterThan(0);
  expect(run('save')).toEqual({ dives: 0, wrong: 0, off: 0 });
});

test('a driver dives when told to, even in a mode that never does, and not when it is called off', () => {
  const run = (orders: ('next' | 'cancel')[]) => {
    const race = newRace(16);
    const all = (type: string, value: string) => race.cars.map(({ idx }) => ({ type, value, car: idx }));
    step(race, all('mode', 'save'));
    while (race.t < 40) step(race);
    // A car that limps to the pits doesn't take the order, the others do.
    const limping = race.cars.filter((car) => car.ext.limp < 1).map((car) => car.idx);
    for (const order of orders) {
      const { rejected } = step(race, all('dive', order));
      expect(rejected.map((r) => r.command.car)).toEqual(order === 'next' ? limping : []);
    }
    const states = new Set<number>();
    const dives: { cars: number[]; t: number }[] = [];
    while (race.t < 100) {
      dives.push(...step(race).events.filter((e) => e.type === 'dive'));
      for (const car of race.cars) states.add(diveChannel(race, car));
    }
    return { dives, states: [...states].sort() };
  };
  const { dives, states } = run(['next']);
  expect(dives.length).toBeGreaterThan(3);
  // One order, one dive, and none after it has run out.
  expect(new Set(dives.map((d) => d.cars[0])).size).toBe(dives.length);
  expect(Math.max(...dives.map((d) => d.t))).toBeLessThan(40.1 + DIVE_BOMB.orderLasts);
  expect(states).toEqual([0, 1, 2]);
  expect(run(['next', 'cancel'])).toEqual({ dives: [], states: [0] });
  expect(run([])).toEqual({ dives: [], states: [0] });
});

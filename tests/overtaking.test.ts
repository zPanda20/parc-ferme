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

function newRace(cars: number, seed = 5, on = context, laps = 3): Race<OpenWheelCar> {
  const ratings = { pace: 75, racecraft: 75, aggression: 60, consistency: 75, starts: 75 };
  const entries = Array.from({ length: cars }, (_, i) => ({
    driver: { id: `d${i}`, team: 't', name: `D${i}`, code: `D${i}`, number: i, ratings },
    calls: null,
  }));
  return createRace(on, { seed, laps, entries }, { frames: 'none' }) as Race<OpenWheelCar>;
}

/** The tow of a car this many seconds behind another, nose to tail, on a straight. The car ahead goes at `speed`. */
function towAt(behind: number, speed: number, across = 0, change: (race: Race<OpenWheelCar>) => void = () => undefined): number {
  const race = newRace(2);
  const own = 70;
  const line = race.line(Object.assign(race.cars[0]!, { path: 'main' }));
  const straight = line.k.findIndex((k) => Math.abs(k) < 1 / 1000);
  const s = line.path.ss[straight]!;
  const [first, second] = race.cars;
  Object.assign(first!, { path: 'main', v: speed, s: (s + behind * own + openWheel.vehicle.length + line.path.length) % line.path.length, d: across });
  Object.assign(second!, { path: 'main', v: own, s, i: straight, d: 0 });
  change(race);
  slipstream(race, 1 / 60);
  expect(second!.pace.asphalt).toBeCloseTo(second!.ext.overtaking.pace.asphalt! * (1 + second!.ext.overtaking.tow), 12);
  return second!.ext.overtaking.tow;
}

test('the slipstream is stronger behind a faster car, fades with the gap, steeply after a second, and ends at two', () => {
  const { maxSpeed } = openWheel.vehicle;
  const { strength, atKnee, width } = SLIPSTREAM;
  expect(SLIPSTREAM).toMatchObject({ knee: 1, reach: 2 });
  expect(towAt(0, maxSpeed)).toBeCloseTo(strength, 6);
  expect(towAt(0.3, 80)).toBeGreaterThan(towAt(0.3, 60));
  expect(towAt(0.3, 60)).toBeGreaterThan(towAt(0.3, 30));
  const tows = [0, 0.5, 1, 1.5, 1.9].map((behind) => towAt(behind, maxSpeed));
  expect(tows).toEqual([...tows].sort((a, b) => b - a));
  expect(tows[2]).toBeCloseTo(strength * atKnee, 6);
  expect(tows[2]! - tows[3]!).toBeGreaterThan(tows[1]! - tows[2]!);
  expect(tows[4]).toBeGreaterThan(0);
  expect(towAt(2, maxSpeed)).toBeCloseTo(0, 9);
  expect(towAt(2.1, maxSpeed)).toBe(0);
  expect(towAt(0.3, 80, width + 0.1)).toBe(0);
  expect(towAt(-0.5, 80)).toBe(0);
});

test('no tow in the pit lane, or behind a car that is there', () => {
  for (const i of [0, 1]) expect(towAt(0.3, 80, 0, (race) => void (race.cars[i]!.path = 'pit'))).toBe(0);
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

test('a diving car brakes later, but never speeds up once it is time to brake', () => {
  let dives = 0;
  let later = 0;
  for (const seed of [1, 2, 3]) {
    const race = newRace(16, seed);
    step(race, race.cars.map((car) => ({ type: 'mode', value: 'push', car: car.idx })));
    const slowest = new Map<number, number>();
    while (!race.finished) {
      const hit = new Set(step(race).events.filter((e) => e.type === 'contact').flatMap((e) => e.cars));
      for (const car of race.cars) {
        const { dive } = car.ext.overtaking;
        const line = race.line(car);
        // A knock from behind may push it.
        if (!dive || hit.has(car.idx) || car.s < line.path.ss[dive.brake]! || car.s > line.path.ss[dive.apex]!) {
          slowest.delete(car.idx);
          continue;
        }
        const before = slowest.get(car.idx);
        if (before === undefined) dives++;
        else expect(car.v).toBeLessThan(before + 0.5);
        slowest.set(car.idx, Math.min(before ?? Infinity, car.v));
        if (car.v > line.vCap[car.i]! * 1.05) later++;
      }
    }
  }
  expect(dives).toBeGreaterThan(5);
  expect(later).toBeGreaterThan(0);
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

test('on an oval, two equal cars slingshot past each other and swap the lead', () => {
  const oval = createRaceContext(new Track(trackDef('indianapolis-oval')), openWheel);
  const seeds = [1, 2, 3];
  let swaps = 0;
  for (const seed of seeds) {
    const race = newRace(2, seed, oval, 10);
    let leader = -1;
    while (!race.finished) {
      step(race);
      if (race.t < race.startTime + 20) continue;
      const [a, b] = race.cars;
      const lead = a!.progress - b!.progress;
      // Properly past, not ahead by a nose.
      if (Math.abs(lead) < 3) continue;
      const now = lead > 0 ? 0 : 1;
      if (leader >= 0 && now !== leader) swaps++;
      leader = now;
    }
  }
  expect(swaps / seeds.length).toBeGreaterThan(3);
}, 120_000);

import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRace, createRaceContext, initPhysics, raceResults, step, Track, type Command, type RaceContext, type RaceEvent } from 'race-manager-3d-engine';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { openWheel, type OpenWheelCar, type OpenWheelRace } from '../rules/openwheel';
import { breakPart } from '../rules/openwheel/damage';
import lapTimes from '../rules/openwheel/lapTimes.json';
import { bestStrategies, outlook } from '../rules/openwheel/pits';
import { circuitWear } from '../rules/openwheel/tyres';
import { addStop, canAdd, moveStop, stopsAhead, waterFrom } from '../client/src/strategy/plans';
import { startServer, type RunningServer } from '../server/src/app';
import type { WeatherSetup } from '../rules/openwheel/weather';
import { LAPS_WITHOUT_STOP, LATER_CHANNEL, type Compound } from '../shared/race';
import { MAX_STOPS, strategyProblem, type PlannedStop, type Strategy } from '../shared/strategy';
import { DEFAULT_TRACK, REAL_TRACKS, trackDef } from '../shared/track';
import { TestClient } from './helpers';

let street: RaceContext;
let server: RunningServer;
beforeAll(async () => {
  await initPhysics();
  street = createRaceContext(new Track(trackDef('norisring')), openWheel);
  const dir = mkdtempSync(join(tmpdir(), 'parc-ferme-'));
  server = await startServer({ port: 0, clientDir: dir, dbPath: join(dir, 'test.sqlite') });
}, 120_000);
afterAll(() => server.close());

/** Four cars in two teams. `plans`: by car, the others are left to their crews. */
function newRace(laps: number, plans: Record<number, Strategy>) {
  const entries = Array.from({ length: 4 }, (_, i) => ({
    driver: {
      id: `d${i}`,
      team: `t${Math.floor(i / 2)}`,
      name: `D${i}`,
      code: `D${i}`,
      number: i,
      ratings: { pace: 80 - i, racecraft: 75, aggression: 60, consistency: 75, starts: 75 },
    },
    calls: plans[i] ?? null,
  }));
  return createRace<OpenWheelCar, OpenWheelRace>(street, { seed: 5, laps, entries }, { frames: 'none' });
}
type TestRace = ReturnType<typeof newRace>;

/** Steps the race until it ends or `until` says so. Gives the stops each car made: [lap, tyre]. */
function run(race: TestRace, until: () => boolean = () => false, commands: Command[] = []) {
  const events: RaceEvent[] = [];
  while (!race.finished && !until()) events.push(...step(race, commands.splice(0)).events);
  const of = (type: string, car: number) => events.filter((e) => e.type === type && e.cars[0] === car);
  return (car: number) => of('pit-stop', car).map((e, i) => [of('pit-in', car)[i]!.value, e.note]);
}

const twoStops: Strategy = { start: 'soft', stops: [{ lap: 2, tyre: 'hard' }, { lap: 5, tyre: 'soft' }] };

test('a car starts on the tyres its player chose and stops when they planned', () => {
  // Softs for 7 laps and then hards for one: no crew would do that.
  const odd: Strategy = { start: 'hard', stops: [{ lap: 7, tyre: 'soft' }] };
  const race = newRace(8, { 0: twoStops, 2: odd });
  expect(race.cars.map((c) => c.ext.tyre.compound)).toMatchObject({ 0: 'soft', 2: 'hard' });
  const stops = run(race);
  expect(stops(0)).toEqual([[2, 'hard'], [5, 'soft']]);
  expect(stops(2)).toEqual([[7, 'soft']]);
}, 60_000);

test('a plan changes nothing about how the other cars start', () => {
  const start = (race: TestRace) => race.cars.slice(1).map((c) => [c.ext.tyre, c.ext.pit, c.pace]);
  expect(start(newRace(12, { 0: twoStops }))).toEqual(start(newRace(12, {})));
});

test('teammates planned for the same lap both come in', () => {
  const plan: Strategy = { start: 'medium', stops: [{ lap: 3, tyre: 'medium' }] };
  const stops = run(newRace(5, { 0: plan, 1: plan }));
  expect([stops(0), stops(1)]).toEqual([[[3, 'medium']], [[3, 'medium']]]);
}, 60_000);

test('a call during the race replaces the next stop, and the ones after it stay', () => {
  const race = newRace(8, { 0: { start: 'medium', stops: [{ lap: 4, tyre: 'hard' }, { lap: 6, tyre: 'soft' }] } });
  const car = race.cars[0]!;
  run(race, () => car.lap === 2 && car.s > 300);
  const stops = run(race, undefined, [{ car: 0, type: 'pit', value: 'medium' }]);
  expect(stops(0)).toEqual([[2, 'medium'], [6, 'soft']]);
}, 60_000);

test('after an accident the crew takes over', () => {
  const race = newRace(8, { 0: { start: 'hard', stops: [{ lap: 7, tyre: 'soft' }] } });
  const car = race.cars[0]!;
  run(race, () => car.lap === 1 && car.s > 300);
  breakPart(race, car, 'tyreFL', 2);
  run(race, () => car.ext.pit.stops === 1 || car.lap === 4);
  expect(car.ext.pit.stops).toBe(1);
  expect(car.ext.pit.later).toBeNull();
}, 60_000);

test('a plan must fit the race', () => {
  const plan = (...laps: number[]): Strategy => ({ start: 'soft', stops: laps.map((lap) => ({ lap, tyre: 'hard' })) });
  const long = LAPS_WITHOUT_STOP + 1;
  expect(strategyProblem(plan(1, long - 1), 'monza', long)).toBeNull();
  expect(strategyProblem(plan(), 'monza', long - 1)).toBeNull();
  expect(strategyProblem(plan(), 'monza', long)).toBe('stop-required');
  for (const laps of [[0], [long], [5, 5], [6, 5]]) expect(strategyProblem(plan(...laps), 'monza', long)).toBe('laps');
  expect(strategyProblem(plan(1, 2, 3, 4, 5, 6), 'monza', long)).toBe('too-many-stops');
  expect(strategyProblem(plan(), DEFAULT_TRACK, long)).toBeNull();
  expect(strategyProblem(plan(3), DEFAULT_TRACK, long)).toBe('no-pit-lane');
});

const fresh = (tyre: Strategy['start']) => ({ lap: 0, tyre, wear: 0, mode: 'balanced' as const });

test('the suggested plans fit the race on every circuit, best first', () => {
  for (const id of [DEFAULT_TRACK, ...REAL_TRACKS]) {
    const track = new Track(trackDef(id));
    for (const laps of [1, 5, LAPS_WITHOUT_STOP + 1, 20]) {
      const best = bestStrategies(track, laps, 3);
      expect(best.map((plan) => strategyProblem(plan, id, laps))).toEqual([null, null, null]);
      const times = best.map(({ start, stops }) => outlook(track, laps, fresh(start), stops).time);
      times.forEach((time, i) => expect(time).toBeGreaterThan((times[i - 1] ?? 0) - 1e-6));
    }
  }
});

test('the outlook says how worn the tyres get, and when else a stop would do', () => {
  const track = new Track(trackDef('monza'));
  const plan = (lap: number) => outlook(track, 14, fresh('soft'), [{ lap, tyre: 'soft' }]);
  const { time, wear, windows } = plan(7);
  expect(wear).toHaveLength(2);
  // A soft lasts 7 laps on an average circuit.
  for (const worn of wear) expect(worn).toBeCloseTo(circuitWear(track));
  expect(windows[0]!.from).toBeLessThan(7);
  expect(windows[0]!.to).toBeGreaterThan(7);
  expect(windows[0]!.to).toBeLessThan(13);
  expect(plan(13).time).toBeGreaterThan(time + 5);
  // Half way, with tyres as worn as they should be, only the rest is left.
  const later = outlook(track, 14, { lap: 3.5, tyre: 'soft', wear: 0.5, mode: 'balanced' }, [{ lap: 7, tyre: 'soft' }]);
  expect(later.wear[0]).toBeCloseTo(0.5 + 0.5 * circuitWear(track));
  expect(later.time).toBeLessThan(time * 0.8);
  const pushing = outlook(track, 14, { ...fresh('soft'), mode: 'push' }, [{ lap: 7, tyre: 'soft' }]);
  expect(pushing.wear[0]).toBeCloseTo(1.35 * circuitWear(track));
});

test('the estimate and the wear are close to what a car alone on the road really does', async () => {
  const once = (mode: string, stops: PlannedStop[], seed: number) => {
    const race = createRace<OpenWheelCar, OpenWheelRace>(
      street,
      {
        seed,
        laps: 14,
        entries: [
          {
            driver: { id: 'a', team: 'a', name: 'A', code: 'A', number: 1, ratings: { pace: 77, racecraft: 75, aggression: 60, consistency: 77, starts: 75 } },
            calls: { start: 'medium', stops } satisfies Strategy,
          },
        ],
      },
      { frames: 'none' },
    );
    const car = race.cars[0]!;
    let commands: Command[] = [{ car: 0, type: 'mode', value: mode }];
    let worn = 0;
    while (!race.finished) {
      step(race, commands);
      commands = [];
      if (car.lap === 7 && car.path === 'main') worn = car.ext.tyre.wear;
    }
    return { worn, time: raceResults(race)[0]!.totalTime! };
  };
  // The mean of a few races: one mistake of the driver costs seconds.
  const start = (mode: string, stops: PlannedStop[]) => {
    const runs = [1, 2, 3, 4].map((seed) => once(mode, stops, seed));
    const mean = (of: 'worn' | 'time') => runs.reduce((sum, one) => sum + one[of], 0) / runs.length;
    return { worn: mean('worn'), time: mean('time') };
  };
  for (const mode of ['push', 'balanced', 'save'] as const) {
    const said = outlook(street.track, 14, { ...fresh('medium'), mode }, [{ lap: 7, tyre: 'hard' }]);
    const real = start(mode, [{ lap: 7, tyre: 'hard' }]);
    expect(Math.abs(real.worn - said.wear[0]!)).toBeLessThan(0.05);
    // The estimate is for the middle of the field, which loses some 14 s more at the start.
    expect(Math.abs(said.time - 14 - real.time)).toBeLessThan(3);
  }
  // One stop more is that much longer, in the estimate and on the road.
  const one = start('balanced', [{ lap: 7, tyre: 'medium' }]).time;
  const two = start('balanced', [{ lap: 5, tyre: 'medium' }, { lap: 9, tyre: 'medium' }]).time;
  const say = (...laps: number[]) => outlook(street.track, 14, fresh('medium'), laps.map((lap) => ({ lap, tyre: 'medium' as const }))).time;
  expect(Math.abs(two - one - (say(5, 9) - say(7)))).toBeLessThan(3);
}, 60_000);

test('the estimate and the plans follow the forecast', () => {
  const { track } = street;
  const at = (lap: number, water: number) => ({ lap, rain: water, water });
  // Rain from lap 8, and then all the way.
  const water = waterFrom(Array.from({ length: 14 }, (_, i) => at(i + 1, i < 7 ? 0 : 0.8)), 0, 14);
  const [best] = bestStrategies(track, 14, 1, water);
  expect(best!.stops).toEqual([{ lap: 7, tyre: 'wet' }]);
  expect(['soft', 'medium', 'hard']).toContain(best!.start);
  const plan = (tyre: Compound, wet?: number[]) => outlook(track, 14, fresh('medium'), [{ lap: 7, tyre }], wet);
  expect(plan('wet', water).time).toBeLessThan(plan('medium', water).time - 60);
  expect(plan('medium', water).time).toBeGreaterThan(plan('medium').time + 60);
  expect(plan('wet', water).windows[0]).toEqual({ from: 7, to: 7 });
  // On a dry road wets don't last, and lap by lap the page can see when that happens.
  const drying = outlook(track, 14, fresh('wet'), [{ lap: 7, tyre: 'medium' }], [0.8, 0.8, 0.8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const [wet] = drying.wearing;
  expect(wet!.map(([lap]) => lap)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  expect(wet![4]![1] - wet![3]![1]).toBeCloseTo(4 * wet![1]![1]);
  expect(wet!.at(-1)![1]).toBe(drying.wear[0]);
});

test('on a flat-out oval, where worn tyres cost little, the plans still share out the laps', () => {
  for (const id of ['daytona-oval', 'indianapolis-oval']) {
    const [best] = bestStrategies(new Track(trackDef(id)), 14, 1);
    expect(best!.stops.map((s) => s.lap)).toEqual([7]);
  }
});

test('during a race the forecast goes on from the lap a car is on', () => {
  const forecast = [{ lap: 6, rain: 0, water: 0.2 }, { lap: 7, rain: 0, water: 0.1 }, { lap: 8, rain: 0, water: 0 }];
  expect(waterFrom(forecast, 5, 8, 0.3)).toEqual([0.2, 0.1, 0]);
  // A lap down on the leader, whose lap is the first in the forecast.
  expect(waterFrom(forecast, 4, 8, 0.3)).toEqual([0.3, 0.2, 0.1, 0]);
  expect(waterFrom([], 6, 8)).toEqual([0, 0]);
});

/** One car alone on the road. The estimate is for the middle of the field, which loses some 14 s more at the start. */
test('the estimate is close on a wet road too, also where corners are fast', async () => {
  const silverstone = createRaceContext(new Track(trackDef('silverstone')), openWheel);
  const plan: Strategy = { start: 'wet', stops: [] };
  const said = outlook(silverstone.track, 5, fresh('wet'), [], [0.7, 0.7, 0.7, 0.7, 0.7]);
  const real = [1, 2, 3].map((seed) => {
    const driver = { id: 'a', team: 'a', name: 'A', code: 'A', number: 1, ratings: { pace: 77, racecraft: 75, aggression: 60, consistency: 77, starts: 75 } };
    const setup: WeatherSetup = { seed, laps: 5, weatherPlan: { rain: [[0, 0.7]], water: 0.7, drift: 0 }, entries: [{ driver, calls: plan }] };
    const race = createRace<OpenWheelCar, OpenWheelRace>(silverstone, setup, { frames: 'none' });
    while (!race.finished) step(race, []);
    return raceResults(race)[0]!.totalTime!;
  });
  // Of more than ten minutes.
  expect(Math.abs(said.time - 14 - real.reduce((a, b) => a + b, 0) / 3)).toBeLessThan(10);
}, 60_000);

test('every circuit has a measured lap time', () => {
  expect(Object.keys(lapTimes).sort()).toEqual([DEFAULT_TRACK, ...REAL_TRACKS].sort());
});

test('the plan can be changed during the race, or left to the crew again', () => {
  const race = newRace(8, { 0: twoStops });
  const car = race.cars[0]!;
  const ask = (value: unknown) => step(race, [{ car: 0, type: 'strategy', value }]).rejected.map((r) => r.reason);
  const channels = () => openWheel.channelValues!(race, car);
  const later = openWheel.channels!.indexOf(LATER_CHANNEL);
  run(race, () => car.lap === 3 && car.s > 300 && car.path === 'main');
  expect(ask([{ lap: 2, tyre: 'soft' }])).toEqual(['too late for that stop']);
  expect(ask([{ lap: 8, tyre: 'soft' }])).toEqual(['too late for that stop']);
  expect(ask([{ lap: 4, tyre: 'medium' }, { lap: 6, tyre: 'soft' }])).toEqual([]);
  expect(channels()[later]).toBe(1);
  expect(run(race, () => car.lap === 7)(0)).toEqual([[4, 'medium'], [6, 'soft']]);
  expect(channels()[later]).toBe(0);
  expect(ask(null)).toEqual([]);
  expect(channels()[later]).toBe(-1);
}, 60_000);

test('a race that needs a stop keeps one in the plan', () => {
  const race = newRace(LAPS_WITHOUT_STOP + 1, {});
  expect(step(race, [{ car: 0, type: 'strategy', value: [] }]).rejected.map((r) => r.reason)).toEqual(['a stop is required']);
});

test('changing a plan on the page always gives one that fits', () => {
  const room = { first: 1, last: 11, required: 1 };
  const stops: PlannedStop[] = [{ lap: 4, tyre: 'hard' }, { lap: 8, tyre: 'soft' }];
  const laps = (list: PlannedStop[]) => list.map((s) => s.lap);
  expect(laps(moveStop(stops, 0, 9, room))).toEqual([7, 8]);
  expect(laps(moveStop(stops, 1, 99, room))).toEqual([4, 11]);
  expect(laps(moveStop(stops, 0, -5, room))).toEqual([1, 8]);
  let more = stops;
  while (canAdd(more, room)) more = addStop(more, room);
  expect(more).toHaveLength(MAX_STOPS);
  expect(strategyProblem({ start: 'soft', stops: more }, 'monza', 12)).toBeNull();
  expect(canAdd([], { first: 1, last: 0, required: 0 })).toBe(false);
  expect(addStop([], { first: 1, last: 1, required: 0 })).toHaveLength(1);
});

test('the page puts a plan together from what the race shows', () => {
  const known: PlannedStop[] = [{ lap: 4, tyre: 'hard' }, { lap: 8, tyre: 'soft' }, { lap: 10, tyre: 'soft' }];
  expect(stopsAhead(known[0]!, 2, known)).toEqual(known);
  // A call has replaced the first stop, or the crew has taken over.
  expect(stopsAhead({ lap: 3, tyre: 'medium' }, 2, known)).toEqual([{ lap: 3, tyre: 'medium' }, ...known.slice(1)]);
  expect(stopsAhead(known[1]!, -1, known)).toEqual([known[1]]);
  expect(stopsAhead(null, 0, known)).toEqual([]);
});

test('players plan for their own cars, and rivals never see it', async () => {
  const enter = async (name: string, code?: string) => {
    const client = await TestClient.connect(server.port);
    client.send(code ? { type: 'joinRoom', code, name } : { type: 'createRoom', name });
    return { client, ...(await client.next('joined')) };
  };
  const { client: boss, code } = await enter('Boss');
  const { client: driver } = await enter('Driver', code);
  const { client: rival } = await enter('Rival', code);
  const { room } = await rival.next('room', (m) => m.room.players.length === 3);
  const [mine, theirs] = room.teams.map((t) => t.id) as [string, string];
  const cars = room.seats.filter((s) => s.teamId === mine && s.driverId).map((s) => s.driverId!) as [string, string];
  boss.send({ type: 'pickSeat', seat: `principal:${mine}` });
  driver.send({ type: 'pickSeat', seat: `driver:${cars[0]}` });
  rival.send({ type: 'pickSeat', seat: `principal:${theirs}` });
  await boss.next('room', (m) => m.room.seats.filter((s) => s.playerId).length === 3);

  const refused = async (client: TestClient, message: Parameters<TestClient['send']>[0]) => {
    client.send(message);
    return (await client.next('error')).code;
  };
  const strategy: Strategy = { start: 'hard', stops: [] };
  expect(await refused(rival, { type: 'pickLaps', laps: 2 })).toBe('host-only');
  expect(await refused(rival, { type: 'setStrategy', driverId: cars[0], strategy })).toBe('not-your-car');
  // The driver is here, so it is their call.
  expect(await refused(boss, { type: 'setStrategy', driverId: cars[0], strategy })).toBe('not-your-car');
  // The test circuit has no pit lane.
  const stopping: Strategy = { start: 'hard', stops: [{ lap: 1, tyre: 'soft' }] };
  expect(await refused(driver, { type: 'setStrategy', driverId: cars[0], strategy: stopping })).toBe('bad-strategy');

  driver.send({ type: 'setStrategy', driverId: cars[0], strategy });
  await driver.next('strategies', (m) => cars[0] in m.strategies);
  boss.send({ type: 'setStrategy', driverId: cars[1], strategy: { start: 'soft', stops: [] } });
  const seen = await boss.next('strategies', (m) => cars[1] in m.strategies);
  expect(seen.strategies).toEqual({ [cars[0]]: strategy, [cars[1]]: { start: 'soft', stops: [] } });
  boss.send({ type: 'pickLaps', laps: 1 });
  await driver.next('room', (m) => m.room.laps === 1);
  expect((await driver.next('strategies')).strategies).toEqual({ [cars[0]]: strategy });

  boss.send({ type: 'startRace', laps: 1 });
  const { setup, info } = await rival.next('raceStart');
  expect(JSON.stringify(setup)).not.toContain('strategy');
  const { cars: wire } = await rival.next('snapshot');
  const tyreOf = (id: string) =>
    wire[setup.entries.findIndex((e) => e.driverId === id) * info.stride + info.stride - info.channels.length + info.channels.indexOf('tyre')]! / 1000;
  expect([tyreOf(cars[0]), tyreOf(cars[1])]).toEqual([2, 0]);
  expect(await refused(driver, { type: 'setStrategy', driverId: cars[0], strategy })).toBe('wrong-phase');
  // Nobody hears of a change but the team.
  driver.send({ type: 'command', ref: 1, car: setup.entries.findIndex((e) => e.driverId === cars[0]), command: { type: 'strategy', value: null } });
  await driver.next('strategies', (m) => !(cars[0] in m.strategies));
  await rival.next('snapshot');
  expect(rival.log.filter((m) => m.type === 'events' && m.events.some((e) => e.type === 'command'))).toEqual([]);
  expect(JSON.stringify(rival.log)).not.toContain('"start":');
  for (const client of [boss, driver, rival]) client.close();
}, 60_000);

import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRace, createRaceContext, initPhysics, step, Track, type Command, type RaceContext, type RaceEvent } from 'race-manager-3d-engine';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { openWheel, type OpenWheelCar, type OpenWheelRace } from '../rules/openwheel';
import { breakPart } from '../rules/openwheel/damage';
import { bestStrategies, estimateStrategy } from '../rules/openwheel/pits';
import { startServer, type RunningServer } from '../server/src/app';
import { LAPS_WITHOUT_STOP } from '../shared/race';
import { strategyProblem, type Strategy } from '../shared/strategy';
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

test('the suggested plans fit the race on every circuit, best first', () => {
  for (const id of [DEFAULT_TRACK, ...REAL_TRACKS])
    for (const laps of [1, 5, LAPS_WITHOUT_STOP + 1, 20]) {
      const best = bestStrategies(new Track(trackDef(id)), laps, 3);
      expect(best.map((b) => strategyProblem(b.strategy, id, laps))).toEqual(best.map(() => null));
      expect(best).toHaveLength(3);
      expect(best[0]!.loss).toBe(0);
      best.forEach((b, i) => expect(b.loss).toBeGreaterThan((best[i - 1]?.loss ?? 0) - 1e-6));
    }
});

test('an estimate says what a plan costs and what is left of the tyres', () => {
  const track = new Track(trackDef('monza'));
  const { loss, wear } = estimateStrategy(track, 14, { start: 'soft', stops: [{ lap: 13, tyre: 'hard' }] });
  expect(loss).toBeGreaterThan(5);
  expect(wear.map((w) => Number(w.toFixed(2)))).toEqual([1.86, 0.05]);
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
  expect(JSON.stringify(rival.log)).not.toContain('"start":');
  for (const client of [boss, driver, rival]) client.close();
}, 60_000);

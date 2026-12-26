import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRace, createRaceContext, initPhysics, step, Track, type RaceContext } from 'race-manager-3d-engine';
import { beforeAll, expect, test } from 'vitest';
import { writeGlb } from '../assets/cars/build/mesh';
import { STOCK_MATERIALS, stockCar as stockModel } from '../assets/cars/build/stockCar';
import { STOCK_MODEL, STOCK_SPEC } from '../assets/cars/stockCar';
import { rulesFor } from '../rules';
import type { OpenWheelRace } from '../rules/openwheel';
import { stockCar, type StockCar } from '../rules/stock';
import { racingField } from '../server/src/db/roomStore';
import { newSeason } from '../server/src/offline/offlineGame';
import { startServer } from '../server/src/app';
import { newRaceSetup } from '../server/src/race/setup';
import { sim } from '../server/src/sim';
import type { RaceSim } from '../shared/liveRace';
import { parseClientMessage } from '../shared/parse';
import { DEFAULT_TRACK, mayRace, trackDef } from '../shared/track';
import { TestClient } from './helpers';

const OVAL = 'milwaukee-oval';
let context: RaceContext;
beforeAll(async () => {
  await initPhysics();
  context = createRaceContext(new Track(trackDef(OVAL)), stockCar);
}, 180_000);

const ratings = { pace: 75, racecraft: 75, aggression: 90, consistency: 100, starts: 75, attack: 75, composure: 75 };

function field(cars: number, seed: number) {
  const entries = Array.from({ length: cars }, (_, i) => ({ driver: { id: `d${i}`, team: `t${i}`, name: `D${i}`, code: `D${i}`, number: i, ratings }, calls: null }));
  return createRace<StockCar, OpenWheelRace>(context, { seed, laps: 6, entries }, { frames: 'none' });
}

test('stock cars race on the ovals only', () => {
  expect(mayRace('stock', 'daytona-oval')).toBe(true);
  expect(mayRace('stock', 'daytona')).toBe(false);
  expect(mayRace('open-wheel', 'daytona')).toBe(true);
  expect(rulesFor('stock').id).toBe('stock');
  expect(rulesFor().id).toBe('openwheel');
});

test('they lean on each other door to door, slide in the turns, and mostly get away with both', () => {
  const race = field(16, 5);
  const seen = { lean: 0, slide: 0, spin: 0 };
  /** Seconds that a car has its door against the one it leans on. */
  let touching = 0;
  while (!race.finished) {
    for (const { type } of step(race, []).events) if (type in seen) seen[type as keyof typeof seen]++;
    for (const car of race.cars) {
      const other = race.cars[car.ext.packing.leanOn];
      if (!other) continue;
      const across = Math.abs((other.z - car.z) * car.tx - (other.x - car.x) * car.tz);
      if (across < stockCar.vehicle.width + 0.15) touching += 1 / 60;
    }
  }
  expect(seen.lean).toBeGreaterThan(5);
  expect(touching).toBeGreaterThan(1);
  expect(seen.slide).toBeGreaterThan(10);
  expect(seen.spin).toBeLessThan(6);
  expect(race.cars.filter((car) => car.finished).length).toBeGreaterThanOrEqual(12);
  // Nothing to lose but wheels: they have no wings.
  for (const { ext } of race.cars) expect(ext.damage.frontWingLeft + ext.damage.frontWingRight + ext.damage.rearWing).toBe(0);
}, 60_000);

test('the same race always comes out the same', () => {
  const [a, b] = [field(10, 9), field(10, 9)];
  for (let tick = 0; tick < 3000; tick++) for (const race of [a, b]) step(race, []);
  expect(b.cars.map((c) => [c.x, c.z, c.ext.packing])).toEqual(a.cars.map((c) => [c.x, c.z, c.ext.packing]));
}, 60_000);

test('their setup says so, and leaves out the chassis and engine', () => {
  const season = racingField(newSeason());
  const setup = newRaceSetup(season, OVAL, 5, 1, undefined, null, 'stock');
  expect(setup.cars).toBe('stock');
  expect(setup.entries[0]).not.toHaveProperty('chassis');
  expect(newRaceSetup(season, OVAL, 5, 1)).not.toHaveProperty('cars');
});

test('the host chooses them with an oval, and any other track brings the open-wheel cars back', async () => {
  expect(parseClientMessage(JSON.stringify({ type: 'pickTrack', trackId: OVAL, cars: 'stock' }))).toEqual({ type: 'pickTrack', trackId: OVAL, cars: 'stock' });
  expect(parseClientMessage(JSON.stringify({ type: 'pickTrack', trackId: OVAL, cars: 'tractor' }))).toBeNull();
  const dir = mkdtempSync(join(tmpdir(), 'parc-ferme-'));
  const asked: unknown[] = [];
  const quick: RaceSim = { ...sim, prepare: async (id, cars) => void asked.push([id, cars]) };
  const server = await startServer({ port: 0, clientDir: dir, dbPath: join(dir, 'test.sqlite'), raceSpeed: 60, sim: quick, raceWorker: resolve(import.meta.dirname, 'quickRaceWorker.ts') });
  try {
    const host = await TestClient.connect(server.port);
    host.send({ type: 'createRoom', name: 'Host' });
    await host.next('joined');
    host.send({ type: 'pickTrack', trackId: DEFAULT_TRACK, cars: 'stock' });
    expect((await host.next('error')).code).toBe('ovals-only');
    host.send({ type: 'pickTrack', trackId: OVAL, cars: 'stock' });
    await host.next('room', ({ room }) => room.cars === 'stock' && room.trackReady);
    expect(asked).toContainEqual([OVAL, 'stock']);
    host.send({ type: 'pickTrack', trackId: 'bristol-oval' });
    await host.next('room', ({ room }) => room.trackId === 'bristol-oval' && room.cars === 'stock' && room.trackReady);
    host.send({ type: 'pickTrack', trackId: 'spa' });
    await host.next('room', ({ room }) => room.trackId === 'spa' && room.cars === 'open-wheel' && room.trackReady);
    host.close();
  } finally {
    await server.close();
  }
});

test('the stand-in model is up to date and follows the car checklist', () => {
  const nodes = stockModel();
  // If this fails: npx tsx assets/cars/build/main.ts
  expect(Buffer.from(writeGlb('StockCar', nodes, STOCK_MATERIALS)).equals(readFileSync(new URL(`../assets/cars/${STOCK_MODEL}.glb`, import.meta.url)))).toBe(true);
  expect(nodes.map((n) => n.name)).toEqual(['Body', 'Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']);
  expect(nodes.reduce((n, { part }) => n + part.triangles, 0)).toBeLessThanOrEqual(3500);
  for (const material of Object.keys(STOCK_SPEC.livery)) expect(nodes[0]!.part.faces.has(material)).toBe(true);
  const along = nodes[0]!.part.faces.get('Paint')!.positions.filter((_, i) => i % 3 === 2);
  expect(Math.max(...along) - Math.min(...along)).toBeCloseTo(stockCar.vehicle.length, 1);
});

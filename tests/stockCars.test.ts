import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRace, createRaceContext, initPhysics, step, Track, type RaceContext } from 'race-manager-3d-engine';
import { prepareCar } from 'race-manager-3d-engine/render';
import { Box3, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, expect, test } from 'vitest';
import { STOCK_SPEC } from '../assets/cars/stockCar';
import { startingTeams, teams } from '../data/teams.json';
import { STOCK_CARS } from '../liveries/stock-car/cars';
import { RACES_AS, STOCK_TEAMS, stockLivery, stockTeamOf } from '../liveries/stock-car/teams';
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

const folder = new URL('../assets/cars/stock-car/', import.meta.url);
const nodesOf = async (file: string) => {
  const { buffer, byteOffset, byteLength } = readFileSync(new URL(file, folder));
  return (await new GLTFLoader().parseAsync(buffer.slice(byteOffset, byteOffset + byteLength) as ArrayBuffer, '')).scene;
};

test.each(STOCK_CARS.map((car) => [car.name, car.id]))('the %s follows the car checklist, in the size it races with', async (_, id) => {
  for (const [file, most] of [
    [`${id}.glb`, 7500],
    [`${id}-far.glb`, 1500],
  ] as const) {
    const root = await nodesOf(file);
    let triangles = 0;
    root.traverse((o) => {
      if (o instanceof Mesh) triangles += o.geometry.index!.count / 3;
    });
    expect(triangles).toBeLessThanOrEqual(most);
    const { x, z } = new Box3().setFromObject(root).getSize(new Vector3());
    // A few centimetres don't show.
    expect(Math.abs(z - stockCar.vehicle.length)).toBeLessThan(0.1);
    expect(Math.abs(x - stockCar.vehicle.width)).toBeLessThan(0.1);
    // Throws if a node or a material that takes the livery is missing.
    prepareCar(root, STOCK_SPEC);
  }
  expect(existsSync(new URL(`${id}-badge.png`, folder))).toBe(true);
});

test('every stock car livery has its painting', () => {
  const paintings = STOCK_CARS.flatMap((car) => car.liveries.map((l) => `${l.id}.webp`));
  expect(readdirSync(new URL('../liveries/stock-car/paintings/', import.meta.url)).sort()).toEqual(paintings.sort());
});

test('every team races as a stock car team, and every one of those is somebody', () => {
  expect(Object.keys(RACES_AS).sort()).toEqual(teams.map((t) => t.id).sort());
  expect(new Set(Object.values(RACES_AS).map((as) => `stock-car/${as.team}`))).toEqual(new Set(STOCK_TEAMS.keys()));
  // A new room has every make, and no team twice.
  const first = startingTeams.map(stockTeamOf);
  expect(new Set(first.map((t) => t.make)).size).toBe(STOCK_CARS.length);
  expect(new Set(first).size).toBe(startingTeams.length);
});

test('no two cars ever have the same number, they keep it all season, and every livery turns up', () => {
  const field = teams.flatMap(({ id }) => [1, 2].map((seat) => ({ teamId: id, seat })));
  const seen = new Set<string>();
  for (let season = 0; season < 60; season++) {
    const numbers = [0, 1, 2].map((race) => {
      const worn = field.map((car) => stockLivery(car, season, season * 3 + race));
      for (const { id } of worn) seen.add(id);
      return worn.map((l) => l.race);
    });
    expect(new Set(numbers[0]).size).toBe(field.length);
    expect(numbers[1]).toEqual(numbers[0]);
    expect(numbers[2]).toEqual(numbers[0]);
  }
  expect(seen.size).toBe(STOCK_CARS.flatMap((car) => car.liveries).length);
});

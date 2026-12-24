/** Teams choose a chassis and an engine: the choice in the room, and what it does on the road. */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { Track } from 'race-manager-3d-engine';
import { gridGain } from '../rules/openwheel/carSetup';
import { startServer, type RunningServer } from '../server/src/app';
import { Database } from '../server/src/db/database';
import { MIGRATIONS } from '../server/src/db/migrations';
import { RoomStore } from '../server/src/db/roomStore';
import { sim } from '../server/src/sim';
import { CAR_SETUPS, mixedSetups, type CarSetup } from '../shared/carSetup';
import { averageSkills } from '../shared/drivers';
import type { RoomState } from '../shared/protocol';
import { decodeFrame, encodeFrame, F, WEAR_CHANNEL } from '../shared/race';
import { createRng } from '../shared/rng';
import { DEFAULT_TRACK, trackDef } from '../shared/track';
import { TestClient } from './helpers';

const count = (cars: readonly CarSetup[]) => CAR_SETUPS.map((c) => cars.filter((d) => d.chassis === c.chassis && d.engine === c.engine).length);

test('a mix is random, and has every car as often', () => {
  expect(count(mixedSetups(12, createRng(1)))).toEqual([3, 3, 3, 3]);
  expect(Math.max(...count(mixedSetups(7, createRng(2))))).toBe(2);
  expect(mixedSetups(12, createRng(1))).toEqual(mixedSetups(12, createRng(1)));
  expect(mixedSetups(12, createRng(1))).not.toEqual(mixedSetups(12, createRng(2)));
});

/** Top speed (m/s), speed after the first seconds, when it finished (s) and how worn the tyres are. */
async function alone(car: Partial<CarSetup>) {
  const entry = { driverId: 'a', teamId: 'a', seat: 1, name: 'A', code: 'AAA', number: 1, skills: averageSkills(), traits: [], strategy: { start: 'medium' as const, stops: [] }, ...car };
  const race = await sim.create({ seed: 3, trackId: DEFAULT_TRACK, laps: 3, entries: [entry] });
  const { stride, channels } = race.info;
  const frame = new Float32Array(stride);
  let [top, early] = [0, 0];
  while (!race.finished) {
    race.step([]);
    race.writeFrame(frame);
    const speed = decodeFrame(encodeFrame(frame, stride), stride)[F.speed]!;
    top = Math.max(top, speed);
    if (race.tick === 480) early = speed;
  }
  const wear = frame[stride - channels.length + channels.indexOf(WEAR_CHANNEL)]!;
  race.dispose();
  return { top, early, wear };
}

test('a V10 accelerates harder and saves its tyres, and a V12 or less downforce is faster on a straight', async () => {
  const [highV10, highV12, lowV10, lowV12] = await Promise.all(CAR_SETUPS.map(alone));
  expect(highV10!.early).toBeGreaterThan(highV12!.early);
  expect(lowV10!.early).toBeGreaterThan(lowV12!.early);
  expect(highV10!.wear).toBeLessThan(highV12!.wear);
  expect(lowV12!.top).toBeGreaterThan(highV12!.top);
});

test('the grid suits the car to the circuit', () => {
  const [highV10, , , lowV12] = CAR_SETUPS;
  const gain = (id: string) => gridGain(highV10, new Track(trackDef(id))) - gridGain(lowV12, new Track(trackDef(id)));
  expect(gain('valencia')).toBeGreaterThan(0);
  expect(gain('monza')).toBeLessThan(gain('valencia'));
  expect(gain('daytona-oval')).toBeLessThan(Math.min(0, gain('monza')));
  expect(gridGain(undefined, new Track(trackDef('monza')))).toBe(0);
});

test('teams from before there was a choice get a car, and players keep theirs in a new season', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'parc-ferme-')), 'test.sqlite');
  const old = new Database(path, MIGRATIONS.slice(0, 5));
  old.run("INSERT INTO rooms (id, code, phase, created_at) VALUES (1, 'ABCD', 'lobby', 0)");
  old.run('INSERT INTO seasons (id, room_id, number, started_at) VALUES (1, 1, 1, 0)');
  for (let i = 0; i < 12; i++) old.run("INSERT INTO teams (season_id, id, position, name, short, colour_1, colour_2) VALUES (1, ?, ?, 'T', 'T', '#000000', '#ffffff')", `t${i}`, i);
  old.close();
  const store = new RoomStore(new Database(path));
  const mine = { chassis: 'low-downforce', engine: 'v10' } as const;
  expect(count(store.currentSeason(1).teams).reduce((a, b) => a + b)).toBe(12);
  store.setCar(1, 't3', mine);
  for (let season = 0; season < 5; season++) {
    store.beginSeason(1, { laps: 3, tracks: ['monza'] }, new Set(['t3']));
    const { teams } = store.currentSeason(1);
    expect(teams.find((t) => t.id === 't3')).toMatchObject(mine);
    expect(count(teams.filter((t) => t.id !== 't3')).sort()).toEqual([2, 3, 3, 3]);
  }
});

let server: RunningServer;
beforeEach(async () => {
  const dir = mkdtempSync(join(tmpdir(), 'parc-ferme-'));
  const quick = { ...sim, prepare: () => sim.prepare(DEFAULT_TRACK) };
  server = await startServer({ port: 0, clientDir: dir, dbPath: join(dir, 'test.sqlite'), raceSpeed: 60, sim: quick, raceWorker: resolve(import.meta.dirname, 'quickRaceWorker.ts') });
});
afterEach(() => server.close());

test('a principal picks the car of both drivers, until the first race of a season locks it in', async () => {
  const client = await TestClient.connect(server.port);
  client.send({ type: 'createRoom', name: 'Luke' });
  const { room: start } = await client.next('room');
  expect(count(start.teams)).toEqual([3, 3, 3, 3]);
  const { id: teamId, chassis, engine } = start.teams[0]!;
  const one: CarSetup = { chassis, engine: engine === 'v10' ? 'v12' : 'v10' };
  const other: CarSetup = { chassis: chassis === 'high-downforce' ? 'low-downforce' : 'high-downforce', engine };
  const carOf = (room: RoomState) => room.teams.find((t) => t.id === teamId)!;

  client.send({ type: 'pickCar', car: one });
  expect((await client.next('error')).code).toBe('principal-only');
  client.send({ type: 'pickSeat', seat: `driver:${start.drivers.find((d) => d.teamId === teamId)!.id}` });
  client.send({ type: 'pickCar', car: one });
  expect((await client.next('error')).code).toBe('principal-only');
  client.send({ type: 'pickSeat', seat: `principal:${teamId}` });
  client.send({ type: 'pickCar', car: one });
  await client.next('room', (m) => carOf(m.room).engine === one.engine);

  client.send({ type: 'startSeason', races: 2, laps: 1 });
  const { room: season } = await client.next('room', (m) => m.room.season !== null && m.room.trackReady);
  expect(carOf(season)).toMatchObject(one);
  expect(season.carsLocked).toBe(false);
  client.send({ type: 'pickCar', car: other });
  await client.next('room', (m) => carOf(m.room).chassis === other.chassis);

  client.send({ type: 'startRace', laps: 1 });
  const { setup } = await client.next('raceStart');
  const mine = setup.entries.filter((e) => e.teamId === teamId);
  expect(mine).toHaveLength(2);
  for (const entry of mine) expect(entry).toMatchObject(other);
  client.send({ type: 'pickCar', car: one });
  expect((await client.next('error')).code).toBe('cars-locked');

  await client.next('raceEnd');
  client.send({ type: 'backToLobby' });
  expect((await client.next('room', (m) => m.room.phase === 'lobby')).room.carsLocked).toBe(true);
  client.send({ type: 'pickCar', car: one });
  expect((await client.next('error')).code).toBe('cars-locked');

  client.send({ type: 'endSeason' });
  expect((await client.next('room', (m) => m.room.season!.over)).room.carsLocked).toBe(false);
  client.send({ type: 'pickCar', car: one });
  await client.next('room', (m) => carOf(m.room).engine === one.engine);
}, 60_000);

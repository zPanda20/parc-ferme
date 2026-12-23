import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BASE_STRIDE } from 'race-manager-3d-engine';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { startServer, type RunningServer } from '../server/src/app';
import { Database } from '../server/src/db/database';
import { RaceStore } from '../server/src/db/raceStore';
import { racingField } from '../server/src/db/roomStore';
import { newSeason } from '../server/src/offline/offlineGame';
import { replay } from '../server/src/race/replay';
import { newRaceSetup } from '../server/src/race/setup';
import { sim } from '../server/src/sim';
import { decodeFrame, encodeFrame, MODE_CHANNEL, MODES, SNAPSHOT_TICKS } from '../shared/race';
import { LAPS, type ServerMessage } from '../shared/protocol';
import { DEFAULT_TRACK } from '../shared/track';
import { TestClient } from './helpers';

let server: RunningServer;
let dbPath: string;

beforeEach(async () => {
  const dir = mkdtempSync(join(tmpdir(), 'parc-ferme-'));
  dbPath = join(dir, 'test.sqlite');
  server = await startServer({ port: 0, clientDir: dir, dbPath, raceSpeed: 40 });
});
afterEach(() => server.close());

/** For tests that have to be done before the race is, however busy the computer. */
const LONG = LAPS.max;

/** Luke (host, principal of Veyra) and Sam (driving Solvane's car 1) start a race. */
async function race(laps: number) {
  const luke = await TestClient.connect(server.port);
  luke.send({ type: 'createRoom', name: 'Luke' });
  const { code } = await luke.next('joined');
  const sam = await TestClient.connect(server.port);
  sam.send({ type: 'joinRoom', code, name: 'Sam' });
  await sam.next('joined');
  luke.send({ type: 'pickSeat', seat: 'principal:veyra-motorsport' });
  sam.send({ type: 'pickSeat', seat: 'driver:solvane-motorsport-1' });
  await luke.next('room', (m) => m.room.seats.filter((s) => s.playerId).length === 2);

  sam.send({ type: 'startRace', laps: 1 });
  expect((await sam.next('error')).code).toBe('host-only');
  luke.send({ type: 'startRace', laps });
  const start = await luke.next('raceStart');
  const carOf = (driver: string) => start.setup.entries.findIndex((e) => e.driverId === driver);
  return { luke, sam, code, start, carOf };
}

const picked = <T extends ServerMessage['type']>(client: TestClient, type: T) =>
  client.log.filter((m): m is Extract<ServerMessage, { type: T }> => m.type === type);

test('a command takes effect at its tick, the same for everyone, and the race can be run again', async () => {
  const { luke, sam, start, carOf } = await race(2);
  const kofi = carOf('solvane-motorsport-1');
  await sam.next('snapshot', (m) => m.tick > 300);
  sam.send({ type: 'command', ref: 5, car: kofi, command: { type: 'mode', value: 'push' } });
  const answer = await sam.next('commandResult');
  expect(answer).toMatchObject({ ref: 5, ok: true });
  const { tick } = answer as { tick: number };

  const end = await luke.next('raceEnd');
  expect(end.results.map((r) => r.position)).toEqual(start.setup.entries.map((_, i) => i + 1));
  await sam.next('raceEnd');

  for (const client of [luke, sam]) {
    const commands = picked(client, 'events').flatMap((m) => m.events.filter((e) => e.type === 'command'));
    expect(commands).toEqual([{ t: tick / 60, tick, type: 'command', cars: [kofi], command: { type: 'mode', value: 'push' } }]);
    const { stride, channels } = start.info;
    const mode = (m: { cars: number[] }) => MODES[decodeFrame(m.cars, stride)[kofi * stride + BASE_STRIDE + channels.indexOf(MODE_CHANNEL)]!];
    const snapshots = picked(client, 'snapshot');
    expect(snapshots.filter((m) => m.tick < tick).every((m) => mode(m) === 'balanced')).toBe(true);
    expect(snapshots.filter((m) => m.tick >= tick).every((m) => mode(m) === 'push')).toBe(true);
  }
  expect(picked(sam, 'snapshot')).toEqual(picked(luke, 'snapshot'));

  // The stored setup and command log give the same race, snapshot for snapshot.
  const db = new Database(dbPath);
  const record = new RaceStore(db).load(start.raceId)!;
  db.close();
  expect(record.commands).toHaveLength(1);
  expect(record.results).toEqual(end.results);
  const frame = new Float32Array(start.info.carCount * start.info.stride);
  const again: { tick: number; cars: number[] }[] = [];
  const rerun = await replay(sim, record, (r) => {
    if (r.tick % SNAPSHOT_TICKS !== 0) return;
    r.writeFrame(frame);
    again.push({ tick: r.tick, cars: encodeFrame(frame, start.info.stride) });
  });
  expect(rerun.results()).toEqual(end.results);
  const live = picked(luke, 'snapshot').slice(1); // Without the grid, tick 0.
  expect(again).toEqual(live.map(({ tick, cars }) => ({ tick, cars })));

});

test('a command matters: without it the race is a different one', async () => {
  // Always the same race: in one with a seed of its own, the car may crash out before its mode makes a difference.
  const setup = newRaceSetup(racingField(newSeason()), DEFAULT_TRACK, 2, 1);
  const record = { simId: sim.id, setup, lastTick: Infinity };
  const push = { type: 'mode', value: 'push', car: 5, tick: 341 } as const;
  const [pushed, without] = [await replay(sim, { ...record, commands: [push] }), await replay(sim, { ...record, commands: [] })];
  expect(pushed.finished && without.finished).toBe(true);
  expect(pushed.results()).not.toEqual(without.results());
});

test('only the right people command a car', async () => {
  const { luke, sam, carOf } = await race(LONG);
  const push = { type: 'mode', value: 'push' } as const;
  let ref = 0;
  const ask = async (client: TestClient, car: number) => {
    client.send({ type: 'command', ref: ++ref, car, command: push });
    const answer = await client.next('commandResult', (m) => m.ref === ref);
    return answer.ok ? 'ok' : answer.reason;
  };
  expect(await ask(sam, carOf('solvane-motorsport-1'))).toBe('ok');
  expect(await ask(sam, carOf('solvane-motorsport-2'))).toBe('not-your-car');
  expect(await ask(sam, 99)).toBe('no-such-car');
  // A principal covers for AI drivers of their own team, and nobody else's.
  expect(await ask(luke, carOf('veyra-motorsport-2'))).toBe('ok');
  expect(await ask(luke, carOf('solvane-motorsport-1'))).toBe('not-your-car');
  luke.send({ type: 'pickSeat', seat: null });
  expect((await luke.next('error')).code).toBe('wrong-phase');

  luke.send({ type: 'backToLobby' });
  await luke.next('room', (m) => m.room.phase === 'lobby');
  expect(await ask(sam, carOf('solvane-motorsport-1'))).toBe('no-race');
});

test('someone who joins during a race gets it, with the last few seconds', async () => {
  const { luke, code, start } = await race(3);
  const { tick } = await luke.next('snapshot', (m) => m.tick > 600);
  const kim = await TestClient.connect(server.port);
  kim.send({ type: 'joinRoom', code, name: 'Kim' });
  const { raceId, past } = await kim.next('raceStart');
  expect(raceId).toBe(start.raceId);
  expect(past.events.slice(0, 2).map((e) => e.type)).toEqual(['weather', 'lights-out']);
  // Everything up to the moment of joining comes with the start, everything after it as it happens.
  const joinedAt = past.events.at(-1)!.tick;
  const first = await kim.next('snapshot');
  expect(first.tick).toBeGreaterThan(tick - 200);
  await kim.next('raceEnd');
  await luke.next('raceEnd');
  const seen = [...past.events, ...picked(kim, 'events').flatMap((m) => m.events.filter((e) => e.tick > joinedAt))];
  expect(seen).toEqual(picked(luke, 'events').flatMap((m) => m.events));
  const ticks = picked(kim, 'snapshot').map((m) => m.tick);
  expect(ticks).toEqual([...new Set(ticks)].sort((a, b) => a - b));
});

test('a race goes on when everyone has gone, and a restart puts the room back in the lobby', async () => {
  const { luke, sam, code, start } = await race(LONG);
  luke.close();
  sam.close();
  await new Promise((r) => setTimeout(r, 200));
  const kim = await TestClient.connect(server.port);
  kim.send({ type: 'joinRoom', code, name: 'Kim' });
  expect((await kim.next('raceStart')).raceId).toBe(start.raceId);

  await server.close();
  server = await startServer({ port: 0, clientDir: '/nowhere', dbPath });
  const lou = await TestClient.connect(server.port);
  lou.send({ type: 'joinRoom', code, name: 'Lou' });
  expect((await lou.next('room')).room.phase).toBe('lobby');
});

import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { startServer, type RunningServer } from '../server/src/app';
import type { RaceSim } from '../shared/liveRace';
import { DEFAULT_TRACK } from '../shared/track';
import { sim } from '../server/src/sim';
import { cleanName } from '../server/src/rooms/identity';
import { TEAMS_IN_RACE, type RoomState } from '../shared/protocol';
import { TestClient } from './helpers';

let server: RunningServer;
let options: Parameters<typeof startServer>[0];

beforeEach(async () => {
  const dir = mkdtempSync(join(tmpdir(), 'parc-ferme-'));
  options = { port: 0, clientDir: dir, dbPath: join(dir, 'test.sqlite') };
  server = await startServer(options);
});
afterEach(() => server.close());

async function create(name: string) {
  const client = await TestClient.connect(server.port);
  client.send({ type: 'createRoom', name });
  return { client, ...(await client.next('joined')) };
}

async function join2(code: string, name: string) {
  const client = await TestClient.connect(server.port);
  client.send({ type: 'joinRoom', code, name });
  return { client, ...(await client.next('joined')) };
}

test('everyone sees who is in and which role they picked; other seats stay AI', async () => {
  const luke = await create('Luke');
  const sam = await join2(luke.code.toLowerCase(), 'Sam');
  sam.client.send({ type: 'pickSeat', seat: 'driver:tilda-voss' });

  for (const { client } of [luke, sam]) {
    const { room } = await client.next('room', (m) => m.room.seats.some((s) => s.playerId));
    expect(room.players.map((p) => p.name)).toEqual(['Luke', 'Sam']);
    expect(room.hostId).toBe(luke.playerId);
    expect(room.seats.filter((s) => s.playerId).map((s) => [s.id, s.playerId])).toEqual([
      ['driver:tilda-voss', sam.playerId],
    ]);
  }

  luke.client.send({ type: 'pickSeat', seat: 'driver:tilda-voss' });
  expect((await luke.client.next('error')).code).toBe('seat-taken');

  // Moving to another seat frees the first.
  sam.client.send({ type: 'pickSeat', seat: 'governing:1' });
  const { room } = await luke.client.next('room', (m) => m.room.seats.some((s) => s.role === 'governing' && s.playerId));
  expect(room.seats.find((s) => s.id === 'driver:tilda-voss')!.playerId).toBeNull();
});

test('a room has the agreed number of seats for each role', async () => {
  const { client } = await create('Luke');
  const { room } = await client.next('room');
  const count = (role: string) => room.seats.filter((s) => s.role === role).length;
  expect(['principal', 'driver', 'sponsor', 'gambler', 'governing', 'wag'].map(count)).toEqual([12, 24, 6, 4, 1, 6]);
  for (const team of room.teams)
    expect(room.seats.filter((s) => s.role === 'driver' && s.teamId === team.id)).toHaveLength(2);
});

test('the host chooses which teams race; seats at the others are given up', async () => {
  const luke = await create('Luke');
  const sam = await join2(luke.code, 'Sam');
  const { room: before } = await luke.client.next('room', (m) => m.room.players.length === 2);
  const racing = before.teams.map((t) => t.id);
  const [out, stays] = racing as [string, string];
  const newcomer = before.roster.find((t) => !racing.includes(t.id))!.id;
  const teams = [...racing.slice(1), newcomer];

  sam.client.send({ type: 'pickSeat', seat: `driver:${before.drivers.find((d) => d.teamId === out)!.id}` });
  luke.client.send({ type: 'pickSeat', seat: `principal:${stays}` });
  await luke.client.next('room', (m) => m.room.seats.filter((s) => s.playerId).length === 2);

  sam.client.send({ type: 'pickTeams', teams });
  expect((await sam.client.next('error')).code).toBe('host-only');
  for (const bad of [[...racing.slice(1), 'nobody'], [...racing.slice(1), stays]]) {
    luke.client.send({ type: 'pickTeams', teams: bad });
    expect((await luke.client.next('error')).code).toBe('bad-teams');
  }

  const check = ({ room }: { room: RoomState }) => {
    expect(room.teams.map((t) => t.id).sort()).toEqual([...teams].sort());
    expect(room.roster).toEqual(before.roster);
    expect(room.seats.filter((s) => s.role === 'driver')).toHaveLength(2 * TEAMS_IN_RACE);
    expect(room.seats.filter((s) => s.playerId).map((s) => [s.id, s.playerId])).toEqual([
      [`principal:${stays}`, luke.playerId],
    ]);
  };
  luke.client.send({ type: 'pickTeams', teams });
  check(await luke.client.next('room'));

  await server.close();
  server = await startServer(options);
  const back = await TestClient.connect(server.port);
  back.send({ type: 'rejoin', code: luke.code, token: luke.token });
  check(await back.next('room'));

  back.send({ type: 'startRace', laps: 1 });
  const { setup } = await back.next('raceStart');
  expect(setup.entries).toHaveLength(2 * TEAMS_IN_RACE);
  expect([...new Set(setup.entries.map((e) => e.teamId))].sort()).toEqual([...teams].sort());
  back.send({ type: 'pickTeams', teams: racing });
  expect((await back.next('error')).code).toBe('wrong-phase');
});

test('a player comes back to the same seat with the token, even after the server restarts', async () => {
  const luke = await create('Luke');
  luke.client.send({ type: 'pickSeat', seat: 'principal:halcyon-racing' });
  await luke.client.next('room', (m) => m.room.seats.some((s) => s.playerId));

  await server.close();
  server = await startServer(options);

  const back = await TestClient.connect(server.port);
  back.send({ type: 'rejoin', code: luke.code, token: 'not-the-token' });
  expect((await back.next('error')).code).toBe('bad-token');
  back.send({ type: 'rejoin', code: luke.code, token: luke.token });
  expect((await back.next('joined')).playerId).toBe(luke.playerId);
  const { room } = await back.next('room');
  expect(room.seats.find((s) => s.playerId === luke.playerId)?.id).toBe('principal:halcyon-racing');
});

test('someone else is host while the host is away, and hands back on their return', async () => {
  const luke = await create('Luke');
  const sam = await join2(luke.code, 'Sam');
  luke.client.close();
  const away = await sam.client.next('room', (m) => !m.room.players[0]!.connected);
  expect(away.room.hostId).toBe(sam.playerId);

  const back = await TestClient.connect(server.port);
  back.send({ type: 'rejoin', code: luke.code, token: luke.token });
  expect((await back.next('room')).room.hostId).toBe(luke.playerId);
});

test('leaving is for good, and the host can remove others', async () => {
  const luke = await create('Luke');
  const sam = await join2(luke.code, 'Sam');
  const kim = await join2(luke.code, 'Kim');

  sam.client.send({ type: 'removePlayer', playerId: luke.playerId });
  expect((await sam.client.next('error')).code).toBe('host-only');
  luke.client.send({ type: 'removePlayer', playerId: sam.playerId });
  await sam.client.next('left');
  sam.client.send({ type: 'pickSeat', seat: null });
  expect((await sam.client.next('error')).code).toBe('not-in-room');

  kim.client.send({ type: 'leaveRoom' });
  await kim.client.next('left');
  kim.client.send({ type: 'rejoin', code: luke.code, token: kim.token });
  expect((await kim.client.next('error')).code).toBe('bad-token');
});

test('the host picks the track, and the race waits until it is ready', async () => {
  const ready = new Map<string, { done: () => void; fail: (e: Error) => void }>();
  const slow: RaceSim = {
    ...sim,
    prepare: (id) => (id === DEFAULT_TRACK ? Promise.resolve() : new Promise((done, fail) => ready.set(id, { done, fail }))),
  };
  await server.close();
  server = await startServer({ ...options, sim: slow });
  const { client: luke, code } = await create('Luke');
  const { client: sam } = await join2(code, 'Sam');
  const track = (id: string, isReady: boolean) =>
    sam.next('room', ({ room }) => room.trackId === id && room.trackReady === isReady);

  sam.send({ type: 'pickTrack', trackId: 'spa' });
  expect((await sam.next('error')).code).toBe('host-only');
  luke.send({ type: 'pickTrack', trackId: 'nowhere' });
  expect((await luke.next('error')).code).toBe('no-such-track');

  luke.send({ type: 'pickTrack', trackId: 'spa' });
  await track('spa', false);
  luke.send({ type: 'startRace', laps: 1 });
  expect((await luke.next('error')).code).toBe('track-not-ready');

  // Another pick meanwhile: the first one getting ready changes nothing.
  luke.send({ type: 'pickTrack', trackId: 'monza' });
  await track('monza', false);
  ready.get('spa')!.done();
  luke.send({ type: 'startRace', laps: 1 });
  expect((await luke.next('error')).code).toBe('track-not-ready');
  ready.get('monza')!.done();
  await track('monza', true);

  // One that can't be prepared puts the room back on the track that always works.
  luke.send({ type: 'pickTrack', trackId: 'kyalami' });
  await track('kyalami', false);
  ready.get('kyalami')!.fail(new Error('On purpose, by a test.'));
  await track(DEFAULT_TRACK, true);
});

test('bad requests get an answer and the connection survives', async () => {
  const luke = await create('Luke');
  const other = await TestClient.connect(server.port);
  const refused = async (message: Parameters<TestClient['send']>[0]) => {
    other.send(message);
    return (await other.next('error')).code;
  };
  expect(await refused({ type: 'pickSeat', seat: null })).toBe('not-in-room');
  expect(await refused({ type: 'joinRoom', code: '0000', name: 'Sam' })).toBe('no-such-room');
  expect(await refused({ type: 'joinRoom', code: luke.code, name: 'LUKE' })).toBe('name-taken');
  expect(await refused({ type: 'createRoom', name: '   ' })).toBe('bad-name');
  other.send({ type: 'joinRoom', code: luke.code, name: 'Sam' });
  await other.next('joined');
  expect(await refused({ type: 'pickSeat', seat: 'driver:nobody' })).toBe('no-such-seat');
});

test('names are tidied', () => {
  expect(cleanName('  Luke \n  R\u200b ')).toBe('Luke R');
  expect(cleanName('\u200b')).toBeNull();
  expect(cleanName('x'.repeat(21))).toBeNull();
});

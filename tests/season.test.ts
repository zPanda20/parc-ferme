import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { startServer, type RunningServer } from '../server/src/app';
import { sim } from '../server/src/sim';
import type { RaceSim } from '../shared/liveRace';
import type { CarResult, RaceEntry } from '../shared/race';
import { POINTS, standings, type SeasonRace } from '../shared/season';
import { DEFAULT_TRACK, REAL_TRACKS, SPEEDWAY_FINALE, SPEEDWAYS } from '../shared/track';
import { TestClient } from './helpers';

let server: RunningServer;
let options: Parameters<typeof startServer>[0];
/** Tracks that can't be prepared. */
let broken: string[];

beforeEach(async () => {
  broken = [];
  const dir = mkdtempSync(join(tmpdir(), 'parc-ferme-'));
  // The circuits themselves would take minutes to prepare.
  const quick: RaceSim = {
    ...sim,
    prepare: (id) => (broken.includes(id) ? Promise.reject(new Error('On purpose, by a test.')) : sim.prepare(DEFAULT_TRACK)),
  };
  const raceWorker = resolve(import.meta.dirname, 'quickRaceWorker.ts');
  options = { port: 0, clientDir: dir, dbPath: join(dir, 'test.sqlite'), raceSpeed: 60, sim: quick, raceWorker };
  server = await startServer(options);
});
afterEach(() => server.close());

async function alone() {
  const client = await TestClient.connect(server.port);
  client.send({ type: 'createRoom', name: 'Spectator' });
  return { client, ...(await client.next('joined')) };
}

const total = (rows: { points: number }[]) => rows.reduce((sum, r) => sum + r.points, 0);

test('one spectator watches a season from start to finish, across a server restart', async () => {
  let { client, code, token } = await alone();
  client.send({ type: 'startSeason', races: 2, laps: 1 });
  const { room } = await client.next('room', (m) => m.room.season !== null && m.room.trackReady);
  const season = room.season!;
  expect(season.speedways).toBe(false);
  expect([season.laps, season.raced, season.over, season.rounds.length]).toEqual([1, 0, false, 2]);
  const tracks = season.rounds.map((r) => r.trackId);
  expect(new Set(tracks).size).toBe(2);
  for (const id of tracks) expect(REAL_TRACKS).toContain(id);
  expect(room.trackId).toBe(tracks[0]);
  expect(room.seats.every((s) => s.playerId === null)).toBe(true);

  client.send({ type: 'pickTrack', trackId: 'spa' });
  expect((await client.next('error')).code).toBe('season-on');
  client.send({ type: 'pickTeams', teams: room.teams.map((t) => t.id) });
  expect((await client.next('error')).code).toBe('season-on');
  client.send({ type: 'startSeason', races: 2, laps: 1 });
  expect((await client.next('error')).code).toBe('season-on');

  // The season's laps count, not the ones asked for.
  client.send({ type: 'startRace', laps: 9 });
  const first = await client.next('raceStart');
  expect([first.setup.trackId, first.setup.laps, first.round]).toEqual([tracks[0], 1, 0]);
  // A race that is stopped doesn't count: its round is still to come.
  client.send({ type: 'backToLobby' });
  expect((await client.next('room', (m) => m.room.phase === 'lobby')).room.season!.raced).toBe(0);

  client.send({ type: 'startRace', laps: 1 });
  const { setup } = await client.next('raceStart');
  const { results } = await client.next('raceEnd');
  const after = (await client.next('room', (m) => m.room.season!.raced === 1 && m.room.trackReady)).room;
  expect([after.phase, after.trackId]).toEqual(['results', tracks[1]]);
  const winner = setup.entries[results[0]!.car]!;
  expect(after.season!.rounds[0]!.winner).toBe(winner.name);
  expect(after.season!.drivers[0]).toMatchObject({ id: winner.driverId, points: 25, wins: 1 });
  expect(after.season!.drivers).toHaveLength(24);
  expect(total(after.season!.teams)).toBe(total(after.season!.drivers));

  await server.close();
  server = await startServer(options);
  client = await TestClient.connect(server.port);
  client.send({ type: 'rejoin', code, token });
  const back = (await client.next('room', (m) => m.room.trackReady)).room;
  expect([back.season, back.trackId]).toEqual([after.season, tracks[1]]);

  client.send({ type: 'startRace', laps: 1 });
  expect((await client.next('raceStart')).round).toBe(1);
  await client.next('raceEnd');
  const end = (await client.next('room', (m) => m.room.season!.over)).room;
  expect(end.season!.raced).toBe(2);
  expect(total(end.season!.drivers)).toBe(2 * total(POINTS.map((points) => ({ points }))));

  // Races after it don't count, and another season starts from nothing.
  client.send({ type: 'backToLobby' });
  client.send({ type: 'startRace', laps: 1 });
  expect((await client.next('raceStart')).round).toBeNull();
  client.send({ type: 'backToLobby' });
  client.send({ type: 'startSeason', races: 3, laps: 2 });
  const again = (await client.next('room', (m) => m.room.season?.rounds.length === 3)).room.season!;
  expect([again.raced, again.over, total(again.drivers)]).toEqual([0, false, 0]);
});

test.each(['speedways', 'stock'] as const)('a championship (%s) visits every speedway once and ends at Indianapolis', async (races) => {
  const cars = races === 'stock' ? 'stock' : 'open-wheel';
  expect(SPEEDWAYS).toEqual(expect.arrayContaining(['daytona-oval', 'indianapolis-oval', 'michigan-oval', 'milwaukee-oval']));
  // Six races: the season above has real ones, here only the calendar matters.
  await server.close();
  server = await startServer({ ...options, raceWorker: resolve(import.meta.dirname, 'instantRaceWorker.ts') });
  const { client } = await alone();
  client.send({ type: 'startSeason', races, laps: 1 });
  let { room } = await client.next('room', (m) => m.room.season !== null && m.room.trackReady);
  const calendar = room.season!.rounds.map((r) => r.trackId);
  expect([...calendar].sort()).toEqual([...SPEEDWAYS].sort());
  expect(calendar.at(-1)).toBe(SPEEDWAY_FINALE);
  expect([room.season!.speedways, room.season!.cars]).toEqual([true, cars]);

  for (const [i, trackId] of calendar.entries()) {
    client.send({ type: 'startRace', laps: 1 });
    const start = await client.next('raceStart');
    expect([start.setup.trackId, start.setup.cars ?? 'open-wheel', start.round]).toEqual([trackId, cars, i]);
    await client.next('raceEnd');
    ({ room } = await client.next('room', (m) => m.room.season!.raced === i + 1 && m.room.trackReady));
  }
  expect(room.season!.over).toBe(true);
  expect(total(room.season!.drivers)).toBe(calendar.length * POINTS.reduce((a, b) => a + b));
});

test('the Stock Car championship leaves out a circuit that cannot be prepared', async () => {
  const good = ['daytona-oval', 'milwaukee-oval'];
  broken = SPEEDWAYS.filter((id) => !good.includes(id));
  const { client } = await alone();
  client.send({ type: 'startSeason', races: 'stock', laps: 1 });
  const { room } = await client.next('room', (m) => m.room.season !== null && m.room.trackReady);
  expect(room.cars).toBe('stock');
  expect(good).toContain(room.trackId);
  expect(room.season!.rounds[0]!.trackId).toBe(room.trackId);
});

test('a Stock Car championship without a circuit left is called off', async () => {
  broken = [...SPEEDWAYS];
  const { client } = await alone();
  client.send({ type: 'startSeason', races: 'stock', laps: 1 });
  await client.next('room', (m) => m.room.season !== null);
  const { room } = await client.next('room', (m) => m.room.season === null && m.room.trackReady);
  expect([room.trackId, room.cars]).toEqual([DEFAULT_TRACK, 'open-wheel']);
});

test('a circuit that cannot be prepared makes way for the test circuit', async () => {
  broken = [...REAL_TRACKS];
  const { client } = await alone();
  client.send({ type: 'startSeason', races: 2, laps: 1 });
  const { room } = await client.next('room', (m) => m.room.season?.rounds[0]!.trackId === DEFAULT_TRACK);
  expect([room.trackId, room.trackReady]).toEqual([DEFAULT_TRACK, true]);
});

test('the host can end a season early, and then change the teams again', async () => {
  const { client } = await alone();
  client.send({ type: 'endSeason' });
  expect((await client.next('error')).code).toBe('wrong-phase');
  client.send({ type: 'startSeason', races: 2, laps: 1 });
  const { room } = await client.next('room', (m) => m.room.season !== null);
  client.send({ type: 'endSeason' });
  await client.next('room', (m) => m.room.season === null);
  client.send({ type: 'pickTeams', teams: room.roster.slice(-12).map((t) => t.id) });
  expect((await client.next('room')).room.teams).toEqual(room.roster.slice(-12));
});

test('points: places decide a tie, and a car that is out scores nothing', () => {
  const field = ['a', 'b', 'c'].map((id) => ({ id, name: id.toUpperCase(), teamId: 't' }));
  const entries = field.map((f) => ({ driverId: f.id, name: f.name, teamId: f.teamId }) as RaceEntry);
  const race = (order: number[], out: number[] = []): SeasonRace => ({
    entries,
    results: order.map((car, i) => ({ car, position: i + 1, totalTime: out.includes(car) ? null : 60 + i }) as CarResult),
  });
  const rows = standings(field, [race([1, 0, 2]), race([0, 1, 2], [2]), race([2, 0, 1], [0, 1])], (e) => e.driverId);
  expect(rows.map((r) => [r.id, r.points, r.wins])).toEqual([
    ['a', 43, 1],
    ['b', 43, 1],
    ['c', 40, 1],
  ]);
  expect(standings(field, [], (e) => e.driverId).map((r) => r.id)).toEqual(['a', 'b', 'c']);
});

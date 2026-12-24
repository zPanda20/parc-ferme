import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { Database } from '../server/src/db/database';
import { MIGRATIONS } from '../server/src/db/migrations';
import { RaceStore } from '../server/src/db/raceStore';
import { racingField, RoomStore } from '../server/src/db/roomStore';
import { averageSkills } from '../shared/drivers';
import { TEAMS_IN_RACE } from '../shared/protocol';
import { standings } from '../shared/season';

const file = () => join(mkdtempSync(join(tmpdir(), 'parc-ferme-')), 'test.sqlite');

test('migrations run once each, in order, and keep the data', () => {
  const path = file();
  const steps = ['CREATE TABLE a (n INTEGER)', 'ALTER TABLE a ADD COLUMN extra TEXT'];
  const old = new Database(path, steps.slice(0, 1));
  old.run('INSERT INTO a (n) VALUES (7)');
  old.close();
  for (let i = 0; i < 2; i++) {
    const db = new Database(path, steps);
    expect(db.all('SELECT n, extra FROM a')).toEqual([{ n: 7, extra: null }]);
    db.close();
  }
  expect(() => new Database(path, steps.slice(0, 1))).toThrow(/newer/);
});

test('a migration that fails changes nothing', () => {
  const path = file();
  expect(() => new Database(path, ['CREATE TABLE a (n INTEGER); CREATE TABLE a (n INTEGER)'])).toThrow();
  const db = new Database(path, []);
  expect(db.all("SELECT name FROM sqlite_master WHERE name = 'a'")).toEqual([]);
  db.close();
});

test('a room keeps its players, seats and season after a restart', () => {
  const path = file();
  let db = new Database(path);
  let store = new RoomStore(db);
  const room = store.createRoom('ABCD')!;
  expect(store.createRoom('ABCD')).toBeNull();
  store.addPlayer(room.id, { id: 'p1', name: 'Luke', tokenHash: 'h1', seatId: null });
  store.setSeat(room.id, 'p1', { id: 'principal:veyra-motorsport', role: 'principal' });
  store.setSeat(room.id, 'p1', { id: 'driver:tilda-voss', role: 'driver' });
  db.close();

  db = new Database(path);
  store = new RoomStore(db);
  expect(db.get('PRAGMA user_version')).toEqual({ user_version: MIGRATIONS.length });
  expect(store.findRoom('ABCD')).toEqual(room);
  expect(store.players(room.id)).toEqual([{ id: 'p1', name: 'Luke', tokenHash: 'h1', seatId: 'driver:tilda-voss' }]);
  const season = store.currentSeason(room.id);
  const field = racingField(season);
  expect([season.number, field.teams.length, field.drivers.length]).toEqual([1, TEAMS_IN_RACE, 2 * TEAMS_IN_RACE]);
  expect(season.teams.length).toBeGreaterThan(TEAMS_IN_RACE);

  store.removePlayer('p1');
  expect(db.all('SELECT * FROM roles')).toEqual([]);
  db.close();
});

test('drivers from before there were skills are as good at everything as their pace was', () => {
  const path = file();
  const old = new Database(path, MIGRATIONS.slice(0, 4));
  old.run("INSERT INTO rooms (id, code, phase, created_at) VALUES (1, 'ABCD', 'lobby', 0)");
  old.run('INSERT INTO seasons (id, room_id, number, started_at) VALUES (1, 1, 1, 0)');
  old.run("INSERT INTO teams (season_id, id, position, name, short, colour_1, colour_2) VALUES (1, 't', 0, 'T', 'T', '#000000', '#ffffff')");
  old.run("INSERT INTO drivers (season_id, id, team_id, position, name, code, number, pace, consistency) VALUES (1, 'd', 't', 0, 'D', 'D', 7, 80, 90)");
  old.close();
  const db = new Database(path);
  const store = new RoomStore(db);
  const [driver] = store.currentSeason(1).drivers;
  expect(driver).toEqual({ id: 'd', teamId: 't', seat: 1, name: 'D', code: 'D', number: 7, skills: averageSkills(16, 18), traits: [] });
  // And they still are in the next season.
  store.beginSeason(1, { laps: 3, tracks: ['monza'] });
  expect(store.currentSeason(1).drivers).toEqual([driver]);
  db.close();
});

test('a season from when driver ids had their team in them goes on: drivers, seats people hold, races and points', () => {
  const path = file();
  const old = new Database(path, MIGRATIONS.slice(0, 5));
  old.run("INSERT INTO rooms (id, code, phase, created_at) VALUES (1, 'ABCD', 'lobby', 0)");
  old.run('INSERT INTO seasons (id, room_id, number, started_at) VALUES (1, 1, 1, 0)');
  for (const [i, team] of ['veyra-motorsport', 'made-up'].entries())
    old.run("INSERT INTO teams (season_id, id, position, name, short, colour_1, colour_2) VALUES (1, ?, ?, 'T', 'T', '#000000', '#ffffff')", team, i);
  // The last one isn't in data/driverIds.json, and keeps their id.
  const ids = [['veyra-motorsport-1', 'veyra-motorsport'], ['veyra-motorsport-2', 'veyra-motorsport'], ['somebody', 'made-up']] as const;
  for (const [i, [id, team]] of ids.entries())
    old.run("INSERT INTO drivers (season_id, id, team_id, position, name, code, number, pace, consistency) VALUES (1, ?, ?, ?, 'D', 'D', ?, 80, 90)", id, team, i, i);
  for (const [player, seat] of [['p1', 'driver:veyra-motorsport-2'], ['p2', 'principal:veyra-motorsport']] as const) {
    old.run('INSERT INTO players (id, room_id, name, token_hash, joined_at) VALUES (?, 1, ?, ?, 0)', player, player, player);
    old.run("INSERT INTO roles (room_id, seat_id, role, player_id) VALUES (1, ?, 'driver', ?)", seat, player);
  }
  const entry = ([driverId, teamId]: readonly [string, string]) => ({ driverId, teamId, name: 'D', strategy: { start: 'soft', stops: [] } });
  const setup = { seed: 4294967295, trackId: 'a', laps: 3, weather: { rain: [0.1, 1 / 3] }, entries: [ids[1], ids[2], ids[0]].map(entry) };
  const results = [0, 1, 2].map((car) => ({ car, position: car + 1, totalTime: 100 + car }));
  old.run("INSERT INTO races (id, season_id, sim, setup, results, status, started_at, round) VALUES ('r', 1, 's', ?, ?, 'finished', 0, 0)", JSON.stringify(setup), JSON.stringify(results));
  old.close();

  const db = new Database(path);
  const store = new RoomStore(db);
  const { drivers } = store.currentSeason(1);
  expect(drivers.map((d) => [d.id, d.teamId, d.seat])).toEqual([['marek-oduya', 'veyra-motorsport', 1], ['tilda-voss', 'veyra-motorsport', 2], ['somebody', 'made-up', 1]]);
  expect(store.players(1).map((p) => p.seatId)).toEqual(['driver:tilda-voss', 'principal:veyra-motorsport']);
  const races = new RaceStore(db);
  const [tilda, somebody, marek] = setup.entries;
  expect(races.load('r')!.setup).toEqual({
    ...setup,
    entries: [{ ...tilda, driverId: 'tilda-voss', seat: 2 }, { ...somebody, seat: 1 }, { ...marek, driverId: 'marek-oduya', seat: 1 }],
  });
  expect(standings(drivers, races.rounds(1), (e) => e.driverId).map((d) => [d.id, d.points])).toEqual([['tilda-voss', 25], ['somebody', 18], ['marek-oduya', 15]]);
  store.beginSeason(1, { laps: 3, tracks: ['a'] });
  expect(store.currentSeason(1).drivers).toEqual(drivers);
  db.close();
});

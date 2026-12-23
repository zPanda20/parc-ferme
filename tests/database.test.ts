import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { Database } from '../server/src/db/database';
import { MIGRATIONS } from '../server/src/db/migrations';
import { racingField, RoomStore } from '../server/src/db/roomStore';
import { averageSkills } from '../shared/drivers';
import { TEAMS_IN_RACE } from '../shared/protocol';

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
  store.setSeat(room.id, 'p1', { id: 'driver:veyra-motorsport-2', role: 'driver' });
  db.close();

  db = new Database(path);
  store = new RoomStore(db);
  expect(db.get('PRAGMA user_version')).toEqual({ user_version: MIGRATIONS.length });
  expect(store.findRoom('ABCD')).toEqual(room);
  expect(store.players(room.id)).toEqual([{ id: 'p1', name: 'Luke', tokenHash: 'h1', seatId: 'driver:veyra-motorsport-2' }]);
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
  expect(driver).toEqual({ id: 'd', teamId: 't', name: 'D', code: 'D', number: 7, skills: averageSkills(16, 18), traits: [] });
  // And they still are in the next season.
  store.beginSeason(1, { laps: 3, tracks: ['monza'] });
  expect(store.currentSeason(1).drivers).toEqual([driver]);
  db.close();
});

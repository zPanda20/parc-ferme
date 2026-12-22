import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { Database } from '../server/src/db/database';
import { MIGRATIONS } from '../server/src/db/migrations';
import { RoomStore } from '../server/src/db/roomStore';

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
  store.setSeat(room.id, 'p1', { id: 'principal:solvane', role: 'principal' });
  store.setSeat(room.id, 'p1', { id: 'driver:tilda-voss', role: 'driver' });
  db.close();

  db = new Database(path);
  store = new RoomStore(db);
  expect(db.get('PRAGMA user_version')).toEqual({ user_version: MIGRATIONS.length });
  expect(store.findRoom('ABCD')).toEqual(room);
  expect(store.players(room.id)).toEqual([{ id: 'p1', name: 'Luke', tokenHash: 'h1', seatId: 'driver:tilda-voss' }]);
  const season = store.currentSeason(room.id);
  expect([season.number, season.teams.length, season.drivers.length]).toEqual([1, 10, 20]);

  store.removePlayer('p1');
  expect(db.all('SELECT * FROM roles')).toEqual([]);
  db.close();
});

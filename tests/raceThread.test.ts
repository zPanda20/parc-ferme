import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { startServer, type RunningServer } from '../server/src/app';
import { LAPS } from '../shared/protocol';
import { TestClient } from './helpers';

let server: RunningServer;

beforeEach(async () => {
  const dir = mkdtempSync(join(tmpdir(), 'parc-ferme-'));
  const raceWorker = resolve(import.meta.dirname, 'brokenRaceWorker.ts');
  server = await startServer({ port: 0, clientDir: dir, dbPath: join(dir, 'test.sqlite'), raceSpeed: 4, raceWorker });
});
afterEach(() => server.close());

async function race(laps: number) {
  const host = await TestClient.connect(server.port);
  host.send({ type: 'createRoom', name: 'Luke' });
  await host.next('joined');
  host.send({ type: 'startRace', laps });
  await host.next('raceStart');
  return host;
}

test('a race stuck in an endless loop is called off, and the other rooms never notice', async () => {
  const healthy = await race(LAPS.max);
  const stuck = await race(2);
  const last = await stuck.next('snapshot', (m) => m.tick === 300);

  // While it is stuck, the server answers and the other race goes on.
  const { tick } = await healthy.next('snapshot');
  await healthy.next('snapshot', (m) => m.tick > tick + 600);
  stuck.send({ type: 'pickSeat', seat: null });
  expect((await stuck.next('error')).code).toBe('wrong-phase');

  expect((await stuck.next('error')).code).toBe('server-error');
  expect((await stuck.next('room')).room.phase).toBe('lobby');
  expect(last.tick).toBe(300);
  const { tick: later } = await healthy.next('snapshot');
  await healthy.next('snapshot', (m) => m.tick > later + 100);

  // And the room can race again.
  stuck.send({ type: 'startRace', laps: 1 });
  await stuck.next('snapshot', (m) => m.tick > 400);
});

test('a race that breaks puts its room back in the lobby', async () => {
  const host = await race(3);
  expect((await host.next('error')).code).toBe('server-error');
  expect((await host.next('room')).room.phase).toBe('lobby');
});

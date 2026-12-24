/** The offline game runs the same races as the server. Both in their own threads, from their own worker files. */
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';
import { Track } from 'race-manager-3d-engine';
import { beforeAll, expect, test } from 'vitest';
import { Database } from '../server/src/db/database';
import { qualify } from '../rules/openwheel/qualifying';
import { racingField, RoomStore } from '../server/src/db/roomStore';
import type { OfflineStart } from '../server/src/offline/messages';
import { newSeason } from '../server/src/offline/offlineGame';
import { RaceThread } from '../server/src/race/raceThread';
import { replay } from '../server/src/race/replay';
import { newRaceSetup, publicSetup } from '../server/src/race/setup';
import { newWeather } from '../server/src/race/weather';
import { sim } from '../server/src/sim';
import { linesFor } from '../server/src/sim/lines';
import { linesToJson, pack } from '../server/src/sim/packedLines';
import type { ServerMessage } from '../shared/protocol';
import type { RaceSetup } from '../shared/race';
import type { Weather } from '../shared/weather';
import { DEFAULT_TRACK, trackDef } from '../shared/track';

const SPEED = 60;
const WORKER = resolve(import.meta.dirname, 'offlineWorkerInNode.ts');
const TSX = pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href;
const field = (seed: number) => racingField(newSeason(seed));

let linesUrl = '';
beforeAll(async () => {
  const json = linesToJson(pack(await linesFor(new Track(trackDef(DEFAULT_TRACK)))));
  linesUrl = `data:application/json;base64,${Buffer.from(json).toString('base64')}`;
});

const of = <T extends ServerMessage['type']>(log: ServerMessage[], type: T) =>
  log.filter((m): m is Extract<ServerMessage, { type: T }> => m.type === type);

/** Everything the offline worker says, up to the end of the race. */
function offline(
  options: Partial<OfflineStart>,
  heard: (message: ServerMessage, worker: Worker) => void = () => undefined,
): Promise<ServerMessage[]> {
  const worker = new Worker(WORKER, { execArgv: ['--import', TSX] });
  const log: ServerMessage[] = [];
  return new Promise<ServerMessage[]>((done, fail) => {
    worker.on('error', fail);
    worker.on('message', (m: ServerMessage) => {
      log.push(m);
      heard(m, worker);
      if (m.type === 'raceEnd') done(log);
      if (m.type === 'error') fail(new Error('The offline race broke.'));
    });
    const start: OfflineStart = {
      type: 'offlineStart',
      trackId: DEFAULT_TRACK,
      laps: 1,
      driverId: null,
      linesUrl,
      weather: 'dry',
      speed: SPEED,
      ...options,
    };
    worker.postMessage(start);
  }).finally(() => worker.terminate());
}

/** The same from a race on the server. */
async function online(seed: number, weather: Weather): Promise<{ log: ServerMessage[]; setup: RaceSetup }> {
  const log: ServerMessage[] = [];
  let setup = newRaceSetup(field(seed), DEFAULT_TRACK, 1, seed, undefined, newWeather(weather, seed));
  await new Promise<void>((done, fail) => {
    const options = {
      setup,
      speed: SPEED,
      qualifying: true,
      failed: fail,
      send: (message: ServerMessage) => void log.push(message),
      finished(tick: number, results: Extract<ServerMessage, { type: 'raceEnd' }>['results']) {
        log.push({ type: 'raceEnd', tick, results });
        done();
      },
    };
    RaceThread.create(options).then((thread) => {
      ({ setup } = thread);
      thread.start();
    }, fail);
  });
  return { log, setup };
}

test.each([[1, 'dry'], [2, 'wet'], [3, 'dry']] as const)('seed %i (%s) gives the same race offline as on the server', async (seed, weather) => {
  const [here, { log: there, setup }] = await Promise.all([offline({ seed, weather }), online(seed, weather)]);
  expect(of(here, 'raceStart')[0]!.setup).toEqual(publicSetup(setup));
  expect(of(there, 'snapshot').length).toBeGreaterThan(900);
  for (const type of ['snapshot', 'events', 'raceEnd'] as const) expect(of(here, type)).toEqual(of(there, type));
});

test("a player's command changes the race as it does on the server, and only for their own car", async () => {
  const seed = 4;
  const setup = await qualify(sim, newRaceSetup(field(seed), DEFAULT_TRACK, 1, seed));
  const car = 5;
  const command = { type: 'mode', value: 'push' } as const;
  const log = await offline({ seed, driverId: setup.entries[car]!.driverId }, (m, worker) => {
    if (m.type !== 'raceStart') return;
    worker.postMessage({ type: 'command', ref: 1, car, command });
    worker.postMessage({ type: 'command', ref: 2, car: car + 1, command });
    worker.postMessage({ type: 'command', ref: 3, car: 99, command });
  });
  const answers = of(log, 'commandResult');
  expect(answers).toHaveLength(3);
  expect(answers).toContainEqual({ type: 'commandResult', ref: 2, ok: false, reason: 'not-your-car' });
  expect(answers).toContainEqual({ type: 'commandResult', ref: 3, ok: false, reason: 'no-such-car' });
  const given = answers.find((a) => a.ref === 1)!;
  if (!given.ok) throw new Error('The command was turned down.');

  const end = of(log, 'raceEnd')[0]!;
  const record = { simId: sim.id, setup, lastTick: end.tick };
  const again = await replay(sim, { ...record, commands: [{ ...command, car, tick: given.tick }] });
  expect(end.results).toEqual(again.results());
  const without = await replay(sim, { ...record, commands: [] });
  expect(end.results).not.toEqual(without.results());
});

test('the offline teams and drivers are those of a new room', () => {
  const store = new RoomStore(new Database(':memory:'));
  const { id } = store.createRoom('TEST')!;
  const { teams, drivers } = store.currentSeason(id);
  // But for their chassis and engines, which are drawn for every room.
  const cars = new Map(teams.map(({ id, chassis, engine }) => [id, { chassis, engine }]));
  const season = newSeason();
  season.teams = season.teams.map((t) => ({ ...t, ...cars.get(t.id) }));
  expect(season).toMatchObject({ teams, drivers });
});

test("a player's team gets the chassis and engine they chose, and the race uses them", async () => {
  const seed = 6;
  const { entries } = newRaceSetup(field(seed), DEFAULT_TRACK, 1, seed);
  const { driverId, teamId, chassis, engine } = entries[0]!;
  const car = { chassis: chassis === 'high-downforce' ? 'low-downforce' : 'high-downforce', engine: engine === 'v10' ? 'v12' : 'v10' } as const;
  const log = await offline({ seed, driverId, car });
  const expected = entries.map((e) => (e.teamId === teamId ? { ...e, ...car } : e));
  // The car also counts for the grid.
  const byId = (list: typeof entries) => list.map(({ qualifying: _, ...e }) => e).sort((a, b) => a.driverId.localeCompare(b.driverId));
  expect(byId(of(log, 'raceStart')[0]!.setup.entries)).toEqual(byId(expected));
  expect(of(log, 'room')[0]!.room.teams.find((t) => t.id === teamId)).toMatchObject(car);
});

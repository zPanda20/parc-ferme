import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Track } from 'race-manager-3d-engine';
import { expect, test } from 'vitest';
import { oneLapSkills, oneLapTyre, qualify } from '../rules/openwheel/qualifying';
import { startServer } from '../server/src/app';
import { racingField } from '../server/src/db/roomStore';
import { newSeason } from '../server/src/offline/offlineGame';
import { newRaceSetup } from '../server/src/race/setup';
import { sim } from '../server/src/sim';
import type { RaceSim } from '../shared/liveRace';
import { averageSkills, type Trait } from '../shared/drivers';
import { F, type RaceEntry, type RaceSetup } from '../shared/race';
import { DEFAULT_TRACK, trackDef } from '../shared/track';
import { TestClient } from './helpers';

const setupFor = (seed: number): RaceSetup => newRaceSetup(racingField(newSeason(seed)), DEFAULT_TRACK, 5, seed);
const ids = ({ entries }: RaceSetup) => entries.map((e) => e.driverId);
const car = (i: number, change: Partial<RaceEntry> = {}): RaceEntry => ({ driverId: `d${i}`, teamId: `t${i}`, seat: 1, name: `D${i}`, code: `D${i}`, number: i, skills: averageSkills(), traits: [], ...change });

test('every car is on the grid once, quickest first, and the same seed gives the same grid', async () => {
  const setup = setupFor(1);
  const [one, again] = [await qualify(sim, setup), await qualify(sim, setup)];
  expect(again).toEqual(one);
  expect(ids(one).toSorted()).toEqual(ids(setup).toSorted());
  const times = one.entries.map((e) => e.qualifying ?? Infinity);
  expect(times).toEqual(times.toSorted((a, b) => a - b));
  expect(times.filter((t) => t > 35 && t < 80).length).toBeGreaterThan(20);
  // Apart from the order and the times, nothing about the race has changed.
  expect({ ...one, entries: [] }).toEqual({ ...setup, entries: [] });
  expect(one.entries.every(({ qualifying: _, ...e }) => setup.entries.some((o) => JSON.stringify(o) === JSON.stringify(e)))).toBe(true);
});

test('each car is alone on the road, on the best tyres for the lap', async () => {
  const seen: RaceSetup[] = [];
  const watched: RaceSim = { ...sim, create: (setup) => (seen.push(setup), sim.create(setup)) };
  const water = 0.8;
  await qualify(watched, { seed: 1, trackId: DEFAULT_TRACK, laps: 5, weather: { rain: [[0, water], [0.5, 0]], water, drift: 0.2 }, entries: [car(1), car(2, { strategy: { start: 'hard', stops: [] } })] });
  expect(seen.map((s) => s.entries.map((e) => [e.driverId, e.strategy?.start]))).toEqual([[['d1', 'wet']], [['d2', 'wet']]]);
  expect([0, 0.3, 1].map(oneLapTyre)).toEqual(['soft', 'intermediate', 'wet']);
});

const LAP = new Track(trackDef(DEFAULT_TRACK)).lapLength;

/** A stand-in: each car's flying lap takes as long as it is told to (s), or it breaks down before it (null). */
function fake(times: Record<string, number | null>): RaceSim {
  const create = (setup: RaceSetup) => {
    const time = times[setup.entries[0]!.driverId]!;
    const race = {
      info: { stride: 40 },
      tick: 0,
      get finished() {
        return race.tick > 6000;
      },
      step: () => (race.tick++, { events: [], rejected: [] }),
      writeFrame(out: Float32Array) {
        const s = race.tick / 60;
        const lap = time === null || s < 10 ? 1 : s < 10 + time ? 2 : 3;
        out.set(new Float32Array(40));
        out[F.lap] = lap;
        out[F.speed] = 50;
        out[F.progress] = (lap - 1) * LAP + (lap === 2 ? s - 10 : lap === 3 ? s - 10 - time! : 0) * 50;
      },
      dispose: () => undefined,
    };
    return Promise.resolve(race as unknown as Awaited<ReturnType<RaceSim['create']>>);
  };
  return { ...sim, create };
}

test('laps count to the thousandth, a tie goes to whoever was first, and no time means the back, for 10 to 40 cars', async () => {
  const grid = await qualify(fake({ d1: 30, d2: null, d3: 29.504, d4: 30, d5: 29.501 }), { seed: 1, trackId: DEFAULT_TRACK, laps: 5, entries: [1, 2, 3, 4, 5].map((i) => car(i)) });
  expect(grid.entries.map((e) => [e.driverId, e.qualifying])).toEqual([['d5', 29.501], ['d3', 29.504], ['d1', 30], ['d4', 30], ['d2', null]]);
  for (const count of [10, 24, 40]) {
    const entries = Array.from({ length: count }, (_, i) => car(i));
    const sims = fake(Object.fromEntries(entries.map((e, i) => [e.driverId, i % 7 ? 30 + ((i * 13) % count) / 100 : null])));
    const setup = { seed: 1, trackId: DEFAULT_TRACK, laps: 5, entries };
    expect(ids(await qualify(sims, setup)).toSorted()).toEqual(ids(setup).toSorted());
  }
});

test('hotlappers are quicker over one lap, and bottlejobs slower', async () => {
  const lap = async (traits: Trait[]) => {
    const setup = { seed: 7, trackId: DEFAULT_TRACK, laps: 5, entries: [car(1, { traits })] };
    return (await qualify(sim, setup)).entries[0]!.qualifying!;
  };
  const [hot, plain, bottled] = [await lap(['hotlapper']), await lap([]), await lap(['bottlejob'])];
  expect(hot).toBeLessThan(plain - 0.05);
  expect(bottled).toBeGreaterThan(plain + 0.05);
  // Only for that lap: the entry keeps its own skills.
  expect(oneLapSkills(car(1))).toEqual(averageSkills());
});

test('a room qualifies before its race, and says that it is busy', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'parc-ferme-'));
  const server = await startServer({ port: 0, clientDir: dir, dbPath: join(dir, 'test.sqlite'), raceSpeed: 40 });
  try {
    const host = await TestClient.connect(server.port);
    host.send({ type: 'createRoom', name: 'Luke' });
    await host.next('joined');
    host.send({ type: 'startRace', laps: 1 });
    expect((await host.next('room', (m) => !m.room.trackReady)).room.phase).toBe('lobby');
    host.send({ type: 'startRace', laps: 1 });
    expect((await host.next('error')).code).toBe('wrong-phase');
    const { setup } = await host.next('raceStart');
    const times = setup.entries.map((e) => e.qualifying ?? Infinity);
    expect(setup.entries).toHaveLength(24);
    expect(times).toEqual(times.toSorted((a, b) => a - b));
    expect(times[0]).toBeLessThan(Infinity);
    expect((await host.next('room')).room).toMatchObject({ phase: 'racing', trackReady: true });
    host.close();
  } finally {
    await server.close();
  }
});

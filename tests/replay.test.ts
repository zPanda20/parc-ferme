import { expect, test } from 'vitest';
import { Database } from '../server/src/db/database';
import { racingField, RoomStore } from '../server/src/db/roomStore';
import { replay, type RaceRecord } from '../server/src/race/replay';
import { newRaceSetup } from '../server/src/race/setup';
import { sim } from '../server/src/sim';
import type { LiveRace, RaceSim } from '../shared/liveRace';
import { DEFAULT_TRACK } from '../shared/track';

function record(lastTick: number): RaceRecord {
  const store = new RoomStore(new Database(':memory:'));
  const season = store.currentSeason(store.createRoom('ABCD')!.id);
  return { simId: sim.id, setup: newRaceSetup(racingField(season), DEFAULT_TRACK, 1, 3), commands: [], lastTick };
}

/** The real simulation, but a caller that goes on after the end gets an error instead of hanging the tests. */
const watched: RaceSim = {
  ...sim,
  async create(setup) {
    const race = await sim.create(setup);
    let extra = 0;
    return new Proxy(race, {
      get(target, key) {
        if (key === 'step' && target.finished && ++extra > 5) throw new Error('Still stepping a race that is over.');
        const value = Reflect.get(target, key, target) as unknown;
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
  },
};

test('a replay ends when the race does, even if the record says it lasted longer', async () => {
  const race = await replay(watched, record(1_000_000));
  expect(race.finished).toBe(true);
  expect(race.tick).toBeLessThan(10_000);
  expect(race.results()).toHaveLength(24);
});

test('a race that is over says so instead of standing still', async () => {
  const race: LiveRace = await replay(watched, record(1_000_000));
  expect(() => race.step([])).toThrow(/was over/);
});

test('a replay stops where the record does, and leaves room for the live races', async () => {
  let others = 0;
  const timer = setInterval(() => others++, 1);
  const race = await replay(sim, record(2000));
  clearInterval(timer);
  expect(race.tick).toBe(2000);
  race.dispose();
  expect(others).toBeGreaterThan(3);
});

/** A race thread whose cars come home in grid order after one tick, for tests about what happens between races. */
import { BASE_STRIDE } from 'race-manager-3d-engine';
import { serveRace } from '../server/src/race/serveRace';
import type { CarResult } from '../shared/race';

await serveRace({
  id: 'instant',
  prepare: () => Promise.resolve(),
  create({ trackId, seed, laps, entries }) {
    let tick = 0;
    const results = entries.map(
      (_, car): CarResult => ({
        car,
        position: car + 1,
        finishTime: 60 + car,
        penalty: 0,
        totalTime: 60 + car,
        lapsDown: 0,
        lapTimes: [],
        bestLap: null,
        gridPosition: car + 1,
        status: 'finished',
      }),
    );
    return Promise.resolve({
      info: {
        trackId, seed, laps, rules: 'instant', weather: 'dry', carCount: entries.length,
        frameDt: 1 / 30, frameTicks: 2, stride: BASE_STRIDE, channels: [], routes: [], startTime: 0, splitStep: 50,
      },
      get tick() {
        return tick;
      },
      get finished() {
        return tick > 0;
      },
      step() {
        tick++;
        return { events: [], rejected: [] };
      },
      writeFrame: (out) => void out.fill(0),
      results: () => results,
      firstReach: () => [],
      dispose() {},
    });
  },
});

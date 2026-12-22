/** Inside a race's thread: runs the race and talks to raceThread.ts. */
import { parentPort, workerData } from 'node:worker_threads';
import type { RaceSim } from '../../../shared/liveRace';
import { TICK_RATE, type RaceSetup } from '../../../shared/race';
import { RaceLoop } from './raceLoop';
import type { FromRace, ToRace } from './raceThread';

export async function serveRace(sim: RaceSim): Promise<void> {
  const { setup, speed } = workerData as { setup: RaceSetup; speed: number };
  const tell = (message: FromRace) => parentPort!.postMessage(message);
  const race = await sim.create(setup);
  let reached = 0;
  let askedAt = -Infinity;
  const loop = new RaceLoop({
    race,
    speed,
    send(message) {
      // Once a second will do: the snapshots someone gets when they join cover the last three.
      let news: number[] = [];
      if (race.tick >= askedAt + TICK_RATE) {
        askedAt = race.tick;
        news = race.firstReach().slice(reached);
        reached += news.length;
      }
      tell({ type: 'send', tick: race.tick, message, reached: news });
    },
    finished: (tick, results) => tell({ type: 'finished', tick, results }),
    failed: (error) => tell({ type: 'failed', error }),
  });
  parentPort!.on('message', (m: ToRace) => {
    if (m.type === 'start') return loop.start();
    tell({ type: 'command', ref: m.ref, command: loop.running ? loop.command(m.car, m.body) : null });
  });
  tell({ type: 'ready', info: race.info });
}

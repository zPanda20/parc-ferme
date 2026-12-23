/** Inside a race's thread on the server: runs the race and talks to raceThread.ts. */
import { parentPort, workerData } from 'node:worker_threads';
import type { RaceSim } from '../../../shared/liveRace';
import { hostRace, type HostedRace } from './hostRace';

export const serveRace = (sim: RaceSim): Promise<void> =>
  hostRace(sim, workerData as HostedRace, {
    post: (message) => parentPort!.postMessage(message),
    listen: (receive) => parentPort!.on('message', receive),
  });

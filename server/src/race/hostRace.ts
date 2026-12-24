/** One race in a thread of its own, seen from inside. The same on the server (serveRace.ts) and in a browser (../offline). */
import { qualify } from '../../../rules/openwheel/qualifying';
import type { RaceSim } from '../../../shared/liveRace';
import type { ServerMessage } from '../../../shared/protocol';
import {
  TICK_RATE,
  type CarResult,
  type CommandBody,
  type RaceCommand,
  type RaceSetup,
  type TimelineInfo,
} from '../../../shared/race';
import { RaceLoop } from './raceLoop';

/** What the server tells the thread. */
export type ToRace = { type: 'start' } | { type: 'command'; ref: number; car: number; body: CommandBody };

/** What the thread tells the server. */
export type FromRace =
  /** `setup`: with the grid from qualifying, if there was one. */
  | { type: 'ready'; info: TimelineInfo; setup: RaceSetup }
  /** Something for the clients. `reached` adds to RacePast.firstReach. */
  | { type: 'send'; tick: number; message: ServerMessage; reached: number[] }
  /** The command as it was stamped, or null if the race was over. */
  | { type: 'command'; ref: number; command: RaceCommand | null }
  | { type: 'finished'; tick: number; results: CarResult[] }
  | { type: 'failed'; error: unknown };

/** The way to whoever started the thread. */
export interface RacePort {
  post(message: FromRace): void;
  listen(receive: (message: ToRace) => void): void;
}

export interface HostedRace {
  setup: RaceSetup;
  /** 1 is real time. */
  speed: number;
  /** Drive qualifying first: the entries are in the order they go out, and it makes the grid. Without it they are the grid. */
  qualifying?: boolean;
}

export async function hostRace(sim: RaceSim, { setup: asked, speed, qualifying }: HostedRace, port: RacePort): Promise<void> {
  const setup = qualifying ? await qualify(sim, asked) : asked;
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
      port.post({ type: 'send', tick: race.tick, message, reached: news });
    },
    finished: (tick, results) => port.post({ type: 'finished', tick, results }),
    failed: (error) => port.post({ type: 'failed', error }),
  });
  port.listen((m) => {
    if (m.type === 'start') return loop.start();
    port.post({ type: 'command', ref: m.ref, command: loop.running ? loop.command(m.car, m.body) : null });
  });
  port.post({ type: 'ready', info: race.info, setup });
}

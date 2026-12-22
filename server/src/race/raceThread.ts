/**
 * One race in a thread of its own (raceWorker.ts), seen from the server. Whatever goes wrong in a
 * race, even an endless loop, stays in its thread: the other rooms go on, and a race that has gone
 * silent is called off.
 */
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';
import type { ServerMessage } from '../../../shared/protocol';
import {
  TICK_RATE,
  type CarResult,
  type CommandBody,
  type RaceCommand,
  type RaceEvent,
  type RacePast,
  type RaceSetup,
  type TimelineInfo,
} from '../../../shared/race';

/** What the server tells the thread. */
export type ToRace = { type: 'start' } | { type: 'command'; ref: number; car: number; body: CommandBody };

/** What the thread tells the server. */
export type FromRace =
  | { type: 'ready'; info: TimelineInfo }
  /** Something for the clients. `reached` adds to RacePast.firstReach. */
  | { type: 'send'; tick: number; message: ServerMessage; reached: number[] }
  /** The command as it was stamped, or null if the race was over. */
  | { type: 'command'; ref: number; command: RaceCommand | null }
  | { type: 'finished'; tick: number; results: CarResult[] }
  | { type: 'failed'; error: unknown };

export const RACE_WORKER = resolve(import.meta.dirname, 'raceWorker.ts');
const TSX = pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href;

/** A race says something 15 times a second. After this many seconds of silence it is stuck. */
const SILENCE = 10;
/** What someone who joins in the middle gets to start with. More than a client buffers. */
const HISTORY_TICKS = 3 * TICK_RATE;

export interface RaceThreadOptions {
  setup: RaceSetup;
  /** 1 is real time. */
  speed: number;
  /** The file the thread runs. Another one is for tests. */
  worker?: string;
  send(message: ServerMessage): void;
  finished(tick: number, results: CarResult[]): void;
  /** The race broke or got stuck. It has stopped. */
  failed(error: unknown): void;
}

export class RaceThread {
  /** The last tick heard of. */
  tick = 0;
  private readonly events: RaceEvent[] = [];
  private readonly firstReach: number[] = [];
  private history: { tick: number; message: ServerMessage }[] = [];
  /** Commands sent and not stamped yet, by `ref`. */
  private readonly asked = new Map<number, (command: RaceCommand | null) => void>();
  private refs = 0;
  private watch: NodeJS.Timeout | null = null;
  private silent = 0;
  private over = false;

  private constructor(
    private readonly worker: Worker,
    readonly info: TimelineInfo,
    private readonly options: RaceThreadOptions,
  ) {
    worker.on('message', (message: FromRace) => this.receive(message));
    worker.on('error', (error) => this.fail(error));
    worker.on('exit', () => this.fail(new Error('The race thread ended.')));
  }

  /** Sets the race up. It waits for start(). */
  static async create(options: RaceThreadOptions): Promise<RaceThread> {
    const { setup, speed } = options;
    const worker = new Worker(options.worker ?? RACE_WORKER, {
      workerData: { setup, speed },
      execArgv: ['--import', TSX],
      resourceLimits: { maxOldGenerationSizeMb: 256, maxYoungGenerationSizeMb: 8 },
    });
    const info = await new Promise<TimelineInfo>((ready, fail) => {
      const settle = (how: () => void) => {
        worker.off('message', first).off('error', fail).off('exit', ended);
        how();
      };
      const first = (m: FromRace) =>
        settle(() => {
          if (m.type === 'ready') ready(m.info);
          else fail(m.type === 'failed' ? m.error : new Error(`Unexpected '${m.type}' from the race thread.`));
        });
      const ended = () => settle(() => fail(new Error('The race thread ended before the race was ready.')));
      worker.on('message', first).on('error', fail).on('exit', ended);
    });
    return new RaceThread(worker, info, options);
  }

  /** For someone who joins now. */
  get past(): RacePast {
    return { events: this.events, firstReach: this.firstReach };
  }

  /** Snapshots and events of the last few seconds. */
  get recent(): ServerMessage[] {
    return this.history.map((h) => h.message);
  }

  start(): void {
    this.tell({ type: 'start' });
    // Counts seconds that this process was awake for. When the computer sleeps, the race does too.
    this.watch = setInterval(() => {
      if (++this.silent > SILENCE) this.fail(new Error(`The race said nothing for ${SILENCE} seconds after tick ${this.tick}.`));
    }, 1000);
  }

  /** Puts a command in for the next tick. Gives it back with its stamp, or null if the race is over. */
  command(car: number, body: CommandBody): Promise<RaceCommand | null> {
    if (this.over) return Promise.resolve(null);
    const ref = ++this.refs;
    return new Promise((answer) => {
      this.asked.set(ref, answer);
      this.tell({ type: 'command', ref, car, body });
    });
  }

  /** Ends the thread, even in the middle of an endless loop. */
  stop(): void {
    if (this.over) return;
    this.over = true;
    if (this.watch) clearInterval(this.watch);
    for (const answer of this.asked.values()) answer(null);
    this.asked.clear();
    void this.worker.terminate();
  }

  private tell(message: ToRace): void {
    this.worker.postMessage(message);
  }

  private fail(error: unknown): void {
    if (this.over) return;
    this.stop();
    this.options.failed(error);
  }

  private receive(m: FromRace): void {
    if (this.over) return;
    this.silent = 0;
    switch (m.type) {
      case 'send':
        this.tick = m.tick;
        this.firstReach.push(...m.reached);
        if (m.message.type === 'events') this.events.push(...m.message.events);
        this.history.push({ tick: m.tick, message: m.message });
        while (this.history[0]!.tick < m.tick - HISTORY_TICKS) this.history.shift();
        return this.options.send(m.message);
      case 'command':
        this.asked.get(m.ref)?.(m.command);
        this.asked.delete(m.ref);
        return;
      case 'finished':
        this.tick = m.tick;
        this.stop();
        return this.options.finished(m.tick, m.results);
      case 'failed':
        return this.fail(m.error);
    }
  }
}

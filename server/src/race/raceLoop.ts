/** Runs one race in real time: steps it, sends what clients need, and stamps commands. */
import type { LiveRace } from '../../../shared/liveRace';
import type { ServerMessage } from '../../../shared/protocol';
import {
  encodeFrame,
  FRAME_STRIDE,
  SNAPSHOT_TICKS,
  TICK_RATE,
  type CarResult,
  type CommandBody,
  type RaceCommand,
} from '../../../shared/race';

const TIMER_MS = 1000 / TICK_RATE;
/** After a hiccup, catch up at most this much at once. Any more and the race just runs late. */
const MAX_CATCH_UP_TICKS = TICK_RATE / 2;
/** What someone who joins in the middle gets to start with. More than a client buffers. */
const HISTORY_TICKS = 3 * TICK_RATE;

export interface RaceLoopOptions {
  race: LiveRace;
  cars: number;
  /** 1 is real time. */
  speed: number;
  send(message: ServerMessage): void;
  finished(tick: number, results: CarResult[]): void;
  /** The simulation threw. The loop has stopped. */
  failed(error: unknown): void;
}

export class RaceLoop {
  private readonly frame: Float32Array;
  private pending: RaceCommand[] = [];
  private history: { tick: number; message: ServerMessage }[] = [];
  private timer: NodeJS.Timeout | null = null;
  private owed = 0;
  private last = 0;

  constructor(private readonly options: RaceLoopOptions) {
    this.frame = new Float32Array(options.cars * FRAME_STRIDE);
  }

  get tick(): number {
    return this.options.race.tick;
  }

  get running(): boolean {
    return this.timer !== null;
  }

  /** Snapshots and events of the last few seconds. */
  get recent(): ServerMessage[] {
    return this.history.map((h) => h.message);
  }

  start(): void {
    this.sendSnapshot();
    this.last = performance.now();
    this.timer = setInterval(() => this.catchUp(), TIMER_MS);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Puts a command in for the next tick and returns it with its stamp. */
  command(car: number, body: CommandBody): RaceCommand {
    const command: RaceCommand = { ...body, car, tick: this.tick + 1 };
    this.pending.push(command);
    return command;
  }

  private catchUp(): void {
    const now = performance.now();
    const { speed } = this.options;
    this.owed = Math.min(this.owed + ((now - this.last) / TIMER_MS) * speed, MAX_CATCH_UP_TICKS * speed);
    this.last = now;
    try {
      while (this.owed >= 1 && this.running) {
        this.owed--;
        this.step();
      }
    } catch (error) {
      this.stop();
      this.options.failed(error);
    }
  }

  private step(): void {
    const { race } = this.options;
    const commands = this.pending;
    this.pending = [];
    const events = race.step(commands);
    const applied = commands.map(({ tick, car, ...command }) => ({ tick, type: 'command', cars: [car], command }));
    if (events.length + applied.length > 0) this.send({ type: 'events', events: [...applied, ...events] });
    if (race.tick % SNAPSHOT_TICKS === 0 || race.finished) this.sendSnapshot();
    if (race.finished) {
      this.stop();
      this.options.finished(race.tick, race.results());
    }
  }

  private sendSnapshot(): void {
    this.options.race.writeFrame(this.frame);
    this.send({ type: 'snapshot', tick: this.tick, cars: encodeFrame(this.frame) });
  }

  private send(message: ServerMessage): void {
    this.history.push({ tick: this.tick, message });
    while (this.history[0]!.tick < this.tick - HISTORY_TICKS) this.history.shift();
    this.options.send(message);
  }
}

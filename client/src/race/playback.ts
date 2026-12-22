/**
 * Plays the race a little behind live, so there is always a next snapshot to move towards and
 * a moment's warning of what is about to happen. No screen code here, so tests can run it.
 */
import { TimelineBuffer } from 'race-manager-3d-engine';
import {
  decodeFrame,
  SNAPSHOT_TICKS,
  TICK_RATE,
  type CarResult,
  type RaceEvent,
  type RacePast,
  type TimelineInfo,
} from '../../../shared/race';

/** How far behind live, in ticks (1.5 s). */
export const DELAY_TICKS = 1.5 * TICK_RATE;
/** Off by more than this (1 s): jump instead of easing back. */
const JUMP_TICKS = TICK_RATE;
/** Off by less than this: play at normal speed. */
const CLOSE_TICKS = 2;
/** Catch up or wait by playing up to this much faster or slower. */
const MAX_EASE = 0.08;
/** The best arrival of the last few seconds sets the clock, so one late packet doesn't. */
const CLOCK_WINDOW_MS = 4000;

export class Playback {
  /** The race as received so far. Read it at `time` with the engine's sampleCar(), standingsAt()... */
  readonly buffer: TimelineBuffer;
  /** What to show, in ticks. Not whole. Never goes back, and never past the latest snapshot. */
  tick = -1;
  /** Where playback should be. It may run ahead of the snapshots, or start before the first one. */
  private clock = NaN;
  private started = false;
  /** Not shown yet, in order of tick. */
  private events: RaceEvent[] = [];
  private lastEventTick = -1;
  private endTick = Infinity;
  /** The live tick at time 0, as each recent snapshot's arrival suggests. */
  private arrivals: { at: number; offset: number }[] = [];
  private lastNow = 0;

  constructor(
    private readonly info: TimelineInfo,
    past: RacePast,
  ) {
    this.buffer = new TimelineBuffer(info, SNAPSHOT_TICKS, { events: [], firstReach: past.firstReach });
    this.addEvents(past.events);
  }

  /** What to show, in seconds of race time. */
  get time(): number {
    return Math.max(0, this.tick) / TICK_RATE;
  }

  /** The latest tick there is a picture of. */
  private get lastTick(): number {
    return (this.buffer.frameCount - 1) * SNAPSHOT_TICKS;
  }

  /** `now` is performance.now(). Snapshots already seen (after a reconnect) are ignored. */
  addSnapshot(tick: number, wire: readonly number[], now: number): void {
    if (tick <= this.lastTick) return;
    this.buffer.addFrame(tick, decodeFrame(wire, this.info.stride));
    this.started = true;
    this.arrivals.push({ at: now, offset: tick - (now / 1000) * TICK_RATE });
    while (this.arrivals[0]!.at < now - CLOCK_WINDOW_MS) this.arrivals.shift();
  }

  /** All events of one tick arrive together. Those already seen are ignored. */
  addEvents(events: readonly RaceEvent[]): void {
    const fresh = events.filter((e) => e.tick > this.lastEventTick);
    this.buffer.addEvents(fresh);
    this.events.push(...fresh);
    this.lastEventTick = fresh.at(-1)?.tick ?? this.lastEventTick;
  }

  /** The race has ended: play up to the last picture and stop. */
  end(results: CarResult[]): void {
    this.buffer.finish(results);
    this.endTick = this.lastTick;
  }

  get ended(): boolean {
    return this.tick >= this.endTick;
  }

  /** Moves playback on to time `now`. Returns the events that have come due, in order. */
  advance(now: number): RaceEvent[] {
    if (!this.started) return [];
    const live = Math.max(...this.arrivals.map((a) => a.offset)) + (now / 1000) * TICK_RATE;
    const target = live - DELAY_TICKS;
    const passed = ((now - this.lastNow) / 1000) * TICK_RATE;
    this.lastNow = now;

    const off = target - (this.clock + passed);
    if (!(Math.abs(off) <= JUMP_TICKS)) this.clock = target; // Also the first time, when it is NaN.
    else if (Math.abs(off) < CLOSE_TICKS) this.clock += passed;
    else this.clock += passed * (1 + Math.max(-MAX_EASE, Math.min(MAX_EASE, off / TICK_RATE)));
    this.tick = Math.max(this.tick, this.buffer.from * TICK_RATE, Math.min(this.lastTick, this.clock));

    let due = this.ended ? this.events.length : 0;
    while (due < this.events.length && this.events[due]!.tick <= this.tick) due++;
    return this.events.splice(0, due);
  }
}

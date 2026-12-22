/**
 * Plays the race a little behind live, so there is always a next snapshot to move towards and
 * a moment's warning of what is about to happen. No screen code here, so tests can run it.
 */
import { decodeFrame, F, FRAME_STRIDE, TICK_RATE, type RaceEvent } from '../../../shared/race';

/** How far behind live, in ticks (1.5 s). */
export const DELAY_TICKS = 1.5 * TICK_RATE;
/** Off by more than this (1 s): jump instead of easing back. */
const JUMP_TICKS = TICK_RATE;
/** Off by less than this: play at normal speed. */
const CLOSE_TICKS = 2;
/** Catch up or wait by playing up to this much faster or slower. */
const MAX_EASE = 0.08;
const KEEP_TICKS = 10 * TICK_RATE;
/** The best arrival of the last few seconds sets the clock, so one late packet doesn't. */
const CLOCK_WINDOW_MS = 4000;

interface Snapshot {
  tick: number;
  frame: Float32Array;
}

export class Playback {
  /** What to show, in ticks. Not whole. Never goes back, and never past the latest snapshot. */
  tick = -1;
  /** Where playback should be. It may run ahead of the snapshots, or start before the first one. */
  private clock = NaN;
  private snapshots: Snapshot[] = [];
  private events: RaceEvent[] = [];
  private lastEventTick = -1;
  private endTick = Infinity;
  /** The live tick at time 0, as each recent snapshot's arrival suggests. */
  private arrivals: { at: number; offset: number }[] = [];
  private lastNow = 0;

  /** `now` is performance.now(). Snapshots already seen (after a reconnect) are ignored. */
  addSnapshot(tick: number, wire: readonly number[], now: number): void {
    if (tick <= (this.snapshots.at(-1)?.tick ?? -1)) return;
    this.snapshots.push({ tick, frame: decodeFrame(wire) });
    while (this.snapshots[0]!.tick < tick - KEEP_TICKS) this.snapshots.shift();
    this.arrivals.push({ at: now, offset: tick - (now / 1000) * TICK_RATE });
    while (this.arrivals[0]!.at < now - CLOCK_WINDOW_MS) this.arrivals.shift();
  }

  /** All events of one tick arrive together. */
  addEvents(events: readonly RaceEvent[]): void {
    const fresh = events.filter((e) => e.tick > this.lastEventTick);
    this.events.push(...fresh);
    this.lastEventTick = fresh.at(-1)?.tick ?? this.lastEventTick;
  }

  /** The race has ended at `tick`: play up to it and stop. */
  end(tick: number): void {
    this.endTick = tick;
  }

  get ended(): boolean {
    return this.tick >= this.endTick;
  }

  /** Moves playback on to time `now`. Returns the events that have come due, in order. */
  advance(now: number): RaceEvent[] {
    const first = this.snapshots[0];
    const last = this.snapshots.at(-1);
    if (!first || !last) return [];
    const live = Math.max(...this.arrivals.map((a) => a.offset)) + (now / 1000) * TICK_RATE;
    const target = live - DELAY_TICKS;
    const passed = ((now - this.lastNow) / 1000) * TICK_RATE;
    this.lastNow = now;

    const off = target - (this.clock + passed);
    if (!(Math.abs(off) <= JUMP_TICKS)) this.clock = target; // Also the first time, when it is NaN.
    else if (Math.abs(off) < CLOSE_TICKS) this.clock += passed;
    else this.clock += passed * (1 + Math.max(-MAX_EASE, Math.min(MAX_EASE, off / TICK_RATE)));
    this.tick = Math.max(this.tick, first.tick, Math.min(last.tick, this.clock));

    let due = 0;
    while (due < this.events.length && this.events[due]!.tick <= this.tick) due++;
    return this.events.splice(0, due);
  }

  /** Every car's state right now, between the two snapshots around it. */
  sample(out: Float32Array): void {
    const { snapshots, tick } = this;
    let i = snapshots.length - 1;
    while (i > 0 && snapshots[i]!.tick > tick) i--;
    const a = snapshots[i]!;
    const b = snapshots[i + 1] ?? a;
    const span = b.tick - a.tick;
    interpolate(a.frame, b.frame, span ? (tick - a.tick) / span : 0, span / TICK_RATE, out);
  }
}

/** `k` from 0 (a) to 1 (b), which are `seconds` apart. */
function interpolate(a: Float32Array, b: Float32Array, k: number, seconds: number, out: Float32Array): void {
  // Discrete values (lap, flags, mode) stay as they were in `a` until `b` is reached.
  out.set(a);
  if (k <= 0) return;
  for (let o = 0; o < a.length; o += FRAME_STRIDE) {
    const at = (frame: Float32Array, field: number) => frame[o + field]!;
    for (const field of [F.y, F.speed, F.steer, F.progress])
      out[o + field] = at(a, field) + (at(b, field) - at(a, field)) * k;
    const turn = at(b, F.yaw) - at(a, F.yaw);
    out[o + F.yaw] = at(a, F.yaw) + Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
    // A curve that leaves `a` and reaches `b` in the direction each car is travelling.
    out[o + F.x] = hermite(at(a, F.x), at(b, F.x), Math.sin(at(a, F.yaw)) * at(a, F.speed) * seconds, Math.sin(at(b, F.yaw)) * at(b, F.speed) * seconds, k);
    out[o + F.z] = hermite(at(a, F.z), at(b, F.z), Math.cos(at(a, F.yaw)) * at(a, F.speed) * seconds, Math.cos(at(b, F.yaw)) * at(b, F.speed) * seconds, k);
  }
}

function hermite(p0: number, p1: number, m0: number, m1: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p0 + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * p1 + (t3 - t2) * m1;
}

/**
 * A tiny stand-in for race-manager-3d-engine, behind the same interface: cars follow the
 * centreline at a speed set by the corners, their driver and their mode, and pull out to pass.
 * No contact, pits or tyres. It goes away when the engine arrives.
 */
import type { LiveRace, RaceSim } from '../../../shared/liveRace';
import {
  F,
  FLAG,
  FRAME_STRIDE,
  MODES,
  TICK_RATE,
  type CarResult,
  type Mode,
  type RaceCommand,
  type RaceEvent,
  type RaceSetup,
} from '../../../shared/race';
import { createRng } from '../../../shared/rng';
import { Centreline, trackDef } from '../../../shared/track';

const DT = 1 / TICK_RATE;
const LIGHTS_OUT_TICK = 3 * TICK_RATE;
const TOP_SPEED = 84;
const ACCELERATION = 11;
const BRAKING = 26;
const GRIP = 24;
const WHEELBASE = 3.4;
const CAR_LENGTH = 5;
const CAR_WIDTH = 2;
const PASSING_OFFSET = 1.8;

const MODE_PACE: Record<Mode, number> = { push: 1.015, balanced: 1, save: 0.98 };

interface Car {
  progress: number;
  speed: number;
  /** Metres left of the centreline. */
  lateral: number;
  mode: Mode;
  pace: number;
  /** Changes every lap, more for an inconsistent driver. */
  form: number;
  reactionTick: number;
  lap: number;
  lapStartTick: number;
  bestLap: number;
  finishTick: number | null;
}

interface Circuit {
  line: Centreline;
  /** The fastest a perfect car can go at each sample. */
  speeds: Float64Array;
}

const circuits = new Map<string, Circuit>();

function circuit(trackId: string): Circuit {
  let c = circuits.get(trackId);
  if (!c) {
    const line = new Centreline(trackDef(trackId).paths.main.points);
    const speeds = line.curvature.map((k) => Math.min(TOP_SPEED, Math.sqrt(GRIP / Math.max(Math.abs(k), 1e-6))));
    // Brake in time for the next corner. Twice round, so that the start of the lap knows about its end.
    for (let i = 2 * line.count - 1; i >= 0; i--) {
      const next = speeds[(i + 1) % line.count]!;
      speeds[i % line.count] = Math.min(speeds[i % line.count]!, Math.sqrt(next * next + 2 * BRAKING * line.spacing));
    }
    circuits.set(trackId, (c = { line, speeds }));
  }
  return c;
}

class StubRace implements LiveRace {
  tick = 0;
  private readonly cars: Car[];
  private readonly circuit: Circuit;
  private readonly rng: () => number;
  /** Car indices, leader first. */
  private order: number[];
  private finishers: number[] = [];
  private fastestLap = Infinity;

  constructor(private readonly setup: RaceSetup) {
    this.circuit = circuit(setup.trackId);
    this.rng = createRng(setup.seed);
    this.cars = setup.entries.map((e, i) => ({
      progress: -(6 + i * 8),
      speed: 0,
      lateral: i % 2 === 0 ? 3 : -3,
      mode: 'balanced',
      pace: 0.92 + 0.08 * (e.pace / 100),
      form: 0,
      reactionTick: LIGHTS_OUT_TICK + 8 + Math.floor(this.rng() * 18),
      lap: 0,
      lapStartTick: LIGHTS_OUT_TICK,
      bestLap: Infinity,
      finishTick: null,
    }));
    this.order = this.cars.map((_, i) => i);
  }

  get finished(): boolean {
    return this.finishers.length === this.cars.length;
  }

  step(commands: readonly RaceCommand[]): RaceEvent[] {
    this.tick++;
    const events: RaceEvent[] = [];
    for (const c of commands) this.cars[c.car]!.mode = c.value;
    if (this.tick === LIGHTS_OUT_TICK) events.push({ tick: this.tick, type: 'lights-out', cars: [] });

    // Leader first, so that everyone sees where the car ahead has just gone.
    this.order.forEach((index, place) => this.move(index, place > 0 ? this.cars[this.order[place - 1]!]! : null));
    for (const index of this.order) this.crossLine(index, events);
    this.reorder(events);
    return events;
  }

  private move(index: number, ahead: Car | null): void {
    const car = this.cars[index]!;
    if (this.tick < car.reactionTick) return;
    const { line, speeds } = this.circuit;

    let target = line.at(speeds, car.progress) * car.pace * (1 + car.form) * MODE_PACE[car.mode];
    let offset = 0;
    const gap = ahead ? ahead.progress - car.progress : Infinity;
    if (ahead && gap < 35 && !car.finishTick) {
      if (gap > CAR_LENGTH) target *= 1.004; // slipstream
      const beside = Math.abs(ahead.lateral - car.lateral) >= CAR_WIDTH;
      if (gap < CAR_LENGTH + 4 && !beside) target = Math.min(target, ahead.speed);
      offset = ahead.lateral > 0 ? -PASSING_OFFSET : PASSING_OFFSET;
    }
    if (car.finishTick) target *= 0.6;

    const change = target - car.speed;
    car.speed += Math.max(-BRAKING * DT, Math.min(ACCELERATION * (1.15 - car.speed / TOP_SPEED) * DT, change));
    car.lateral += Math.max(-2.5 * DT, Math.min(2.5 * DT, offset - car.lateral));
    car.progress += car.speed * DT;
  }

  private crossLine(index: number, events: RaceEvent[]): void {
    const car = this.cars[index]!;
    const lap = Math.floor(car.progress / this.circuit.line.length) + 1;
    if (lap <= car.lap || car.finishTick) return;
    if (car.lap > 0) {
      const time = (this.tick - car.lapStartTick) * DT;
      car.bestLap = Math.min(car.bestLap, time);
      events.push({ tick: this.tick, type: 'lap', cars: [index], value: time });
      if (time < this.fastestLap) {
        // Everyone's first lap is their best so far, which is no news.
        if (car.lap > 1) events.push({ tick: this.tick, type: 'fastest-lap', cars: [index], value: time });
        this.fastestLap = time;
      }
      car.lapStartTick = this.tick;
    }
    if (car.lap === this.setup.laps) {
      car.finishTick = this.tick;
      this.finishers.push(index);
      events.push({ tick: this.tick, type: 'finish', cars: [index], value: this.finishers.length });
      return;
    }
    car.lap = lap;
    car.form = (this.rng() - 0.5) * 0.0004 * (110 - this.setup.entries[index]!.consistency);
  }

  /** One place at a time, and only by a clear metre, so that two cars side by side don't flicker. */
  private reorder(events: RaceEvent[]): void {
    for (let i = 1; i < this.order.length; i++) {
      const [front, behind] = [this.order[i - 1]!, this.order[i]!];
      const [a, b] = [this.cars[front]!, this.cars[behind]!];
      if (b.progress <= a.progress + 1) continue;
      this.order[i - 1] = behind;
      this.order[i] = front;
      if (!a.finishTick && !b.finishTick)
        events.push({ tick: this.tick, type: 'overtake', cars: [behind, front], value: i });
    }
  }

  writeFrame(out: Float32Array): void {
    const { line } = this.circuit;
    this.cars.forEach((car, i) => {
      const o = i * FRAME_STRIDE;
      const dx = line.at(line.dxs, car.progress);
      const dz = line.at(line.dzs, car.progress);
      out[o + F.x] = line.at(line.xs, car.progress) + dz * car.lateral;
      out[o + F.y] = 0;
      out[o + F.z] = line.at(line.zs, car.progress) - dx * car.lateral;
      out[o + F.yaw] = Math.atan2(dx, dz);
      out[o + F.speed] = car.speed;
      out[o + F.steer] = Math.atan(line.at(line.curvature, car.progress) * WHEELBASE);
      out[o + F.progress] = car.progress;
      out[o + F.lap] = car.lap;
      out[o + F.flags] = car.finishTick ? FLAG.finished : 0;
      out[o + F.mode] = MODES.indexOf(car.mode);
    });
  }

  results(): CarResult[] {
    return this.finishers.map((index, i) => {
      const car = this.cars[index]!;
      return { car: index, position: i + 1, time: (car.finishTick! - LIGHTS_OUT_TICK) * DT, bestLap: car.bestLap };
    });
  }
}

export const stubSim: RaceSim = {
  id: 'stub-1',
  create: (setup) => Promise.resolve(new StubRace(setup)),
};

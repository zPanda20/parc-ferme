/**
 * What a car's engine does. The race only says how fast a car goes, so the gears, revs and
 * throttle are worked out from that, picture by picture.
 */
import { clamp, ease } from './dsp';

/** The revs a driver changes up at, and where the limiter is. */
export const SHIFT_UP = 10000;
export const LIMIT = 10500;

/** What tells one kind of car's gears and pull from another's. */
export interface Gearbox {
  /** Speed at SHIFT_UP in each gear (m/s). */
  gears: readonly number[];
  /** On the brakes a driver changes down as soon as the lower gear can take it. */
  brakeDown: number;
  shiftDown: number;
  /** At full throttle: the most it accelerates (m/s²), and that times the speed once power is the limit (m²/s³). */
  most: number;
  power: number;
  /** What the wind takes at the top speed in the last gear (m/s²). */
  wind: number;
}
/** Our open-wheel cars do 88, and a little more in a slipstream. */
export const OPEN_WHEEL_BOX: Gearbox = { gears: [25, 37, 49, 61, 74, 88], brakeDown: 8700, shiftDown: 5700, most: 12, power: 440, wind: 5 };
/**
 * Four long gears. The stock cars do 84: on the big ovals they stay in the last gear all lap, at Bristol in the
 * third, and at Milwaukee they change once on every straight.
 */
export const STOCK_BOX: Gearbox = { gears: [30, 46, 62, 86], brakeDown: 8700, shiftDown: 5700, most: 7, power: 275, wind: 3.2 };
const IDLE = 2600;
/** The revs held on the grid just before the start. */
const LAUNCH = 7300;
/** The least while the car gets going. */
const PULL_AWAY = 6000;
/** Seconds between two changes. */
const DWELL_UP = 0.2;
const DWELL_DOWN = 0.13;
/** The pit lane's speed limit is 80 km/h: the engine stutters on its limiter there. */
const PIT_SPEED = 80 / 3.6;

/** One moment of a car. */
export interface Moment {
  /** m/s, and m/s² around now. */
  speed: number;
  accel: number;
  /** Seconds to the start, 0 or less once the race is on. */
  toStart: number;
  retired: boolean;
  finished: boolean;
  spinning: boolean;
  wheelspin: boolean;
  inPits: boolean;
}

export class Drive {
  rpm = IDLE;
  load = 0;
  ignition = 1;
  limiter = 0;
  gear = 1;
  private dwell = 0;
  private clock = 0;
  private slip = 0;

  /** @param car makes every driver blip in their own time */
  constructor(
    private readonly car: number,
    private readonly box: Gearbox = OPEN_WHEEL_BOX,
  ) {}

  /** @param dt race seconds since the last call. After a jump, pass a big one. */
  update(now: Moment, dt: number): void {
    const { speed: v, accel } = now;
    const { gears, most, power, wind: drag } = this.box;
    this.clock += dt;
    this.dwell -= dt;
    this.limiter = 0;
    this.ignition = 1;
    if (now.toStart > 0) return this.onGrid(now.toStart, dt);
    if (now.retired) {
      this.ignition = 0;
      this.load = 0;
      this.rpm *= 1 - ease(dt, 0.4);
      return;
    }

    if (dt > 1) this.gear = 1 + gears.filter((top) => v > top * 0.97).length;
    this.gear = Math.min(this.gear, gears.length);
    if (this.dwell <= 0 && !now.spinning) this.change(v, accel);

    // Engine power against the wind, which is all there is at top speed.
    const wind = drag * (v / gears.at(-1)!) ** 2;
    const thrust = Math.min(most, power / Math.max(1, v));
    let load = accel < -2.5 ? 0 : clamp((accel + wind + 0.4) / thrust, 0.08, 1);
    if (load > 0.8) load = 1;
    if (now.finished) load = Math.min(load, 0.4);
    // Off the road or backwards: the driver stabs at the throttle to get it round.
    if (now.spinning) load = clamp(0.4 + 0.7 * Math.sin(this.clock * 6 + this.car), 0, 1);

    this.slip += ((now.spinning ? 0.3 * load : now.wheelspin ? 0.14 * load : 0) - this.slip) * ease(dt, 0.1);
    // The clutch slips and keeps the revs up while the car gets going, or while it is stuck.
    const leaving = v < 1 ? now.toStart > -1 : this.gear === 1 && load > 0.5;
    const floor = leaving ? PULL_AWAY : IDLE + (now.spinning ? 3800 : 900) * load;
    const wanted = Math.max(floor, this.revs(v, this.gear) * (1 + this.slip));
    if (wanted > LIMIT) this.limiter = 1;
    if (now.inPits && Math.abs(v - PIT_SPEED) < 1 && Math.abs(accel) < 1.5) {
      this.limiter = 1;
      load = Math.max(load, 0.5);
    }
    this.load += (load - this.load) * ease(dt, 0.05);
    this.rpm += (Math.min(wanted, LIMIT) - this.rpm) * ease(dt, 0.045);
  }

  private revs(v: number, gear: number): number {
    return (v / this.box.gears[gear - 1]!) * SHIFT_UP;
  }

  private change(v: number, accel: number): void {
    const { gear } = this;
    const { gears, brakeDown, shiftDown } = this.box;
    if (gear < gears.length && this.revs(v, gear) > SHIFT_UP && accel > -1) {
      this.gear++;
      this.dwell = DWELL_UP;
    } else if (gear > 1 && (this.revs(v, gear) < shiftDown || (accel < -4 && this.revs(v, gear - 1) < brakeDown))) {
      this.gear--;
      this.dwell = DWELL_DOWN;
    }
  }

  /** Blips while the lights are red, then up to the launch revs. */
  private onGrid(toStart: number, dt: number): void {
    const { car } = this;
    const hold = toStart < 1.6 - (car % 4) * 0.12;
    const blip = 0.5 + 0.5 * Math.sin(this.clock * (4.6 + (car % 5) * 0.5) + car * 2.4);
    const wanted = hold ? LAUNCH + (car % 5) * 120 : IDLE + 4100 * blip ** 4;
    this.gear = 1;
    this.load = hold ? 0.8 : blip > 0.6 ? 0.7 : 0.05;
    this.rpm += (wanted - this.rpm) * ease(dt, hold ? 0.09 : 0.07);
  }
}

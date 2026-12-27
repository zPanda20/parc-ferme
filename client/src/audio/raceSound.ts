/**
 * Turns a moment of the race, as the camera sees it, into what the mixer needs: how every engine
 * runs, how loud it is, how far left or right, and how muffled. The camera is the microphone.
 * No browser code here.
 */
import { sampleCar, type CarSample, type TimelineBuffer } from 'race-manager-3d-engine';
import { FLAG } from '../../../shared/race';
import { Drive, OPEN_WHEEL_BOX, STOCK_BOX } from './drive';
import { clamp, ease } from './dsp';
import type { EngineKind } from './engines';
import { C, CAR_STRIDE, type MixerMessage } from './protocol';

export interface Listener {
  x: number;
  y: number;
  z: number;
  /** The way the camera looks, level with the ground (any length). */
  fx: number;
  fz: number;
  /** Vertical field of view (degrees): a long lens brings the sound closer too. */
  fov: number;
}

const SOUND_SPEED = 343;
/** Cars this close (m) are at full volume. */
const NEAR = 8;
/** Less than in real life, so that you still hear a pack behind the leader. */
const FALLOFF = 1.35;
/** Every car but the one in the picture is turned down to this. */
const OTHERS = 0.6;
/** Passing cars bend their pitch as much as real ones at 1. */
const DOPPLER = 1;
/** The camera moved faster than this (m/s): it cut to another place. */
const CUT_SPEED = 150;
/** Acceleration is measured over this long, half of it ahead: playback runs behind the race, so it can look (s). */
const LOOK = 0.12;

const lens = (fov: number): number => clamp(Math.tan((fov * Math.PI) / 360) / Math.tan((50 * Math.PI) / 360), 0.35, 1);

export class RaceSound {
  private readonly drives: Drive[];
  private ear: Listener | null = null;
  private velocity = { x: 0, y: 0, z: 0 };
  private lastTime = -Infinity;
  private readonly before = {} as CarSample;
  private readonly after = {} as CarSample;

  constructor(
    /** What each car has, in entry order. */
    engines: EngineKind[],
    private readonly send: (m: MixerMessage) => void,
  ) {
    this.drives = engines.map((engine, car) => new Drive(car, engine === 'v8' ? STOCK_BOX : OPEN_WHEEL_BOX));
    send({ type: 'grid', engines });
  }

  /**
   * One picture.
   * @param cars where every car is
   * @param shown the car the picture is about
   * @param seconds real time since the last one
   */
  update(race: TimelineBuffer, time: number, cars: readonly CarSample[], shown: number, ear: Listener, seconds: number): void {
    const passed = Math.min(10, time - this.lastTime);
    this.lastTime = time;
    // Playback waits for the network now and then: the engines hold their note, and stop if it takes long.
    if (passed <= 0) return;
    this.move(ear, seconds);
    const zoom = lens(ear.fov);
    // The mix follows the picture: a far-off camera listens harder, but from high up it stays quieter.
    const subject = this.distance(cars[shown]!) * zoom;
    const near = Math.max(NEAR, subject * 0.75);
    const height = 1 / (1 + near / 1200);

    const rows = new Float32Array(cars.length * CAR_STRIDE);
    cars.forEach((car, i) => {
      const drive = this.drives[i]!;
      const { flags, speed } = car;
      const from = sampleCar(race, Math.max(race.from, time - LOOK / 2), i, this.before).speed;
      const to = sampleCar(race, Math.min(race.newest, time + LOOK / 2), i, this.after).speed;
      drive.update(
        {
          speed,
          accel: (to - from) / LOOK,
          toStart: race.startTime - time,
          retired: (flags & FLAG.retired) !== 0,
          finished: (flags & FLAG.finished) !== 0,
          spinning: (flags & FLAG.spinning) !== 0,
          wheelspin: (flags & FLAG.tyreSmoke) !== 0,
          inPits: (flags & FLAG.onBranch) !== 0,
        },
        passed,
      );

      const d = Math.max(0.5, this.distance(car));
      const dx = (car.x - ear.x) / d;
      const dy = (car.y - ear.y) / d;
      const dz = (car.z - ear.z) / d;
      const heard = d * zoom;
      const away = (Math.sin(car.yaw) * speed - this.velocity.x) * dx - this.velocity.y * dy + (Math.cos(car.yaw) * speed - this.velocity.z) * dz;
      const right = (dz * ear.fx - dx * ear.fz) / (Math.hypot(ear.fx, ear.fz) || 1);

      const o = i * CAR_STRIDE;
      rows[o + C.rpm] = drive.rpm;
      rows[o + C.load] = drive.load;
      rows[o + C.ignition] = drive.ignition;
      rows[o + C.limiter] = drive.limiter;
      rows[o + C.gear] = drive.gear;
      rows[o + C.speed] = speed;
      rows[o + C.gain] = ((i === shown ? 1 : OTHERS) * height) / (1 + Math.max(0, heard / near - 0.75) ** FALLOFF * 1.6);
      // Closer cars go further to the side, but nothing sits in one ear only.
      rows[o + C.pan] = clamp((right * d) / (d + 5), -0.8, 0.8);
      rows[o + C.cutoff] = Math.max(2500, 16000 / (1 + heard / 110));
      rows[o + C.pitch] = 1 / clamp(1 + (away * DOPPLER) / SOUND_SPEED, 0.7, 1.4);
    });
    this.send({ type: 'frame', cars: rows });
  }

  quiet(): void {
    this.send({ type: 'quiet' });
  }

  private move(ear: Listener, seconds: number): void {
    const { velocity: v } = this;
    const last = this.ear;
    this.ear = { ...ear };
    if (!last || seconds <= 0) return;
    const [x, y, z] = [(ear.x - last.x) / seconds, (ear.y - last.y) / seconds, (ear.z - last.z) / seconds];
    const cut = Math.hypot(x, y, z) > CUT_SPEED;
    const k = ease(seconds, 0.08);
    // After a cut the camera's speed is not known until the next picture.
    this.velocity = cut ? { x: 0, y: 0, z: 0 } : { x: v.x + (x - v.x) * k, y: v.y + (y - v.y) * k, z: v.z + (z - v.z) * k };
  }

  private distance(car: CarSample): number {
    const ear = this.ear!;
    return Math.hypot(car.x - ear.x, car.y - ear.y, car.z - ear.z);
  }
}

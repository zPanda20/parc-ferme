/** All the cars, mixed to two channels. Runs on the browser's audio thread (processor.ts), and in Node for npm run sound. */
import type { Recording } from './cycles';
import { ease, soft, Svf } from './dsp';
import { C, CAR_STRIDE, type MixerMessage } from './protocol';
import { V12Voice, type EngineTarget } from './v12';

export const MIX = {
  engine: 0.4,
  /** Sound that comes back off the stands. */
  echo: 0.14,
  /** Only this many cars are worked out at once, the loudest ones. */
  voices: 9,
  /** Quieter than this is silent. */
  silent: 0.004,
} as const;

/** Without news from the page for this long (s), fade out and don't drone on. */
const STALE = 0.35;
/** The loudest it gets before it is turned down. */
const CEILING = 0.62;

interface Car {
  engine: V12Voice;
  air: Svf;
  gain: number;
  pan: number;
  cutoff: number;
  pitch: number;
  gear: number;
}

/** Equal-power panning. */
const leftOf = (pan: number): number => Math.cos(((pan + 1) * Math.PI) / 4);
const rightOf = (pan: number): number => Math.sin(((pan + 1) * Math.PI) / 4);

export class RaceMixer {
  private recording: Recording | null = null;
  private count = 0;
  private cars: Car[] = [];
  private frame: Float32Array = new Float32Array(0);
  private since = Infinity;
  private open = 0;
  private squeeze = 1;
  private mono = new Float32Array(128);
  private readonly to: EngineTarget = { rpm: 0, load: 0, ignition: 0, limiter: 0, speed: 0 };
  private readonly echoes: { line: Float32Array; at: number; low: number }[];

  constructor(private readonly sr: number) {
    this.echoes = [0.0531, 0.0793].map((s) => ({ line: new Float32Array(Math.floor(s * sr)), at: 0, low: 0 }));
  }

  message(m: MixerMessage): void {
    if (m.type === 'recording') {
      this.recording = m.recording;
      this.build();
    } else if (m.type === 'grid') {
      this.count = m.cars;
      this.build();
    } else if (m.type === 'quiet') this.since = Infinity;
    else if (m.cars.length === this.count * CAR_STRIDE) {
      this.frame = m.cars;
      this.since = 0;
      this.cars.forEach((car, i) => {
        const gear = m.cars[i * CAR_STRIDE + C.gear]!;
        if (gear !== car.gear && car.gear > 0) car.engine.shift(gear > car.gear);
        car.gear = gear;
      });
    }
  }

  private build(): void {
    const { recording, sr } = this;
    this.frame = new Float32Array(this.count * CAR_STRIDE);
    this.since = Infinity;
    if (!recording) return;
    this.cars = Array.from({ length: this.count }, (_, i) => ({
      // The same engine for everyone, but no two are quite in tune.
      engine: new V12Voice(sr, recording, i, 1 + (((i * 5) % 11) - 5) * 0.004),
      air: new Svf(sr, 16000, 0.6),
      gain: 0,
      pan: 0,
      cutoff: 16000,
      pitch: 1,
      gear: 0,
    }));
  }

  /** Fills `n` samples of both channels. */
  process(left: Float32Array, right: Float32Array, n: number): void {
    left.fill(0, 0, n);
    right.fill(0, 0, n);
    const dt = n / this.sr;
    this.since += dt;
    const live = this.since < STALE;
    if (!live && this.open < 0.0005) return;
    if (this.mono.length < n) this.mono = new Float32Array(n);

    const loudest = this.cars.map((_, i) => this.frame[i * CAR_STRIDE + C.gain]!).sort((a, b) => b - a);
    const least = Math.max(MIX.silent, loudest[MIX.voices - 1] ?? 0);
    this.cars.forEach((car, i) => this.car(car, i * CAR_STRIDE, least, left, right, n));
    this.echo(left, right, n);

    // Turn loud passages down gently, then round off whatever still sticks out.
    let peak = 0;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(left[i]!), Math.abs(right[i]!));
    const want = peak > CEILING ? CEILING / peak : 1;
    const gain0 = this.squeeze * this.open;
    this.squeeze += (want - this.squeeze) * ease(dt, want < this.squeeze ? 0.006 : 0.35);
    this.open += ((live ? 1 : 0) - this.open) * ease(dt, 0.05);
    const gain1 = this.squeeze * this.open;
    for (let i = 0; i < n; i++) {
      const g = (gain0 + ((gain1 - gain0) * i) / n) * 1.15;
      left[i] = soft(left[i]! * g);
      right[i] = soft(right[i]! * g);
    }
  }

  private car(car: Car, o: number, least: number, left: Float32Array, right: Float32Array, n: number): void {
    const { frame: f, mono, to } = this;
    const k = ease(n / this.sr, 0.02);
    const { gain: gain0, pan: pan0 } = car;
    const wanted = f[o + C.gain]!;
    car.gain += ((wanted < least ? 0 : wanted) - car.gain) * k;
    const heard = Math.max(gain0, car.gain) >= MIX.silent;
    // A car that was silent is where it is at once.
    const glide = heard && gain0 >= MIX.silent ? k : 1;
    car.pan += (f[o + C.pan]! - car.pan) * glide;
    car.pitch += (f[o + C.pitch]! - car.pitch) * glide;
    car.cutoff += (f[o + C.cutoff]! - car.cutoff) * glide;
    if (!heard) return;

    to.rpm = f[o + C.rpm]!;
    to.load = f[o + C.load]!;
    to.ignition = f[o + C.ignition]!;
    to.limiter = f[o + C.limiter]!;
    to.speed = f[o + C.speed]!;
    mono.fill(0, 0, n);
    car.engine.render(mono, n, to, car.pitch);

    car.air.set(car.cutoff, 0.6);
    const l0 = leftOf(pan0) * gain0 * MIX.engine;
    const r0 = rightOf(pan0) * gain0 * MIX.engine;
    const l1 = leftOf(car.pan) * car.gain * MIX.engine;
    const r1 = rightOf(car.pan) * car.gain * MIX.engine;
    for (let i = 0; i < n; i++) {
      const u = i / n;
      car.air.run(mono[i]!);
      left[i]! += car.air.low * (l0 + (l1 - l0) * u);
      right[i]! += car.air.low * (r0 + (r1 - r0) * u);
    }
  }

  /** Two crossed delays: a short, soft echo outdoors. */
  private echo(left: Float32Array, right: Float32Array, n: number): void {
    const [a, b] = this.echoes as [(typeof this.echoes)[0], (typeof this.echoes)[0]];
    for (let i = 0; i < n; i++) {
      const x = (left[i]! + right[i]!) * 0.5;
      const va = a.line[a.at]!;
      const vb = b.line[b.at]!;
      // Every bounce loses some treble.
      a.low += (x + vb * 0.45 - a.low) * 0.3;
      b.low += (x - va * 0.45 - b.low) * 0.3;
      a.line[a.at] = a.low;
      b.line[b.at] = b.low;
      a.at = (a.at + 1) % a.line.length;
      b.at = (b.at + 1) % b.line.length;
      left[i]! += va * MIX.echo;
      right[i]! += vb * MIX.echo;
    }
  }
}

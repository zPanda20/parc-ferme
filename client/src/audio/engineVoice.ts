/**
 * One open-wheel engine, as in the Formula 1 cars of the 1990s. The note is the recording, turned so that as
 * many cylinders fire as the engine has. Around it: an exhaust that rings at its own pitches whatever the
 * revs, open intakes, straight-cut gears, and bangs on the way down through the gears.
 */
import { CyclePlayer, type Recording } from './cycles';
import { clamp, decay, ease, Noise, soft, Svf } from './dsp';
import { type Engine, ENGINES, type OpenWheelEngine } from './engines';

export interface EngineTarget {
  rpm: number;
  load: number;
  ignition: number;
  limiter: number;
  speed: number;
}

/** Anything that makes an engine's sound. */
export interface Voice {
  shift(up: boolean): void;
  render(out: Float32Array, n: number, to: EngineTarget, pitch: number): void;
}

/** Cylinders that fire in one of the recording's cycles: it is a kind. */
const RECORDED = 12;
const TAU = 2 * Math.PI;

export class EngineVoice implements Voice {
  private readonly noise: Noise;
  private readonly note: CyclePlayer;
  private readonly rings: { filter: Svf; level: number }[];
  private readonly mouth: Svf;
  private readonly intake: Svf;
  private readonly bang: Svf;
  private readonly bangK: number;
  private readonly kind: Engine;
  /** The cylinder that fires now. */
  private cylinder = 0;
  private rpm = 3000;
  private load = 0;
  private level = 0;
  private waver = 0;
  private firing = 0;
  private gearPhase = 0;
  private limitPhase = 0;
  /** Seconds left of the ignition cut of a gear change. */
  private cut = 0;
  private open = 1;
  private bangNow = 0;
  /** How far this cylinder is off the beat and how hard it hits, and what they glide to. */
  private beat = 0;
  private beatTo = 0;
  private hit = 1;
  private hitTo = 1;

  /** @param tune a small pitch difference between cars, around 1 */
  constructor(
    private readonly sr: number,
    engine: OpenWheelEngine,
    recording: Recording,
    seed: number,
    private readonly tune: number,
  ) {
    this.kind = ENGINES[engine];
    this.noise = new Noise(seed * 7919 + 13);
    this.note = new CyclePlayer(recording, this.noise);
    this.rings = this.kind.exhaust.map(([freq, q, level]) => ({ filter: new Svf(sr, freq * tune, q), level }));
    this.mouth = new Svf(sr, 9000, 0.7);
    this.intake = new Svf(sr, 1500, 0.9);
    this.bang = new Svf(sr, 620, 0.8);
    this.bangK = decay(0.012, sr);
  }

  shift(up: boolean): void {
    if (up) {
      [this.cut, this.bangNow] = this.kind.shift;
    } else this.bangNow = Math.max(this.bangNow, 0.4 + 0.5 * this.noise.unit());
  }

  /** How much faster the crank seems to turn until the next cylinder, for a gap that is shorter or longer. */
  private gap(): number {
    const { uneven } = this.kind;
    return 1 / (1 + (this.cylinder % 2 ? uneven : -uneven)) - 1;
  }

  /** Adds `n` samples to `out`. */
  render(out: Float32Array, n: number, to: EngineTarget, pitch: number): void {
    const { sr, kind, noise, note, rings, mouth, intake, bang } = this;
    const dt = n / sr;
    const rpm0 = this.rpm;
    const load0 = this.load;
    const level0 = this.level;
    this.rpm += (to.rpm - this.rpm) * ease(dt, kind.inertia);
    this.load += (to.load - this.load) * ease(dt, 0.03);
    // No engine holds its revs perfectly still.
    this.waver += (noise.next() - this.waver) * ease(dt, 0.06);
    const high = clamp((this.rpm - 3000) / 7000, 0, 1);
    this.level = kind.level * to.ignition * (0.45 + 0.55 * high) * (kind.shut + (1 - kind.shut) * this.load);

    const [from, until] = kind.race;
    const race = clamp((this.rpm - from) / (until - from), 0, 1) * (0.35 + 0.65 * this.load);
    const drive = kind.drive[0] + (kind.drive[1] - kind.drive[0]) * this.load;
    // Shutting the throttle takes the edge off.
    const shutTop = 1300 + 900 * high;
    mouth.set(shutTop + (kind.top - shutTop) * this.load, 0.6);
    intake.set(600 + this.rpm * kind.revs * 0.12, 0.9);
    const firings = ((1 + 0.007 * this.waver) * pitch * this.tune * kind.revs * kind.cylinders.length) / 120 / sr;
    const gearStep = (to.speed * 17 * pitch) / sr;
    const gearLevel = kind.gears * clamp(to.speed / 40, 0, 1) * to.ignition;
    const bangs = to.ignition && this.load < 0.12 && this.rpm > 5300 ? kind.bangs : 0;

    const [puffLevel, puffSharpness] = kind.puffs;
    // Without a steady push, or it would only shift the note into the clipping.
    const puffMean = 1 / Math.sqrt(Math.PI * puffSharpness + 1);
    // From one cylinder to the next.
    const glide = ease(1 / sr, kind.glide);

    for (let i = 0; i < n; i++) {
      const u = i / n;
      const load = load0 + (this.load - load0) * u;
      this.beat += (this.beatTo - this.beat) * glide;
      this.hit += (this.hitTo - this.hit) * glide;
      const step = (rpm0 + (this.rpm - rpm0) * u) * firings * (1 + this.beat);
      // In step with the recording, or the growl of uneven cylinders would come and go.
      this.firing += step;
      if (this.firing >= 1) {
        this.firing -= 1;
        this.cylinder = (this.cylinder + 1) % kind.cylinders.length;
        this.beatTo = this.gap() + noise.next() * kind.loose[0];
        this.hitTo = kind.cylinders[this.cylinder]! + noise.next() * kind.loose[1];
        if (bangs && noise.unit() < bangs) this.bangNow = 0.3 + 0.7 * noise.unit();
      }
      this.cut -= 1 / sr;
      this.limitPhase = (this.limitPhase + 21 / sr) % 1;
      const fires = this.cut <= 0 && !(to.limiter && this.limitPhase > 0.6);
      this.open += ((fires ? 1 : 0.12) - this.open) * 0.012;

      const w = noise.next();
      const puff = puffLevel && puffLevel * ((0.5 + 0.5 * Math.cos(TAU * this.firing)) ** puffSharpness - puffMean);
      const x = soft((note.next(step / RECORDED, race) * kind.recorded + puff) * (1 + kind.grit * w) * drive) * this.hit * this.open * (1 + kind.growl * Math.cos(Math.PI * (this.cylinder + this.firing)));
      let y = x * 0.55;
      for (const { filter, level } of rings) {
        filter.run(x);
        y += filter.band * level;
      }
      // The intakes breathe in time with the cylinders.
      intake.run(w * (1 - this.firing) * this.open);
      y += intake.band * kind.intake * load * (0.4 + 0.6 * high);
      mouth.run(y);
      y = mouth.low * (level0 + (this.level - level0) * u);

      if (this.bangNow > 0.001) {
        this.bangNow *= this.bangK;
        bang.run(w * this.bangNow);
        y += soft(bang.low * 3 + bang.band * 2) * 0.6;
      }
      this.gearPhase = (this.gearPhase + gearStep) % 1;
      out[i]! += y + Math.sin(TAU * this.gearPhase) * gearLevel;
    }
  }
}

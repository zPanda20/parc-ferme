/**
 * One V12 with no turbo, as in the Formula 1 cars of the mid-1990s. The note is the recording,
 * turned as fast as the crank. Around it: an exhaust that rings at its own pitches whatever the
 * revs, open intakes, straight-cut gears, and bangs on the way down through the gears.
 */
import { CyclePlayer, type Recording } from './cycles';
import { clamp, decay, ease, Noise, soft, Svf } from './dsp';

/** Tune the engine here. Levels are next to a note of about 1. */
export const V12 = {
  /** The recorded sound turns into the race engine's between these revs. */
  race: [4500, 7800],
  /** How hard the note is pushed into the exhaust at no and at full throttle: more is harsher. */
  drive: [0.7, 1.3],
  /** What the exhaust rings at (Hz), how sharply, and how loud. The higher ones are the scream. */
  exhaust: [
    [430, 0.8, 0.65],
    [1250, 1, 0.45],
    [2400, 1.2, 0.2],
  ],
  /** Air rushing into the intakes. */
  intake: 0.3,
  gears: 0.015,
  /** How unevenly the cylinders fire, in time and in strength. Without it, it sounds like a synthesizer. */
  uneven: [0.03, 0.16],
  /** Nothing much is heard above this at full throttle (Hz): lower is softer. */
  top: 5600,
  /** Rough, hot gas in the note itself. A clean note sounds digital. */
  grit: 0.55,
  /** How much is left with the throttle shut. */
  shut: 0.34,
  /** Chance of a bang from each cylinder with the throttle shut at high revs. */
  bangs: 0.012,
} as const;

export interface EngineTarget {
  rpm: number;
  load: number;
  ignition: number;
  limiter: number;
  speed: number;
}

/** Cylinders that fire in a cycle. */
const CYLINDERS = 12;
const TAU = 2 * Math.PI;

export class V12Voice {
  private readonly noise: Noise;
  private readonly note: CyclePlayer;
  private readonly rings: { filter: Svf; level: number }[];
  private readonly mouth: Svf;
  private readonly intake: Svf;
  private readonly bang: Svf;
  private readonly bangK: number;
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
    recording: Recording,
    seed: number,
    private readonly tune: number,
  ) {
    this.noise = new Noise(seed * 7919 + 13);
    this.note = new CyclePlayer(recording, this.noise);
    this.rings = V12.exhaust.map(([freq, q, level]) => ({ filter: new Svf(sr, freq * tune, q), level }));
    this.mouth = new Svf(sr, 9000, 0.7);
    this.intake = new Svf(sr, 1500, 0.9);
    this.bang = new Svf(sr, 620, 0.8);
    this.bangK = decay(0.012, sr);
  }

  shift(up: boolean): void {
    if (up) this.cut = 0.045;
    else this.bangNow = Math.max(this.bangNow, 0.4 + 0.5 * this.noise.unit());
  }

  /** Adds `n` samples to `out`. */
  render(out: Float32Array, n: number, to: EngineTarget, pitch: number): void {
    const { sr, noise, note, rings, mouth, intake, bang } = this;
    const dt = n / sr;
    const rpm0 = this.rpm;
    const load0 = this.load;
    const level0 = this.level;
    this.rpm += (to.rpm - this.rpm) * ease(dt, 0.018);
    this.load += (to.load - this.load) * ease(dt, 0.03);
    // No engine holds its revs perfectly still.
    this.waver += (noise.next() - this.waver) * ease(dt, 0.06);
    const high = clamp((this.rpm - 3000) / 7000, 0, 1);
    this.level = to.ignition * (0.45 + 0.55 * high) * (V12.shut + (1 - V12.shut) * this.load);

    const [from, until] = V12.race;
    const race = clamp((this.rpm - from) / (until - from), 0, 1) * (0.35 + 0.65 * this.load);
    const drive = V12.drive[0] + (V12.drive[1] - V12.drive[0]) * this.load;
    // Shutting the throttle takes the edge off.
    const shutTop = 1300 + 900 * high;
    mouth.set(shutTop + (V12.top - shutTop) * this.load, 0.6);
    intake.set(600 + this.rpm * 0.12, 0.9);
    const cycles = ((1 + 0.007 * this.waver) * pitch * this.tune) / 120 / sr;
    const gearStep = (to.speed * 17 * pitch) / sr;
    const gearLevel = V12.gears * clamp(to.speed / 40, 0, 1) * to.ignition;
    const bangs = to.ignition && this.load < 0.12 && this.rpm > 5300 ? V12.bangs : 0;

    // From one cylinder to the next.
    const glide = ease(1 / sr, 0.0012);

    for (let i = 0; i < n; i++) {
      const u = i / n;
      const load = load0 + (this.load - load0) * u;
      this.beat += (this.beatTo - this.beat) * glide;
      this.hit += (this.hitTo - this.hit) * glide;
      const step = (rpm0 + (this.rpm - rpm0) * u) * cycles * (1 + this.beat);
      this.firing += step * CYLINDERS;
      if (this.firing >= 1) {
        this.firing -= 1;
        this.beatTo = noise.next() * V12.uneven[0];
        this.hitTo = 1 + noise.next() * V12.uneven[1];
        if (bangs && noise.unit() < bangs) this.bangNow = 0.3 + 0.7 * noise.unit();
      }
      this.cut -= 1 / sr;
      this.limitPhase = (this.limitPhase + 21 / sr) % 1;
      const fires = this.cut <= 0 && !(to.limiter && this.limitPhase > 0.6);
      this.open += ((fires ? 1 : 0.12) - this.open) * 0.012;

      const w = noise.next();
      const x = soft(note.next(step, race) * (1 + V12.grit * w) * drive * this.hit) * this.open;
      let y = x * 0.55;
      for (const { filter, level } of rings) {
        filter.run(x);
        y += filter.band * level;
      }
      // The intakes breathe in time with the cylinders.
      intake.run(w * (1 - this.firing) * this.open);
      y += intake.band * V12.intake * load * (0.4 + 0.6 * high);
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

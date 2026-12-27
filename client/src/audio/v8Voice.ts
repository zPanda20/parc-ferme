/**
 * The stock cars' engine: a big American V8 through two open side pipes, deep enough to feel in the chest.
 *
 * What makes a V8 like this growl is its crank. The eight cylinders fire evenly, but not turn by turn on the left
 * and the right: left, right, right, left, right, left, left, right. Each side has its own pipe, so out of each
 * comes a limping row of puffs, with strong notes far under the one of all eight. You mostly hear the nearer pipe.
 *
 * Each puff goes down its pipe, sets the exhaust ringing at a few low pitches, and is squashed the way a loud sound
 * is. Under that lies a recording of a real V8, so that it doesn't sound like a synthesizer.
 */
import { CyclePlayer, V8_CYCLE } from './cycles';
import { clamp, decay, ease, Noise, soft, Svf } from './dsp';
import type { EngineTarget, Voice } from './engineVoice';

/** Tune it here. Levels are next to a note of about 1. */
export const V8 = {
  /** Its revs when drive.ts says 2,600 (idle) and 10,000 (time to change up). Real ones turn faster: this is for depth. */
  revs: [1050, 5700],
  /** Which pipe each cylinder blows into, in the order they fire, and how hard. */
  pipes: [0, 1, 1, 0, 1, 0, 0, 1],
  cylinders: [1.12, 0.9, 1.06, 0.88, 1.1, 1.02, 0.84, 1.08],
  /** How loud the pipe on the far side is. Closer to 1 is smoother, and has less of a growl. */
  far: 0.15,
  /** How long a puff lasts (s): longer is rounder. And how much hot, rough gas is in it. */
  puff: 0.0018,
  grit: 0.5,
  /** The time down each pipe and back (s), how much comes back, and how dull (0..1, lower is duller). */
  pipe: [0.0052, 0.0058],
  back: 0.35,
  dull: 0.2,
  /** What the exhaust rings at (Hz), how sharply, and how loud. The first two are the chest, the last two the rasp. */
  exhaust: [[75, 0.8, 1], [150, 0.9, 2], [240, 1, 1.2], [700, 0.8, 1.5], [1300, 0.8, 1]],
  /**
   * The bark: what is lifted out of the squashed sound (Hz), how sharply, and how loud with the throttle shut and open.
   * It is the part of the growl that a laptop can play, so without it the engine is only a hum there.
   */
  bark: [850, 0.55, 0.6, 2.4],
  /**
   * How hard all that is squashed with the throttle shut and open: more is harsher. Small speakers need it too: it
   * turns the deepest notes into ones they can play.
   */
  drive: [2.4, 2.2],
  recorded: 0.3,
  /** Nothing much is heard above this with the throttle shut and open (Hz). */
  top: [1100, 3200],
  /** Air into the carburettor. */
  intake: 0.25,
  gears: 0.006,
  /** How much a puff differs from the last one, in time and in strength. At idle it is `lope` times as much. */
  loose: [0.035, 0.12],
  lope: 2.6,
  /** How much is left with the throttle shut. */
  shut: 0.6,
  /** Seconds without power while the driver moves the lever. */
  shift: 0.11,
  /** Chance of a thud from each cylinder with the throttle shut at high revs. */
  bangs: 0.035,
  /** Heavy: seconds the revs take to follow. */
  inertia: 0.05,
  level: 0.55,
} as const;

/** What drive.ts calls idle and the time to change up. */
const FROM = [2600, 10000] as const;
/** Cycles of the recording played in one go. */
const GROUP = 8;
const TAU = 2 * Math.PI;

/** The puffs out of one side, and the pipe they ring in. */
interface Pipe {
  slow: number;
  fast: number;
  line: Float32Array;
  at: number;
  low: number;
}

export class V8Voice implements Voice {
  private readonly noise: Noise;
  private readonly note: CyclePlayer;
  private readonly pipes: Pipe[];
  private readonly rings: { filter: Svf; level: number }[];
  private readonly bark: Svf;
  private readonly mouth: Svf;
  private readonly intake: Svf;
  private readonly bang: Svf;
  private readonly slowK: number;
  private readonly fastK: number;
  private readonly bangK: number;
  private readonly steadyK: number;
  private cylinder = 0;
  /** Cylinders fired since the last one: 1 is the next, give or take what `due` says. */
  private firing = 0;
  private due = 1;
  private rpm: number = V8.revs[0];
  private load = 0;
  private level = 0;
  private waver = 0;
  private steady = 0;
  private cut = 0;
  private open = 1;
  private bangNow = 0;
  private gearPhase = 0;
  private limitPhase = 0;

  /** @param tune a small pitch difference between cars, around 1 */
  constructor(
    private readonly sr: number,
    recording: Float32Array,
    seed: number,
    private readonly tune: number,
  ) {
    this.noise = new Noise(seed * 7919 + 29);
    this.note = new CyclePlayer({ road: recording, race: recording }, this.noise, V8_CYCLE, GROUP);
    // Not all the same side out: some cars have the longer pipe near you.
    const lengths = seed % 2 ? [V8.pipe[1], V8.pipe[0]] : V8.pipe;
    this.pipes = lengths.map((s) => ({ slow: 0, fast: 0, line: new Float32Array(Math.round((s / tune) * sr)), at: 0, low: 0 }));
    this.rings = V8.exhaust.map(([freq, q, level]) => ({ filter: new Svf(sr, freq * tune, q), level }));
    this.bark = new Svf(sr, V8.bark[0] * tune, V8.bark[1]);
    this.mouth = new Svf(sr, V8.top[1], 0.7);
    this.intake = new Svf(sr, 700, 0.9);
    this.bang = new Svf(sr, 190, 0.8);
    this.slowK = decay(V8.puff, sr);
    this.fastK = decay(0.0004, sr);
    this.bangK = decay(0.026, sr);
    this.steadyK = ease(1 / sr, 0.012);
  }

  shift(up: boolean): void {
    if (up) this.cut = V8.shift;
    this.bangNow = Math.max(this.bangNow, up ? 0.35 : 0.4 + 0.4 * this.noise.unit());
  }

  render(out: Float32Array, n: number, to: EngineTarget, pitch: number): void {
    const { sr, noise, note, rings, bark, mouth, intake, bang, slowK, fastK } = this;
    const [near, far] = this.pipes as [Pipe, Pipe];
    const dt = n / sr;
    const rpm0 = this.rpm;
    const load0 = this.load;
    const level0 = this.level;
    const wanted = V8.revs[0] + ((V8.revs[1] - V8.revs[0]) * (to.rpm - FROM[0])) / (FROM[1] - FROM[0]);
    this.rpm += (Math.max(0, wanted) - this.rpm) * ease(dt, V8.inertia);
    this.load += (to.load - this.load) * ease(dt, 0.04);
    this.waver += (noise.next() - this.waver) * ease(dt, 0.08);
    const high = clamp((this.rpm - V8.revs[0]) / (V8.revs[1] - V8.revs[0]), 0, 1);
    this.level = V8.level * to.ignition * (0.6 + 0.4 * high) * (V8.shut + (1 - V8.shut) * this.load);

    const drive = V8.drive[0] + (V8.drive[1] - V8.drive[0]) * this.load;
    const barkLevel = V8.bark[2] + (V8.bark[3] - V8.bark[2]) * this.load;
    mouth.set(V8.top[0] + (V8.top[1] - V8.top[0]) * this.load * (0.5 + 0.5 * high), 0.65);
    intake.set(350 + this.rpm * 0.09, 0.9);
    const lope = 1 + (V8.lope - 1) * clamp(1 - high * 4, 0, 1) * (1 - this.load);
    const firings = ((1 + 0.008 * this.waver) * pitch * this.tune * 8) / 120 / sr;
    const gearStep = (to.speed * 11 * pitch) / sr;
    const gearLevel = V8.gears * clamp(to.speed / 40, 0, 1) * to.ignition;
    const bangs = to.ignition && this.load < 0.15 && high > 0.45 ? V8.bangs : 0;

    for (let i = 0; i < n; i++) {
      const u = i / n;
      const load = load0 + (this.load - load0) * u;
      const step = (rpm0 + (this.rpm - rpm0) * u) * firings;
      this.firing += step;
      this.cut -= 1 / sr;
      this.limitPhase = (this.limitPhase + 14 / sr) % 1;
      const fires = this.cut <= 0 && !(to.limiter && this.limitPhase > 0.6);
      this.open += ((fires ? 1 : 0.15) - this.open) * 0.006;
      if (this.firing >= this.due) {
        // It fired a little before this sample. Leaving that out would put a digital edge on the note.
        const late = step > 0 ? clamp((this.firing - this.due) / step, 0, 1) : 0;
        this.firing -= 1;
        // Around the beat, never further and further off it.
        this.due = 1 + noise.next() * V8.loose[0] * lope;
        const hit = V8.cylinders[this.cylinder]! * (1 + noise.next() * V8.loose[1] * lope) * this.open;
        const pipe = V8.pipes[this.cylinder] ? far : near;
        pipe.slow += hit * slowK ** late;
        pipe.fast += hit * fastK ** late;
        this.cylinder = (this.cylinder + 1) % 8;
        if (bangs && noise.unit() < bangs) this.bangNow = 0.4 + 0.6 * noise.unit();
      }

      const w = noise.next();
      const gas = 1 + V8.grit * w * (0.4 + 0.6 * load);
      near.slow *= slowK;
      near.fast *= fastK;
      far.slow *= slowK;
      far.fast *= fastK;
      const blow = near.slow - near.fast;
      let x = down(near, blow * gas) + V8.far * down(far, (far.slow - far.fast) * gas);
      // Without the steady push, or it would only shift the note into the squashing.
      this.steady += (x - this.steady) * this.steadyK;
      x -= this.steady;
      let y = x * 0.4 + note.next(step / 8, 0) * V8.recorded * this.open;
      for (const { filter, level } of rings) {
        filter.run(x);
        y += filter.band * level;
      }
      y = soft(y * drive);
      bark.run(y);
      y += bark.band * barkLevel;
      intake.run(w * (0.3 + blow) * this.open);
      y += intake.band * V8.intake * load;
      mouth.run(y);
      y = mouth.low * (level0 + (this.level - level0) * u);

      if (this.bangNow > 0.001) {
        this.bangNow *= this.bangK;
        bang.run(w * this.bangNow);
        y += soft(bang.low * 5 + bang.band * 3) * 0.6;
      }
      this.gearPhase = (this.gearPhase + gearStep) % 1;
      out[i]! += y + Math.sin(TAU * this.gearPhase) * gearLevel;
    }
  }
}

/** A puff goes in, and what comes out has the echo of the ones before in it, upside down, as from an open end. */
function down(pipe: Pipe, x: number): number {
  pipe.low += (pipe.line[pipe.at]! - pipe.low) * V8.dull;
  const y = x - pipe.low * V8.back;
  pipe.line[pipe.at] = y;
  pipe.at = (pipe.at + 1) % pipe.line.length;
  return y;
}

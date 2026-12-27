import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readRecordings } from '../client/src/audio/cycles';
import { Drive, LIMIT, SHIFT_UP, STOCK_BOX, type Moment } from '../client/src/audio/drive';
import { ENGINES, type EngineKind, type OpenWheelEngine } from '../client/src/audio/engines';
import { RaceMixer } from '../client/src/audio/mixer';
import { C, CAR_STRIDE } from '../client/src/audio/protocol';
import { readSettings } from '../client/src/audio/settings';
import { V8 } from '../client/src/audio/v8Voice';

const RATE = 48000;
const file = (name: string) => new Uint8Array(readFileSync(new URL(`../assets/sounds/${name}.wav`, import.meta.url))).buffer;
const recordings = readRecordings(file('v12'), file('v8'));

const RACING: Moment = { speed: 0, accel: 0, toStart: -10, retired: false, finished: false, spinning: false, wheelspin: false, inPits: false };

/** One second of one car, after half a second to settle. */
function listen(values: Partial<Record<keyof typeof C, number>>, cars = 1, engine: EngineKind = 'v12'): Float32Array {
  const mixer = new RaceMixer(RATE);
  mixer.message({ type: 'recordings', recordings });
  mixer.message({ type: 'grid', engines: new Array<EngineKind>(cars).fill(engine) });
  const rows = new Float32Array(cars * CAR_STRIDE);
  const usual = { rpm: 9500, load: 1, ignition: 1, gear: 5, gain: 1, cutoff: 16000, pitch: 1 };
  for (let i = 0; i < cars; i++) for (const [key, v] of Object.entries({ ...usual, ...values })) rows[i * CAR_STRIDE + C[key as keyof typeof C]] = v;
  const [left, right] = [new Float32Array(1.5 * RATE), new Float32Array(1.5 * RATE)];
  for (let at = 0; at < left.length; at += 125) {
    mixer.message({ type: 'frame', cars: rows });
    mixer.process(left.subarray(at, at + 125), right.subarray(at, at + 125), 125);
  }
  return left.subarray(0.5 * RATE);
}

/** How much of one frequency (Hz) there is. */
function amount(x: Float32Array, freq: number): number {
  let [re, im] = [0, 0];
  x.forEach((v, i) => {
    const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / x.length);
    re += v * window * Math.cos((2 * Math.PI * freq * i) / RATE);
    im += v * window * Math.sin((2 * Math.PI * freq * i) / RATE);
  });
  return Math.hypot(re, im) / x.length;
}
const near = (x: Float32Array, freq: number) => Math.max(...Array.from({ length: 41 }, (_, i) => amount(x, freq - 20 + i)));
const loudness = (x: Float32Array) => Math.sqrt(x.reduce((sum, v) => sum + v * v, 0) / x.length);

describe('the V12', () => {
  it('sings the note of twelve cylinders, six of them firing each turn', () => {
    // The first car is tuned 2% low.
    const firing = (9500 / 60) * ENGINES.v12.revs * 6 * 0.98;
    const x = listen({});
    const note = near(x, firing);
    for (const other of [0.25, 0.75, 1.25]) expect(near(x, firing * other)).toBeLessThan(note / 2);
    // The scream: more notes above it, but weaker, or it sounds like a synthesizer.
    expect(near(x, firing * 2)).toBeGreaterThan(note / 16);
    expect(near(x, firing * 2)).toBeLessThan(note / 2);
  });

  it('has a V10 beside it that is higher, and rough where the V12 is smooth', () => {
    const at = (engine: OpenWheelEngine, share: number) => {
      const cylinders = engine === 'v12' ? 12 : 10;
      return near(listen({}, 1, engine), (9500 / 60) * ENGINES[engine].revs * (cylinders / 2) * 0.98 * share);
    };
    // Five firings each turn, not six. The next note up is there too: its cylinders differ.
    expect(at('v10', 1)).toBeGreaterThan(1.5 * at('v10', 1.2));
    const pitch = (engine: OpenWheelEngine) => ENGINES[engine].revs * ENGINES[engine].cylinders.length;
    expect(pitch('v10')).toBeGreaterThan(1.2 * pitch('v12'));
    // Its uneven gaps put strong notes between those of even firing. That is the rasp.
    const between = (engine: OpenWheelEngine) => at(engine, 1.5) / at(engine, 1);
    expect(between('v10')).toBeGreaterThan(2.5 * between('v12'));
  });

  it('is quieter off the throttle, and silent once it has stopped', () => {
    const open = loudness(listen({}));
    expect(loudness(listen({ load: 0 }))).toBeLessThan(open * 0.6);
    expect(loudness(listen({ ignition: 0 }))).toBeLessThan(open * 0.02);
  });

  it('never clips or breaks with a whole field around the camera', () => {
    const x = listen({}, 24);
    expect(x.every((v) => Math.abs(v) < 1)).toBe(true);
    expect(loudness(x)).toBeGreaterThan(0.05);
  });

  it('fades out when the page sends nothing', () => {
    const mixer = new RaceMixer(RATE);
    mixer.message({ type: 'recordings', recordings });
    mixer.message({ type: 'grid', engines: ['v12'] });
    mixer.message({ type: 'frame', cars: Float32Array.from([9500, 1, 1, 0, 5, 60, 1, 0, 16000, 1]) });
    const [left, right] = [new Float32Array(RATE), new Float32Array(RATE)];
    for (let at = 0; at < RATE; at += 125) mixer.process(left.subarray(at, at + 125), right.subarray(at, at + 125), 125);
    expect(loudness(left.subarray(0, RATE / 4))).toBeGreaterThan(0.05);
    expect(loudness(left.subarray(RATE * 0.9))).toBeLessThan(0.001);
  });
});

describe('the V8 of the stock cars', () => {
  /** Engine cycles a second at the revs where a driver changes up. The first car is tuned 2% low. */
  const cycle = (V8.revs[1] / 120) * 0.98;

  it('growls: notes far under the one of all eight cylinders are as strong as it', () => {
    const x = listen({ rpm: SHIFT_UP }, 1, 'v8');
    const all = near(x, cycle * 8);
    // Three and five in a cycle, from the uneven turns of the two sides.
    for (const deep of [3, 5]) expect(near(x, cycle * deep)).toBeGreaterThan(all * 0.6);
  });

  it('is far deeper than the V12, but has a bark that small speakers can play', () => {
    const share = (x: Float32Array, from: number, to: number) => {
      let sum = 0;
      for (let f = from; f < to; f += 4) sum += amount(x.subarray(0, 12000), f) ** 2;
      return sum;
    };
    const [v8, v12] = [listen({ rpm: SHIFT_UP }, 1, 'v8'), listen({ rpm: SHIFT_UP })];
    const deep = (x: Float32Array) => share(x, 30, 260) / share(x, 30, 3000);
    expect(deep(v8)).toBeGreaterThan(0.35);
    expect(deep(v12)).toBeLessThan(0.1);
    expect(share(v8, 450, 3000) / share(v8, 30, 3000)).toBeGreaterThan(0.1);
  });

  it('is quieter off the throttle, silent once it has stopped, and never clips in a pack', () => {
    const open = loudness(listen({}, 1, 'v8'));
    expect(loudness(listen({ load: 0 }, 1, 'v8'))).toBeLessThan(open * 0.7);
    expect(loudness(listen({ ignition: 0 }, 1, 'v8'))).toBeLessThan(open * 0.02);
    expect(listen({}, 24, 'v8').every((v) => Math.abs(v) < 1)).toBe(true);
  });
});

describe('the gears', () => {
  const run = (drive: Drive, seconds: number, moment: (t: number) => Partial<Moment>, each: () => void = () => undefined) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      drive.update({ ...RACING, ...moment(t) }, 1 / 60);
      each();
    }
  };

  it('go up to the top one at high revs, and down again on the brakes', () => {
    const drive = new Drive(0);
    let highest = 0;
    run(drive, 11, (t) => ({ speed: 8 * t, accel: 8 }), () => (highest = Math.max(highest, drive.rpm)));
    expect(drive.gear).toBe(6);
    expect(highest).toBeGreaterThan(SHIFT_UP - 600);
    expect(highest).toBeLessThanOrEqual(LIMIT);
    run(drive, 2, (t) => ({ speed: 88 - 35 * t, accel: -35 }));
    expect(drive.gear).toBeLessThanOrEqual(2);
    expect(drive.load).toBeLessThan(0.05);
  });

  it('of a stock car are four, and flat out on a big oval it stays in the last one', () => {
    const drive = new Drive(0, STOCK_BOX);
    const speed = (t: number) => 84 * (1 - Math.exp(-t / 11));
    run(drive, 40, (t) => ({ speed: speed(t), accel: (84 - speed(t)) / 11 }));
    expect(drive.gear).toBe(4);
    const heard = new Set<number>();
    run(drive, 10, (t) => ({ speed: 81 + 3 * Math.sin(t), accel: 0 }), () => heard.add(drive.gear));
    expect([...heard]).toEqual([4]);
    expect(drive.load).toBeGreaterThan(0.5);
  });

  it('are right at once for someone who joins in the middle', () => {
    const drive = new Drive(0);
    drive.update({ ...RACING, speed: 70 }, 10);
    expect(drive.gear).toBe(5);
    expect(drive.rpm).toBeGreaterThan(8700);
  });

  it('keep the revs up while the car leaves the grid', () => {
    const drive = new Drive(0);
    run(drive, 4, (t) => ({ toStart: 4 - t }));
    let lowest = Infinity;
    run(drive, 2, (t) => ({ toStart: -t, speed: Math.max(0, t - 0.4) * 11, accel: t > 0.4 ? 11 : 0 }), () => (lowest = Math.min(lowest, drive.rpm)));
    expect(lowest).toBeGreaterThan(5700);
  });

  it('go quiet in a car that has retired', () => {
    const drive = new Drive(0);
    drive.update({ ...RACING, speed: 20, retired: true }, 1);
    expect(drive.ignition).toBe(0);
  });
});

describe('the sound settings', () => {
  it('are kept, and anything odd is as usual', () => {
    expect(readSettings('{"on":false,"volume":0.3}')).toEqual({ on: false, volume: 0.3 });
    for (const odd of [null, '{broken', '7', '{"on":"no","volume":9}']) expect(readSettings(odd)).toEqual({ on: true, volume: 0.6 });
  });
});

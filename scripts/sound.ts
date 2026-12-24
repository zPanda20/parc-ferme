/**
 * Writes what the engines sound like as WAV files, to check them without playing a race:
 *
 *   sweep     each engine: one car from idle to the limiter and back
 *   onboard   each engine: part of a real race, right behind the leader
 *   trackside the same cars, with both engines, going by a camera on the main straight
 *   grid      the start, from beside the grid
 *
 * and says how loud each is, and how much of one processor core the mixer needs.
 *
 *   npm run sound -- <folder> [circuit]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { blankSample, sampleCar, standingsAt, TimelineBuffer, Track } from 'race-manager-3d-engine';
import teams from '../data/teams.json';
import { readRecording } from '../client/src/audio/cycles';
import { ENGINE_KINDS, type EngineKind } from '../client/src/audio/engines';
import { RaceMixer } from '../client/src/audio/mixer';
import { CAR_STRIDE } from '../client/src/audio/protocol';
import { RaceSound, type Listener } from '../client/src/audio/raceSound';
import { sim } from '../server/src/sim';
import type { Trait } from '../shared/drivers';
import { SNAPSHOT_TICKS } from '../shared/race';
import { trackDef } from '../shared/track';

const RATE = 48000;
const BLOCK = 128;
const [folder = 'sounds', circuit = 'monza'] = process.argv.slice(2);
mkdirSync(folder, { recursive: true });

const bytes = readFileSync(fileURLToPath(new URL('../assets/sounds/v12.wav', import.meta.url)));
const recording = readRecording(new Uint8Array(bytes).buffer);

/** 16-bit stereo. */
function wav(left: Float32Array, right: Float32Array): Buffer {
  const b = Buffer.alloc(44 + left.length * 4);
  b.write('RIFF', 0);
  b.writeUInt32LE(b.length - 8, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(2, 22);
  b.writeUInt32LE(RATE, 24);
  b.writeUInt32LE(RATE * 4, 28);
  b.writeUInt16LE(4, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(left.length * 4, 40);
  left.forEach((v, i) => {
    b.writeInt16LE(Math.round(v * 32767), 44 + i * 4);
    b.writeInt16LE(Math.round(right[i]! * 32767), 46 + i * 4);
  });
  return b;
}

/** @param picture called 60 times a second, to send the mixer its news */
function render(name: string, seconds: number, start: (mixer: RaceMixer) => (t: number) => void): void {
  const mixer = new RaceMixer(RATE);
  mixer.message({ type: 'recording', recording });
  const picture = start(mixer);
  const blocks = Math.ceil((seconds * RATE) / BLOCK);
  const [left, right] = [new Float32Array(blocks * BLOCK), new Float32Array(blocks * BLOCK)];
  let next = 0;
  let took = 0;
  for (let k = 0; k < blocks; k++) {
    const [from, to] = [k * BLOCK, (k + 1) * BLOCK];
    if (from / RATE >= next) {
      picture(next);
      next += 1 / 60;
    }
    const t0 = performance.now();
    mixer.process(left.subarray(from, to), right.subarray(from, to), BLOCK);
    took += performance.now() - t0;
  }
  writeFileSync(join(folder, `${name}.wav`), wav(left, right));
  const power = left.reduce((sum, v) => sum + v * v, 0) / left.length;
  const peak = left.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
  console.log(`${name}: ${(10 * Math.log10(power)).toFixed(1)} dB, peak ${peak.toFixed(2)}, ${(took / 10 / seconds).toFixed(1)}% of a core`);
}

for (const kind of ENGINE_KINDS) render(`sweep-${kind}`, 9, (mixer) => {
  mixer.message({ type: 'grid', engines: [kind] });
  return (t) => {
    const cars = new Float32Array(CAR_STRIDE);
    const up = Math.max(0, Math.min(1, (t - 1) / 5));
    const down = Math.max(0, (t - 7) / 2);
    const rpm = 2600 + 7800 * (up - down);
    cars.set([rpm, t > 1 && t < 7 ? 1 : 0, 1, t > 6.2 && t < 7 ? 1 : 0, 3, 40, 1, 0, 16000, 1]);
    mixer.message({ type: 'frame', cars });
  };
});

// A real race, as a client gets it.
const drivers = teams.drivers.filter((d) => teams.startingTeams.includes(d.team));
const entries = drivers.map(({ id, team, seat, name, code, number, skills, traits }) => ({ driverId: id, teamId: team, seat, name, code, number, skills, traits: traits as Trait[] }));
const race = await sim.create({ seed: 4, trackId: circuit, laps: 3, entries });
const buffer = new TimelineBuffer(race.info, SNAPSHOT_TICKS);
const frame = new Float32Array(race.info.carCount * race.info.stride);
while (buffer.frameCount * SNAPSHOT_TICKS < 60 * 170 && !race.finished) {
  buffer.addEvents(race.step([]).events);
  if (race.tick % SNAPSHOT_TICKS) continue;
  race.writeFrame(frame);
  buffer.addFrame(race.tick, frame);
}
race.dispose();

const track = new Track(trackDef(circuit));
const samples = entries.map(() => blankSample());

/** `ear` says where to listen from, and which car is in the picture. */
function scene(name: string, engines: EngineKind[], from: number, seconds: number, ear: (leader: number, t: number) => [Listener, number]): void {
  render(name, seconds, (mixer) => {
    const sound = new RaceSound(engines, (m) => mixer.message(m));
    return (t) => {
      const time = from + t;
      samples.forEach((sample, car) => sampleCar(buffer, time, car, sample));
      const [listener, shown] = ear(standingsAt(buffer, time)[0]!.car, time);
      sound.update(buffer, time, samples, shown, listener, 1 / 60);
    };
  });
}

const start = race.info.startTime;
/** Half the teams have one, half the other. */
const mixed = entries.map((_, car) => ENGINE_KINDS[(car >> 1) % 2]!);
let gridEar: Listener | null = null;
scene('grid', mixed, Math.max(0, start - 4), 14, () => {
  const { x, y, z, yaw } = samples[4]!;
  if (!gridEar) gridEar = { x: x + Math.cos(yaw) * 14, y: y + 2, z: z - Math.sin(yaw) * 14, fx: -Math.cos(yaw), fz: Math.sin(yaw), fov: 50 };
  return [gridEar, 0];
});
for (const kind of ENGINE_KINDS) scene(`onboard-${kind}`, entries.map(() => kind), start + 12, 32, (leader) => {
  const { x, y, z, yaw } = samples[leader]!;
  const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
  return [{ x: x - fx * 6, y: y + 2, z: z - fz * 6, fx, fz, fov: 60 }, leader];
});
// A lap later, beside the start line.
const line = track.paths.main.sample(track.lapLength - 100);
const passes = Array.from({ length: 1400 }, (_, i) => start + 40 + i / 10).find((t) => sampleCar(buffer, t, 0, blankSample()).lap >= 2) ?? start + 60;
for (const [name, engines] of [['trackside', mixed], ...ENGINE_KINDS.map((kind) => [`trackside-${kind}`, entries.map(() => kind)] as const)] as const)
  scene(name, [...engines], passes - 7, 14, (leader) => [{ x: line.x + 12, y: samples[leader]!.y + 3, z: line.z + 12, fx: -1, fz: -1, fov: 40 }, leader]);

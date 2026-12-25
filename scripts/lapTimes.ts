/**
 * Sends one car round every circuit on its own and writes down, in rules/openwheel/lapTimes.json:
 *
 *   lap      a lap on new mediums, in balanced mode (s)
 *   corners  how much of a lap the tyres count for: 0.5 if tyres that grip 2% less cost 1% of a lap (on an oval: how much a lap slows as they wear)
 *   rain     how much of a lap grip counts for on a wet road: 1 if a lap is as much slower as corners with that grip
 *   pit      what going through the pit lane costs, next to driving past it, without the time standing still (s)
 *
 * The crews' plans and the strategy page reckon with them.
 *
 *   npm run lap-times                      every circuit
 *   npm run lap-times -- monza spa         only these
 *
 * Run it after a change that makes cars clearly faster or slower, and for a new circuit.
 */
import { fork } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Track } from 'race-manager-3d-engine';
import { isOval } from '../rules/openwheel/ovals';
import { cornerSpeed, waterSlows } from '../rules/openwheel/tyres';
import { sim } from '../server/src/sim';
import { averageSkills } from '../shared/drivers';
import { F, TICK_RATE, WEAR_CHANNEL } from '../shared/race';
import type { PlannedStop } from '../shared/strategy';
import { hasPitLane, trackDef, TRACKS } from '../shared/track';

interface Measured {
  lap: number;
  corners: number;
  rain: number;
  pit?: number;
}

const FILE = fileURLToPath(new URL('../rules/openwheel/lapTimes.json', import.meta.url));
const SEEDS = [1, 2, 3];
/** Enough for mediums to go off, and on an oval as far as the fuel goes. */
const LONG = 20;
const LONG_OVAL = 11;
const SHORT = 6;
const STOP_AT = 3;
/** What `rain` is measured with: any tyres and water would do. */
const RAIN = { tyre: 'wet', water: 0.6 } as const;
const TROUBLE = ['mistake', 'spin', 'off', 'failure', 'damage'];

interface Lap {
  seconds: number;
  /** Halfway. */
  wear: number;
  trouble: boolean;
}

/** One car alone, as good as the average driver. Gives its laps, the first one left out. In the rain it is on RAIN's tyres. */
async function drive(trackId: string, laps: number, stops: PlannedStop[], seed: number, rain = false): Promise<{ laps: Lap[]; standing: number }> {
  const entry = { driverId: 'a', teamId: 'a', seat: 1, name: 'A', code: 'AAA', number: 1, skills: averageSkills(), traits: [] };
  const { tyre, water } = RAIN;
  const race = await sim.create({
    seed,
    trackId,
    laps,
    weather: rain ? { rain: [[0, water]], water, drift: 0 } : null,
    entries: [{ ...entry, strategy: { start: rain ? tyre : 'medium', stops } }],
  });
  const { stride, channels } = race.info;
  const frame = new Float32Array(stride);
  const wearAt = stride - channels.length + channels.indexOf(WEAR_CHANNEL);
  const done: Lap[] = [];
  let [lap, since, wear, trouble, standing] = [0, 0, 0, false, 0];
  while (!race.finished) {
    const { events } = race.step([]);
    trouble ||= events.some((e) => TROUBLE.includes(e.type));
    standing += events.find((e) => e.type === 'pit-stop')?.value ?? 0;
    if (race.tick % 2) continue;
    race.writeFrame(frame);
    const over = events.some((e) => e.type === 'finish');
    if (frame[F.lap] === lap && !over) continue;
    const now = race.tick / TICK_RATE;
    if (lap > 1) done.push({ seconds: now - since, wear: (wear + frame[wearAt]!) / 2, trouble });
    [lap, since, wear, trouble] = [frame[F.lap]!, now, frame[wearAt]!, false];
    if (over || lap > laps) break;
  }
  race.dispose();
  return { laps: done, standing };
}

const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

async function measure(trackId: string): Promise<Measured> {
  const long = (await Promise.all(SEEDS.map((seed) => drive(trackId, isOval(new Track(trackDef(trackId))) ? LONG_OVAL : LONG, [], seed)))).flatMap((r) => r.laps).filter((l) => !l.trouble);
  // A straight line through them: the time against the corner speed lost.
  const lost = long.map((l) => 1 - cornerSpeed('medium', l.wear));
  const [x, y] = [mean(lost), mean(long.map((l) => l.seconds))];
  const slope = Math.max(0, mean(long.map((l, i) => (lost[i]! - x) * (l.seconds - y))) / mean(lost.map((v) => (v - x) ** 2)));
  const lap = y - slope * x;
  const wet = (await Promise.all(SEEDS.map((seed) => drive(trackId, SHORT, [], seed, true)))).flatMap((r) => r.laps).filter((l) => !l.trouble);
  const rain = mean(wet.map((l) => l.seconds - lap - slope * (1 - cornerSpeed(RAIN.tyre, l.wear)))) / lap / waterSlows(RAIN.tyre, RAIN.water);
  const result: Measured = { lap: Number(lap.toFixed(2)), corners: Number((slope / lap).toFixed(3)), rain: Number(rain.toFixed(2)) };
  if (!hasPitLane(trackDef(trackId))) return result;
  const pits: number[] = [];
  for (let seed = 11; pits.length < 3 && seed < 30; seed++) {
    const { laps, standing } = await drive(trackId, SHORT, [{ lap: STOP_AT, tyre: 'medium' }], seed);
    if (laps.some((l) => l.trouble) || !standing) continue;
    pits.push(laps.reduce((sum, l) => sum + l.seconds - lap - slope * (1 - cornerSpeed('medium', l.wear)), -standing));
  }
  return { ...result, pit: Number(mean(pits).toFixed(1)) };
}

const inChild = (trackId: string): Promise<Measured> =>
  new Promise((done, fail) => {
    const child = fork(fileURLToPath(import.meta.url), { execArgv: process.execArgv });
    child.once('message', (result) => done(result as Measured));
    child.once('error', fail);
    child.once('exit', (code) => fail(new Error(`The races at ${trackId} stopped (${code}).`)));
    child.send(trackId);
  });

if (process.send) {
  process.once('message', (trackId) => {
    void measure(trackId as string).then((result) => process.send!(result, () => process.disconnect()));
  });
} else {
  const wanted = process.argv.slice(2);
  const jobs = TRACKS.map((t) => t.id).filter((id) => wanted.length === 0 || wanted.includes(id));
  const times = JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, Measured>;
  await Promise.all(
    Array.from({ length: Math.max(1, availableParallelism() - 1) }, async () => {
      for (let id = jobs.shift(); id; id = jobs.shift()) {
        times[id] = await inChild(id);
        console.log(id, times[id]);
      }
    }),
  );
  const rows = Object.keys(times).sort().map((id) => `  ${JSON.stringify(id)}: ${JSON.stringify(times[id])}`);
  writeFileSync(FILE, `{\n${rows.join(',\n')}\n}\n`);
}

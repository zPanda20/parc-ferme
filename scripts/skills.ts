/**
 * What each driver skill and trait is worth on its own: seconds a lap, next to an average driver, for a
 * car alone on the road. Negative is quicker. The numbers behind it are in config/drivers.ts.
 *
 *   npm run skills                       four circuits
 *   npm run skills -- monza spa          only these
 *
 * Skills for fights (composure, aggression) don't show here: `npm run drama` counts what they do.
 */
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { averageSkills, type Skills, type Trait } from '../shared/drivers';
import { sim } from '../server/src/sim';
import { F, TICK_RATE } from '../shared/race';
import type { WeatherPlan } from '../shared/weather';

const LAPS = 5;
const SEEDS = [1, 2, 3];
const TROUBLE = ['mistake', 'spin', 'off', 'failure', 'damage'];

/** Moderate rain, for the tests on a wet road. */
const RAIN: WeatherPlan = { rain: [[0, 0.4]], water: 0.4, drift: 0 };

interface Test {
  name: string;
  skills?: Partial<Skills>;
  traits?: Trait[];
  wet?: boolean;
}

/** Each lap (s), without the first. null: something went wrong in it. */
async function drive(trackId: string, { skills, traits = [], wet = false }: Omit<Test, 'name'>, seed: number): Promise<(number | null)[]> {
  const entry = { driverId: 'a', teamId: 'a', seat: 1, name: 'A', code: 'AAA', number: 1, skills: { ...averageSkills(), ...skills }, traits, strategy: { start: wet ? 'intermediate' as const : 'medium' as const, stops: [] } };
  const race = await sim.create({ seed, trackId, laps: LAPS, entries: [entry], weather: wet ? RAIN : null });
  const frame = new Float32Array(race.info.stride);
  const laps: (number | null)[] = [];
  let [lap, since, trouble] = [0, 0, false];
  while (!race.finished) {
    const { events } = race.step([]);
    trouble ||= events.some((e) => TROUBLE.includes(e.type));
    race.writeFrame(frame);
    const over = events.some((e) => e.type === 'finish');
    if (!over && frame[F.lap] === lap) continue;
    if (lap > 1) laps.push(trouble ? null : (race.tick - since) / TICK_RATE);
    [lap, since, trouble] = [frame[F.lap]!, race.tick, false];
    if (over) break;
  }
  race.dispose();
  return laps;
}

const TESTS: Test[] = [
  ...(['cornering', 'braking', 'control', 'smoothness', 'consistency'] as const).flatMap((s) => [10, 20].map((v) => ({ name: `${s} ${v}`, skills: { [s]: v } }))),
  { name: 'all of them 10', skills: averageSkills(10) },
  { name: 'all of them 20', skills: averageSkills(20) },
  { name: 'nervous (alone, so leading)', traits: ['nervous'] },
  ...[10, 20].map((control) => ({ name: `in the rain, control ${control}`, skills: { control }, wet: true })),
  { name: 'in the rain, rainmaster', traits: ['rainmaster'], wet: true },
];

const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
type Row = [name: string, seconds: number];

async function measure(id: string): Promise<Row[]> {
  const usual = { dry: [] as (number | null)[][], wet: [] as (number | null)[][] };
  for (const seed of SEEDS) {
    usual.dry.push(await drive(id, {}, seed));
    usual.wet.push(await drive(id, { wet: true }, seed));
  }
  const rows: Row[] = [
    ['average driver (s)', mean(usual.dry.flat().filter((l) => l !== null))],
    ['average driver, in the rain (s)', mean(usual.wet.flat().filter((l) => l !== null))],
  ];
  for (const { name, ...test } of TESTS) {
    const gaps: number[] = [];
    for (const [i, seed] of SEEDS.entries()) {
      // Lap by lap: the same seed gives both drivers the same luck.
      const other = usual[test.wet ? 'wet' : 'dry'][i]!;
      (await drive(id, test, seed)).forEach((lap, n) => lap !== null && other[n] && gaps.push(lap - other[n]));
    }
    rows.push([name, mean(gaps)]);
  }
  return rows;
}

const inChild = (trackId: string): Promise<Row[]> =>
  new Promise((done, fail) => {
    const child = fork(fileURLToPath(import.meta.url), { execArgv: process.execArgv });
    child.once('message', (rows) => done(rows as Row[]));
    child.once('error', fail);
    child.once('exit', (code) => fail(new Error(`The laps at ${trackId} stopped (${code}).`)));
    child.send(trackId);
  });

if (process.send) {
  process.once('message', (trackId) => {
    void measure(trackId as string).then((rows) => process.send!(rows, () => process.disconnect()));
  });
} else {
  const tracks = process.argv.slice(2).length ? process.argv.slice(2) : ['monza', 'silverstone', 'barcelona', 'norisring'];
  for (const id of tracks) await sim.prepare(id);
  const all: Row[][] = [];
  const jobs = [...tracks.entries()];
  await Promise.all(
    Array.from({ length: Math.max(1, availableParallelism()) }, async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) all[job[0]] = await inChild(job[1]);
    }),
  );
  console.log('Seconds a lap next to an average driver, alone on the road:');
  console.table(Object.fromEntries(all[0]!.map(([name], row) => [name, Object.fromEntries(tracks.map((id, i) => [id, Number(all[i]![row]![1].toFixed(2))]))])));
}

/**
 * Runs races on the ovals and shows, lap by lap, how the field holds together: does it start as a
 * pack on fresh tyres, and does it come apart as they wear?
 *
 *   npm run ovals                                       every oval, 8 races of 20 laps each
 *   npm run ovals -- --tracks daytona-oval --races 16 --laps 12
 *   npm run ovals -- --cars stock                       with stock cars
 *
 * The same command always runs the same races, so run it before and after changing config/ovals.ts.
 */
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { sampleOf } from './ovalLaps';
import { sim } from '../server/src/sim';
import { CAR_TYPES, type CarType } from '../shared/carSetup';
import { isTrack, TRACKS } from '../shared/track';

interface Job {
  trackId: string;
  laps: number;
  cars: CarType;
  seeds: number[];
}
type Rows = Awaited<ReturnType<typeof sampleOf>>;

const inChild = (job: Job): Promise<Rows> =>
  new Promise((done, fail) => {
    const child = fork(fileURLToPath(import.meta.url), { execArgv: process.execArgv });
    child.once('message', (rows) => done(rows as Rows));
    child.once('error', fail);
    child.once('exit', (code) => fail(new Error(`The races on ${job.trackId} stopped (${code}).`)));
    child.send(job);
  });

const middle = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? NaN;
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);

async function main(): Promise<void> {
  const all = TRACKS.filter((t) => t.id.endsWith('-oval')).map((t) => t.id);
  const { values } = parseArgs({
    options: { tracks: { type: 'string', default: all.join(',') }, races: { type: 'string', default: '8' }, laps: { type: 'string', default: '20' }, cars: { type: 'string', default: 'open-wheel' } },
  });
  const tracks = values.tracks.split(',');
  const unknown = tracks.filter((id) => !isTrack(id));
  if (unknown.length) throw new Error(`No such circuit: ${unknown.join(', ')}.`);
  const [races, laps] = [Number(values.races), Number(values.laps)];
  if (!(races >= 1 && laps >= 2)) throw new Error('--races must be 1 or more, and --laps 2 or more.');
  const cars = CAR_TYPES.find((c) => c === values.cars);
  if (!cars) throw new Error(`--cars must be one of ${CAR_TYPES.join(', ')}.`);
  for (const id of tracks) await sim.prepare(id, cars);
  const jobs = tracks.flatMap((trackId) => Array.from({ length: races }, (_, i): Job => ({ trackId, laps, cars, seeds: [i + 1] })));
  const found = new Map<string, Rows>(tracks.map((id) => [id, { laps: [], races: [] }]));
  await Promise.all(
    Array.from({ length: Math.max(1, availableParallelism()) }, async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) {
        const rows = await inChild(job);
        found.get(job.trackId)!.laps.push(...rows.laps);
        found.get(job.trackId)!.races.push(...rows.races);
      }
    }),
  );
  for (const id of tracks) {
    const rows = found.get(id)!;
    console.log(`\n${id}, ${sim.id}: ${races} races of ${laps} laps, ${cars} cars`);
    console.table(
      Object.fromEntries(
        Array.from({ length: laps - 1 }, (_, i) => i + 2).map((lap) => {
          const here = rows.laps.filter((r) => r.lap === lap && !r.pits);
          return [
            `lap ${lap}`,
            {
              'lap time (s)': Number(middle(here.map((r) => r.seconds)).toFixed(2)),
              'tyre wear': Number(mean(here.map((r) => r.wear)).toFixed(2)),
              'fuel (laps)': Number(mean(here.map((r) => r.fuel)).toFixed(1)),
              'within 1 s of the car ahead (%)': Math.round(100 * mean(here.map((r) => (r.gap < 1 ? 1 : 0)))),
              'cars running nose to tail (biggest pack)': Number(mean(rows.races.map((r) => r.packs[lap] ?? 0)).toFixed(1)),
              'passes a race': Number(mean(rows.races.map((r) => r.passes[lap] ?? 0)).toFixed(1)),
              'cars stopping': Number(mean(rows.races.map((r) => r.stops[lap] ?? 0)).toFixed(1)),
            },
          ];
        }),
      ),
    );
    const of = (pick: (r: Rows['races'][number]) => number) => Number(mean(rows.races.map(pick)).toFixed(2));
    console.table({
      'winning margin (s)': of((r) => r.margin),
      'stops per car': of((r) => r.stopsPerCar),
      'cars out of fuel': of((r) => r.dry),
      'cars finishing (%)': of((r) => r.finished),
      contacts: of((r) => r.contacts),
      spins: of((r) => r.spins),
      'parts damaged': of((r) => r.damage),
      'pairs side by side (s)': of((r) => r.beside),
      ...(cars === 'stock' && { 'leaning on another car': of((r) => r.leans), 'slides caught': of((r) => r.slides) }),
    });
  }
}

if (process.send) {
  process.once('message', (job) => {
    const { trackId, laps, cars, seeds } = job as Job;
    void sampleOf(trackId, laps, seeds, cars).then((rows) => process.send!(rows, () => process.disconnect()));
  });
} else await main();

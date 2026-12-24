/**
 * Runs many races on several circuits and counts what happens in them, to tune the rules by.
 *
 *   npm run drama                                       five circuits, 20 races of 5 laps each
 *   npm run drama -- --tracks monza,spa --races 40 --laps 8
 *   npm run drama -- --weather showers                 or wet, or any (default: dry)
 *
 * The same command always runs the same races, so run it before and after a change and compare.
 * The first run on a circuit also works out its racing lines, which can take a minute.
 */
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Track } from 'race-manager-3d-engine';
import { TICK_RATE, type RaceEvent } from '../shared/race';
import { racingField } from '../server/src/db/roomStore';
import { qualify } from '../rules/openwheel/qualifying';
import { newSeason } from '../server/src/offline/offlineGame';
import { newRaceSetup } from '../server/src/race/setup';
import { newWeather } from '../server/src/race/weather';
import { sim } from '../server/src/sim';
import { linesFor } from '../server/src/sim/lines';
import { isTrack, trackDef } from '../shared/track';
import { WEATHERS, type Weather } from '../shared/weather';
import { BattleFinder, bendsOf } from './battles';

const TRACKS = ['monza', 'silverstone', 'barcelona', 'interlagos', 'norisring'];
/** Someone who had trouble this long ago (s) is easy to pass: that isn't counted as a clean pass. */
const TROUBLE = 20;
/** Look for battles every this many ticks. Even: frames are up to date on even ticks. */
const LOOK = 6;
/** A place taken back within this long (s) counts as fighting back. */
const ANSWER = 30;

interface Job {
  trackId: string;
  laps: number;
  weather: Weather;
  seeds: number[];
}

/** Sums over races. `counts` has every kind of event, by type (and note, for failures). */
interface Tally {
  races: number;
  counts: Record<string, number>;
  /** Passes after the first lap. */
  passes: number;
  /** Those on a car that was healthy and had not just been hit, spun or made a mistake. */
  cleanPasses: number;
  /** Places taken straight back from the car that had just passed. */
  answers: number;
  /** After the first lap, for each pair of cars: time side by side (s), and battles through this many bends. */
  beside: number;
  battles: number;
  battles2: number;
  battles3: number;
  /** Those through two or more bends without touching, and the most bends in one of them. */
  clean2: number;
  clean3: number;
  mostBends: number;
  /** How many places the average car finished from its grid place. */
  placesMoved: number;
  /** Winning margin and the average best lap (s). */
  margin: number;
  bestLap: number;
  finished: number;
  cars: number;
}

async function run({ trackId, laps, weather, seeds }: Job): Promise<Tally> {
  const field = racingField(newSeason());
  const tally: Tally = { races: 0, counts: {}, passes: 0, cleanPasses: 0, answers: 0, beside: 0, battles: 0, battles2: 0, battles3: 0, clean2: 0, clean3: 0, mostBends: 0, placesMoved: 0, margin: 0, bestLap: 0, finished: 0, cars: 0 };
  const bends = bendsOf((await linesFor(new Track(trackDef(trackId)))).lines.main!);
  const lap = new Track(trackDef(trackId)).paths.main!.length;
  for (const seed of seeds) {
    const race = await sim.create(await qualify(sim, newRaceSetup(field, trackId, laps, seed, undefined, newWeather(weather, seed))));
    const events: RaceEvent[] = [];
    const finder = new BattleFinder(race.info, lap, bends);
    const frame = new Float32Array(race.info.carCount * race.info.stride);
    while (!race.finished) {
      events.push(...race.step([]).events);
      if (race.tick % LOOK) continue;
      race.writeFrame(frame);
      finder.frame(race.tick / TICK_RATE, LOOK / TICK_RATE, frame);
    }
    const results = race.results();
    race.dispose();

    // A pass is only known some seconds after it happened.
    events.sort((a, b) => a.t - b.t);
    const secondLap = events.find((e) => e.type === 'lap' && e.value === 2)?.t ?? Infinity;
    const trouble = new Map<number, number>();
    for (const { t, type, cars, note } of events) {
      const kind = type === 'failure' || note === 'under pressure' ? `${type}: ${note}` : type;
      tally.counts[kind] = (tally.counts[kind] ?? 0) + 1;
      if (type === 'overtake' && t > secondLap) {
        tally.passes++;
        if (t - (trouble.get(cars[1]!) ?? -Infinity) > TROUBLE) tally.cleanPasses++;
      }
      if (type === 'failure') trouble.set(cars[0]!, Infinity);
      const hurt = type === 'contact' ? cars : type === 'spin' || type === 'mistake' || type === 'stall' ? cars.slice(0, 1) : [];
      for (const car of hurt) trouble.set(car, Math.max(t, trouble.get(car) ?? 0));
    }
    const lost = new Map<string, number>();
    for (const { t, type, cars } of events) {
      if (type !== 'overtake') continue;
      const [a, b] = cars as [number, number];
      if (t > secondLap && t - (lost.get(`${b}/${a}`) ?? -Infinity) < ANSWER) tally.answers++;
      lost.set(`${a}/${b}`, t);
    }
    for (const battle of finder.finish(events)) {
      if (battle.from < secondLap) continue;
      tally.beside += battle.beside;
      if (battle.bends >= 1) tally.battles++;
      if (battle.bends >= 2) tally.battles2++;
      if (battle.bends >= 3) tally.battles3++;
      if (battle.touched) continue;
      if (battle.bends >= 2) tally.clean2++;
      if (battle.bends >= 3) tally.clean3++;
      tally.mostBends = Math.max(tally.mostBends, battle.bends);
    }
    const home = results.filter((r) => r.totalTime !== null);
    tally.races++;
    tally.cars += results.length;
    tally.finished += home.length;
    tally.placesMoved += results.reduce((sum, r) => sum + Math.abs(r.position - r.gridPosition), 0) / results.length;
    if (home.length > 1) tally.margin += home[1]!.totalTime! - home[0]!.totalTime!;
    const laptimes = results.flatMap((r) => r.bestLap ?? []);
    tally.bestLap += laptimes.reduce((a, b) => a + b, 0) / Math.max(1, laptimes.length);
  }
  return tally;
}

function add(a: Tally, b: Tally): Tally {
  const counts = { ...a.counts };
  for (const [kind, n] of Object.entries(b.counts)) counts[kind] = (counts[kind] ?? 0) + n;
  const sum = { ...a, counts };
  for (const key of ['races', 'passes', 'cleanPasses', 'answers', 'beside', 'battles', 'battles2', 'battles3', 'clean2', 'clean3', 'placesMoved', 'margin', 'bestLap', 'finished', 'cars'] as const) sum[key] += b[key];
  sum.mostBends = Math.max(a.mostBends, b.mostBends);
  return sum;
}

const inChild = (job: Job): Promise<Tally> =>
  new Promise((done, fail) => {
    const child = fork(fileURLToPath(import.meta.url), { execArgv: process.execArgv });
    child.once('message', (tally) => done(tally as Tally));
    child.once('error', fail);
    child.once('exit', (code) => fail(new Error(`The races on ${job.trackId} stopped (${code}).`)));
    child.send(job);
  });

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      tracks: { type: 'string', default: TRACKS.join(',') },
      races: { type: 'string', default: '20' },
      laps: { type: 'string', default: '5' },
      weather: { type: 'string', default: 'dry' },
    },
  });
  const tracks = values.tracks.split(',');
  const races = Number(values.races);
  const laps = Number(values.laps);
  const weather = WEATHERS.find((w) => w === values.weather);
  if (!weather) throw new Error(`--weather must be one of ${WEATHERS.join(', ')}.`);
  const unknown = tracks.filter((id) => !isTrack(id));
  if (unknown.length) throw new Error(`No such circuit: ${unknown.join(', ')}.`);
  if (!(races >= 1 && laps >= 1)) throw new Error('--races and --laps must be 1 or more.');

  for (const id of tracks) await sim.prepare(id);
  const workers = Math.max(1, availableParallelism());
  const share = Math.ceil(races / workers);
  const jobs = tracks.flatMap((trackId) =>
    Array.from({ length: Math.ceil(races / share) }, (_, w) => ({
      trackId,
      laps,
      weather,
      seeds: Array.from({ length: Math.min(share, races - w * share) }, (_, i) => w * share + i + 1),
    })),
  );
  const totals = new Map<string, Tally>();
  await Promise.all(
    Array.from({ length: workers }, async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) {
        const tally = await inChild(job);
        const before = totals.get(job.trackId);
        totals.set(job.trackId, before ? add(before, tally) : tally);
      }
    }),
  );

  const all = tracks.map((id) => totals.get(id)!);
  const kinds = [...new Set(all.flatMap((t) => Object.keys(t.counts)))].filter((k) => !['lights-out', 'lap', 'finish', 'overtake', 'fastest-lap', 'weather'].includes(k)).sort();
  const row = (of: (t: Tally) => number, digits = 1) => Object.fromEntries(tracks.map((id, i) => [id, Number(of(all[i]!).toFixed(digits))]));
  console.log(`${sim.id}: ${races} races of ${laps} laps (weather: ${weather}) on each circuit, seeds 1 to ${races}. Per race:`);
  console.table({
    'passes after lap 1': row((t) => t.passes / t.races),
    '  on a healthy car': row((t) => t.cleanPasses / t.races),
    '  taken straight back': row((t) => t.answers / t.races),
    'side by side (s)': row((t) => t.beside / t.races),
    'battles through a bend': row((t) => t.battles / t.races),
    '  2 bends or more': row((t) => t.battles2 / t.races),
    '    without contact': row((t) => t.clean2 / t.races),
    '  3 bends or more': row((t) => t.battles3 / t.races),
    '    without contact ': row((t) => t.clean3 / t.races),
    'most bends in a clean one': row((t) => t.mostBends),
    'passes on lap 1': row((t) => ((t.counts['overtake'] ?? 0) - t.passes) / t.races),
    'places moved per car': row((t) => t.placesMoved / t.races),
    'winning margin (s)': row((t) => t.margin / t.races, 2),
    'average best lap (s)': row((t) => t.bestLap / t.races, 2),
    'cars finishing (%)': row((t) => (100 * t.finished) / t.cars),
    ...Object.fromEntries(kinds.map((kind) => [kind, row((t) => (t.counts[kind] ?? 0) / t.races)])),
  });
}

if (process.send) {
  process.once('message', (job) => {
    void run(job as Job).then((tally) => process.send!(tally, () => process.disconnect()));
  });
} else await main();

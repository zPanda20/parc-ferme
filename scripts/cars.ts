/**
 * How the four cars a principal can choose compare on the circuits, to tune config/cars.ts by.
 *
 *   npm run cars                               lap times alone on the road, and points from races
 *   npm run cars -- --tracks monza,spa --races 20 --laps 8
 *   npm run cars -- --races 0                  lap times only
 *
 * The ovals are left out unless you name them: the cars are not meant to be even there.
 * Every driver is an average one, so only the car counts. In the races every team has a random car. Keep --races a multiple of four.
 * The first run on a circuit also works out its racing lines, which can take a minute.
 */
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Track } from 'race-manager-3d-engine';
import { gridGain } from '../rules/openwheel/carSetup';
import { sim } from '../server/src/sim';
import { CAR_SETUPS, mixedSetups, type CarSetup } from '../shared/carSetup';
import { averageSkills } from '../shared/drivers';
import { F, TICK_RATE, type RaceEntry } from '../shared/race';
import { createRng } from '../shared/rng';
import { POINTS } from '../shared/season';
import { isTrack, REAL_TRACKS, trackDef } from '../shared/track';

const NAMES = ['high V10', 'high V12', 'low V10', 'low V12'];
const TEAMS = 12;

interface Job {
  trackId: string;
  laps: number;
  races: number;
}
/** For each of CAR_SETUPS: its lap (s), and points per car in a race. */
interface Answer {
  lap: number[];
  points: number[];
}

const entryOf = (i: number, car: CarSetup): RaceEntry => ({ driverId: `d${i}`, teamId: `t${i >> 1}`, seat: (i % 2) + 1, name: `D${i}`, code: `D${i}`, number: i + 1, skills: averageSkills(), traits: [], ...car });

/** The best of three flying laps. */
async function lapOf(trackId: string, car: CarSetup): Promise<number> {
  const race = await sim.create({ seed: 1, trackId, laps: 4, entries: [{ ...entryOf(0, car), strategy: { start: 'medium', stops: [] } }] });
  const frame = new Float32Array(race.info.stride);
  let [lap, since, best] = [0, 0, Infinity];
  while (!race.finished) {
    race.step([]);
    race.writeFrame(frame);
    if (!race.finished && frame[F.lap] === lap) continue;
    if (lap > 1) best = Math.min(best, (race.tick - since) / TICK_RATE);
    [lap, since] = [frame[F.lap]!, race.tick];
  }
  race.dispose();
  return best;
}

async function measure({ trackId, laps, races }: Job): Promise<Answer> {
  const lap: number[] = [];
  for (const car of CAR_SETUPS) lap.push(await lapOf(trackId, car));
  const track = new Track(trackDef(trackId));
  const [points, cars] = [[0, 0, 0, 0], [0, 0, 0, 0]];
  for (let seed = 1; seed <= races; seed++) {
    // In every four races each car has each team's luck once, because a place on the grid counts for a lot.
    const turn = (seed - 1) % 4;
    const draw = [...trackId].reduce((sum, letter) => sum * 31 + letter.charCodeAt(0), (seed - 1) >> 2);
    const mix = mixedSetups(TEAMS, createRng(draw)).map((car) => CAR_SETUPS[(CAR_SETUPS.indexOf(car) + turn) % 4]!);
    // The grid is by the car and some luck, as in the game.
    const luck = createRng(draw + 1);
    const grid = Array.from({ length: 2 * TEAMS }, (_, i) => mix[i % TEAMS]!)
      .map((car, i) => ({ car, i, score: gridGain(car, track) + luck() * 20 }))
      .sort((a, b) => b.score - a.score);
    const race = await sim.create({ seed, trackId, laps, entries: grid.map(({ car, i }) => ({ ...entryOf(i, car), teamId: `t${i % TEAMS}` })) });
    while (!race.finished) race.step([]);
    for (const { car, position, totalTime } of race.results()) {
      const kind = CAR_SETUPS.indexOf(grid[car]!.car);
      cars[kind]!++;
      if (totalTime !== null) points[kind]! += POINTS[position - 1] ?? 0;
    }
    race.dispose();
  }
  return { lap, points: points.map((p, i) => p / Math.max(1, cars[i]!)) };
}

const inChild = (job: Job): Promise<Answer> =>
  new Promise((done, fail) => {
    const child = fork(fileURLToPath(import.meta.url), { execArgv: process.execArgv });
    child.once('message', (answer) => done(answer as Answer));
    child.once('error', fail);
    child.once('exit', (code) => fail(new Error(`The laps at ${job.trackId} stopped (${code}).`)));
    child.send(job);
  });

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { tracks: { type: 'string', default: REAL_TRACKS.filter((id) => !id.endsWith('-oval')).join(',') }, races: { type: 'string', default: '8' }, laps: { type: 'string', default: '5' } },
  });
  const tracks = values.tracks.split(',');
  const unknown = tracks.filter((id) => !isTrack(id));
  if (unknown.length) throw new Error(`No such circuit: ${unknown.join(', ')}.`);
  const [races, laps] = [Number(values.races), Number(values.laps)];
  if (!(races >= 0 && races % 4 === 0 && laps >= 1)) throw new Error('--races must be 0 or a multiple of 4, and --laps 1 or more.');
  for (const id of tracks) await sim.prepare(id);

  const answers: Answer[] = [];
  const jobs = [...tracks.entries()];
  await Promise.all(
    Array.from({ length: Math.max(1, availableParallelism()) }, async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) answers[job[0]] = await inChild({ trackId: job[1], laps, races });
    }),
  );

  const row = (list: number[]) => Object.fromEntries(NAMES.map((name, i) => [name, Number(list[i]!.toFixed(2))]));
  const mean = (lists: number[][]) => NAMES.map((_, i) => lists.reduce((sum, list) => sum + list[i]!, 0) / lists.length);
  /** Seconds a lap next to the average of the four, for a lap of 90 s, so that long circuits don't count for more. */
  const share = ({ lap }: Answer) => {
    const average = lap.reduce((a, b) => a + b, 0) / lap.length;
    return lap.map((l) => (l / average - 1) * 90);
  };
  console.log('Seconds next to the average car, on a lap of 90 s. Negative is quicker:');
  console.table({ ...Object.fromEntries(tracks.map((id, i) => [id, row(share(answers[i]!))])), 'ALL CIRCUITS': row(mean(answers.map(share))) });
  if (races === 0) return;
  console.log(`Points per car and race, ${races} races of ${laps} laps on each circuit. Even would be ${(POINTS.reduce((a, b) => a + b, 0) / (2 * TEAMS)).toFixed(1)}:`);
  console.table({ ...Object.fromEntries(tracks.map((id, i) => [id, row(answers[i]!.points)])), 'ALL CIRCUITS': row(mean(answers.map((a) => a.points))) });
}

if (process.send) {
  process.once('message', (job) => {
    void measure(job as Job).then((answer) => process.send!(answer, () => process.disconnect()));
  });
} else await main();

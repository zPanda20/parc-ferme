/**
 * Races the whole field on every circuit and writes down a usual lap time for each, in
 * rules/openwheel/lapTimes.json. The crews' plans and the strategy page reckon with them.
 *
 *   npm run lap-times                      every circuit
 *   npm run lap-times -- monza spa         only these
 *
 * Run it after a change that makes cars clearly faster or slower, and for a new circuit.
 */
import { fork } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { racingField } from '../server/src/db/roomStore';
import { newSeason } from '../server/src/offline/offlineGame';
import { newRaceSetup } from '../server/src/race/setup';
import { sim } from '../server/src/sim';
import { TRACKS } from '../shared/track';

const FILE = fileURLToPath(new URL('../rules/openwheel/lapTimes.json', import.meta.url));
const LAPS = 6;
const SEEDS = [1, 2];
/** Circuits at once: each has racing lines to work out first. */
const AT_ONCE = 3;

/** The middle one of all laps from the third on: the field has spread out by then. */
async function usualLap(trackId: string): Promise<number> {
  const laps: number[] = [];
  for (const seed of SEEDS) {
    const race = await sim.create(newRaceSetup(racingField(newSeason()), trackId, LAPS, seed));
    const last = new Map<number, number>();
    while (!race.finished)
      for (const { type, t, cars, value } of race.step([]).events) {
        if (type !== 'lap' && type !== 'finish') continue;
        const car = cars[0]!;
        const before = last.get(car);
        if (before !== undefined && (type === 'finish' || value! > 3)) laps.push(t - before);
        last.set(car, t);
      }
    race.dispose();
  }
  return laps.sort((a, b) => a - b)[Math.floor(laps.length / 2)]!;
}

const inChild = (trackId: string): Promise<number> =>
  new Promise((done, fail) => {
    const child = fork(fileURLToPath(import.meta.url), { execArgv: process.execArgv });
    child.once('message', (seconds) => done(seconds as number));
    child.once('error', fail);
    child.once('exit', (code) => fail(new Error(`The races at ${trackId} stopped (${code}).`)));
    child.send(trackId);
  });

if (process.send) {
  process.once('message', (trackId) => {
    void usualLap(trackId as string).then((seconds) => process.send!(seconds, () => process.disconnect()));
  });
} else {
  const wanted = process.argv.slice(2);
  const jobs = TRACKS.map((t) => t.id).filter((id) => wanted.length === 0 || wanted.includes(id));
  const times = JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, number>;
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let id = jobs.shift(); id; id = jobs.shift()) {
        times[id] = Number((await inChild(id)).toFixed(1));
        console.log(`${id}: ${times[id]} s`);
      }
    }),
  );
  writeFileSync(FILE, `${JSON.stringify(times, Object.keys(times).sort(), 2)}\n`);
}

/** Races on an oval, written down lap by lap. For ovals.ts and its test. */
import { racingField } from '../server/src/db/roomStore';
import { newSeason } from '../server/src/offline/offlineGame';
import { newRaceSetup } from '../server/src/race/setup';
import { sim } from '../server/src/sim';
import { F, TICK_RATE, WEAR_CHANNEL } from '../shared/race';

export interface OvalLap {
  lap: number;
  seconds: number;
  wear: number;
  /** -1 where there is no fuel to mind. */
  fuel: number;
  /** Behind the car ahead on the road at the end of the lap (s). */
  gap: number;
  /** The lap went through the pits, or the one before did. */
  pits: boolean;
}

export interface OvalRace {
  /** By lap: the most cars that follow each other within PACK seconds as they end it, the places gained by passing, and the cars that came in. */
  packs: Record<number, number>;
  passes: Record<number, number>;
  stops: Record<number, number>;
  margin: number;
  stopsPerCar: number;
  dry: number;
  finished: number;
  contacts: number;
}

/** Cars this close (s) run as one pack. */
const PACK = 0.6;

export async function sampleOf(trackId: string, laps: number, seeds: readonly number[]): Promise<{ laps: OvalLap[]; races: OvalRace[] }> {
  const field = racingField(newSeason());
  const rows: { laps: OvalLap[]; races: OvalRace[] } = { laps: [], races: [] };
  for (const seed of seeds) {
    const race = await sim.create(newRaceSetup(field, trackId, laps, seed));
    const { carCount, stride, channels } = race.info;
    const channel = (name: string) => stride - channels.length + channels.indexOf(name);
    const frame = new Float32Array(carCount * stride);
    const cars = Array.from({ length: carCount }, () => ({ lap: 0, since: 0, pitLap: -9 }));
    const dry = new Set<number>();
    const crossings: { t: number; car: number; lap: number; row: OvalLap }[] = [];
    const result: OvalRace = { packs: {}, passes: {}, stops: {}, margin: 0, stopsPerCar: 0, dry: 0, finished: 0, contacts: 0 };
    const count = (list: Record<number, number>, lap: number) => (list[lap] = (list[lap] ?? 0) + 1);
    while (!race.finished) {
      const { events } = race.step([]);
      for (const { type, cars: who } of events) {
        const car = cars[who[0]!];
        if (type === 'overtake' && car) count(result.passes, car.lap);
        if (type === 'contact') result.contacts++;
        if (type !== 'pit-in' || !car) continue;
        count(result.stops, car.lap);
        result.stopsPerCar += 1 / carCount;
        car.pitLap = car.lap;
      }
      if (race.tick % 2) continue;
      race.writeFrame(frame);
      const t = race.tick / TICK_RATE;
      cars.forEach((car, i) => {
        const at = i * stride;
        const fuel = channels.includes('fuel') ? frame[at + channel('fuel')]! : -1;
        if (fuel === 0) dry.add(i);
        const lap = frame[at + F.lap]!;
        if (lap === car.lap) return;
        const row = { lap: car.lap, seconds: t - car.since, wear: frame[at + channel(WEAR_CHANNEL)]!, fuel, gap: Infinity, pits: car.lap - car.pitLap <= 1 };
        if (car.lap > 0) crossings.push({ t, car: i, lap: car.lap, row });
        Object.assign(car, { lap, since: t });
      });
    }
    // In the order they came past, whatever lap each was on: that is who was near whom.
    crossings.sort((a, b) => a.t - b.t);
    crossings.forEach((c, i) => (c.row.gap = c.t - (crossings[i - 1]?.t ?? -Infinity)));
    for (let lap = 1; lap <= laps; lap++) {
      let pack = 0;
      for (const { row } of crossings.filter((c) => c.lap === lap)) {
        pack = row.gap < PACK ? pack + 1 : 1;
        result.packs[lap] = Math.max(result.packs[lap] ?? 0, pack);
      }
    }
    const home = race.results().filter((r) => r.totalTime !== null);
    race.dispose();
    result.dry = dry.size;
    result.finished = (100 * home.length) / carCount;
    if (home.length > 1) result.margin = home[1]!.totalTime! - home[0]!.totalTime!;
    rows.laps.push(...crossings.map((c) => c.row));
    rows.races.push(result);
  }
  return rows;
}

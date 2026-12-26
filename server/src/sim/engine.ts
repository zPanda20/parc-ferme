/** Races on race-manager-3d-engine with Parc Fermé's own rules. The only file that talks to the engine's simulation. */
import {
  createRace,
  ENGINE_VERSION,
  initPhysics,
  raceResults,
  step,
  Track,
  writeFrame,
  type DriverDef,
  type Race,
  type RaceContext,
  type TrackLines,
} from 'race-manager-3d-engine';
import { rulesFor } from '../../../rules';
import { ratingsOf } from '../../../rules/openwheel/drivers';
import type { CarEntry } from '../../../rules/openwheel/carSetup';
import type { WeatherSetup } from '../../../rules/openwheel/weather';
import { CAR_TYPES, type CarType } from '../../../shared/carSetup';
import type { LiveRace, RaceSim, StepResult } from '../../../shared/liveRace';
import type { CarResult, RaceCommand, RaceEntry, RaceSetup, TimelineInfo } from '../../../shared/race';
import { trackDef } from '../../../shared/track';

const driverOf = (e: RaceEntry): DriverDef => ({
  id: e.driverId,
  team: e.teamId,
  name: e.name,
  code: e.code,
  number: e.number,
  ratings: ratingsOf(e.skills, e.traits),
});

const entryOf = (e: RaceEntry): CarEntry => ({ driver: driverOf(e), calls: e.strategy ?? null, car: { chassis: e.chassis, engine: e.engine } });

/** Every kind of car's rules, because any of them may have run a stored race. */
const RULES = CAR_TYPES.map((cars) => rulesFor(cars)).map(({ id, version }) => `${id}-${version}`).join('+');

class EngineRace implements LiveRace {
  readonly info: TimelineInfo;
  private readonly race: Race;

  constructor(context: RaceContext, { seed, laps, entries, weather = null }: RaceSetup) {
    const setup: WeatherSetup = { seed, laps, weatherPlan: weather, entries: entries.map(entryOf) };
    this.race = createRace(context, setup, { frames: 'latest' });
    this.info = this.race.info();
  }

  get tick(): number {
    return this.race.tick;
  }

  get finished(): boolean {
    return this.race.finished;
  }

  step(commands: readonly RaceCommand[]): StepResult {
    if (this.finished) throw new Error(`The race was over at tick ${this.tick}.`);
    const { events, rejected } = step(this.race, commands);
    return { events, rejected: rejected.map((r) => r.command as RaceCommand) };
  }

  writeFrame(out: Float32Array): void {
    writeFrame(this.race, out);
  }

  results(): CarResult[] {
    return raceResults(this.race);
  }

  firstReach(): number[] {
    const times = Array.from(this.race.timeline().firstReach, (t) => Math.round(t * 1000) / 1000);
    return times.slice(0, times.findLastIndex((t) => t >= 0) + 1);
  }

  dispose(): void {
    this.race.dispose();
  }
}

/** The simulation, wherever it runs: `linesFor` gets the racing lines of these cars on a track there. */
export function engineSim(linesFor: (track: Track, cars: CarType) => Promise<TrackLines>): RaceSim {
  /** Promises, so that two rooms asking for one track share the work. */
  const contexts = new Map<string, Promise<RaceContext>>();

  function contextFor(trackId: string, cars: CarType = 'open-wheel'): Promise<RaceContext> {
    const key = `${cars}/${trackId}`;
    let context = contexts.get(key);
    if (!context) {
      contexts.set(key, (context = makeContext(trackId, cars)));
      context.catch(() => contexts.delete(key));
    }
    return context;
  }

  /** What the engine's createRaceContext() gives, without holding up the server. */
  async function makeContext(trackId: string, cars: CarType): Promise<RaceContext> {
    const track = new Track(trackDef(trackId));
    return { track, rules: rulesFor(cars), ...(await linesFor(track, cars)), slower: new Map() };
  }

  return {
    id: `${RULES}/engine-${ENGINE_VERSION}`,
    async prepare(trackId, cars) {
      await contextFor(trackId, cars);
    },
    async create(setup) {
      const [context] = await Promise.all([contextFor(setup.trackId, setup.cars), initPhysics()]);
      return new EngineRace(context, setup);
    },
  };
}

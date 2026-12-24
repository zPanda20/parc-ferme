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
import { openWheel } from '../../../rules/openwheel';
import { ratingsOf } from '../../../rules/openwheel/drivers';
import type { CarEntry } from '../../../rules/openwheel/carSetup';
import type { WeatherSetup } from '../../../rules/openwheel/weather';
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

/** The simulation, wherever it runs: `linesFor` gets a track's racing lines there. */
export function engineSim(linesFor: (track: Track) => Promise<TrackLines>): RaceSim {
  /** Promises, so that two rooms asking for one track share the work. */
  const contexts = new Map<string, Promise<RaceContext>>();

  function contextFor(trackId: string): Promise<RaceContext> {
    let context = contexts.get(trackId);
    if (!context) {
      contexts.set(trackId, (context = makeContext(trackId)));
      context.catch(() => contexts.delete(trackId));
    }
    return context;
  }

  /** What the engine's createRaceContext() gives, without holding up the server. */
  async function makeContext(trackId: string): Promise<RaceContext> {
    const track = new Track(trackDef(trackId));
    return { track, rules: openWheel, ...(await linesFor(track)), slower: new Map() };
  }

  return {
    id: `${openWheel.id}-${openWheel.version}/engine-${ENGINE_VERSION}`,
    async prepare(trackId) {
      await contextFor(trackId);
    },
    async create(setup) {
      const [context] = await Promise.all([contextFor(setup.trackId), initPhysics()]);
      return new EngineRace(context, setup);
    },
  };
}

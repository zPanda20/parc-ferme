/** Races on race-manager-3d-engine with Parc Fermé's own rules. The only server file that talks to the engine's simulation. */
import {
  createRace,
  createRaceContext,
  ENGINE_VERSION,
  initPhysics,
  raceResults,
  step,
  Track,
  writeFrame,
  type DriverDef,
  type Race,
  type RaceContext,
} from 'race-manager-3d-engine';
import { openWheel } from '../../../rules/openwheel';
import type { LiveRace, RaceSim, StepResult } from '../../../shared/liveRace';
import type { CarResult, RaceCommand, RaceEntry, RaceSetup, TimelineInfo } from '../../../shared/race';
import { trackDef } from '../../../shared/track';

/** For the ratings the engine reads that our drivers don't have yet. */
const RATINGS = { racecraft: 75, aggression: 60, starts: 75 };

const contexts = new Map<string, RaceContext>();

function contextFor(trackId: string): RaceContext {
  let context = contexts.get(trackId);
  if (!context) contexts.set(trackId, (context = createRaceContext(new Track(trackDef(trackId)), openWheel)));
  return context;
}

const driverOf = (e: RaceEntry): DriverDef => ({
  id: e.driverId,
  team: e.teamId,
  name: e.name,
  code: e.code,
  number: e.number,
  ratings: { ...RATINGS, pace: e.pace, consistency: e.consistency },
});

class EngineRace implements LiveRace {
  readonly info: TimelineInfo;
  private readonly race: Race;

  constructor({ seed, trackId, laps, entries }: RaceSetup) {
    const setup = { seed, laps, entries: entries.map((e) => ({ driver: driverOf(e), calls: null })) };
    this.race = createRace(contextFor(trackId), setup, { frames: 'latest' });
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

export const engineSim: RaceSim = {
  id: `${openWheel.id}-${openWheel.version}/engine-${ENGINE_VERSION}`,
  async prepare(trackId) {
    await initPhysics();
    contextFor(trackId);
  },
  async create(setup) {
    await initPhysics();
    return new EngineRace(setup);
  },
};

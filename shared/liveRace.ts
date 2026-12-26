/**
 * The live simulation interface: what the server's race loop needs, whoever provides it.
 * race-manager-3d-engine implements it, in server/src/sim/engine.ts.
 */
import type { CarType } from './carSetup';
import type { CarResult, RaceCommand, RaceEvent, RaceSetup, TimelineInfo } from './race';

export interface StepResult {
  /** What happened in this tick. */
  events: RaceEvent[];
  /** Commands the rules turned down. They changed nothing. */
  rejected: RaceCommand[];
}

export interface LiveRace {
  /** What a viewer needs to know to read the frames. */
  readonly info: TimelineInfo;
  /** The last tick simulated. 0 before the first step. */
  readonly tick: number;
  /** Every car is home or out, and the last few seconds have run. */
  readonly finished: boolean;
  /**
   * Simulate one tick (1 / TICK_RATE seconds). Every command must be stamped `tick + 1`.
   * They are applied in array order, before the cars move.
   * Throws once the race has finished: it would not move on, and a caller waiting for a later tick
   * would wait forever.
   */
  step(commands: readonly RaceCommand[]): StepResult;
  /** Write the cars' current state: `info.carCount * info.stride` numbers. Up to date on even ticks. */
  writeFrame(out: Float32Array): void;
  /** The results as they stand, best first. */
  results(): CarResult[];
  /** When each mark along the race was first passed (see RacePast), for someone who joins late. */
  firstReach(): number[];
  /** Frees its memory. For a race that is dropped before its end. */
  dispose(): void;
}

export interface RaceSim {
  /** Name and version, stored with each race: a replay needs the same one. */
  readonly id: string;
  /**
   * Works out what races on this track with these cars share (racing lines). The first time on a computer it can
   * take minutes, but nothing else has to wait for it. `create` does it if nobody has.
   */
  prepare(trackId: string, cars?: CarType): Promise<void>;
  create(setup: RaceSetup): Promise<LiveRace>;
}

/**
 * The live simulation interface: what the server's race loop needs, whoever provides it.
 * The stub sim implements it now, race-manager-3d-engine from v0.1.0.
 */
import type { CarResult, RaceCommand, RaceEvent, RaceSetup } from './race';

export interface LiveRace {
  /** The last tick simulated. 0 before the first step. */
  readonly tick: number;
  /** Every car has finished. */
  readonly finished: boolean;
  /**
   * Simulate one tick (1 / TICK_RATE seconds). Every command must be stamped `tick + 1`.
   * They are applied in array order, before the cars move. Returns what happened in this tick.
   */
  step(commands: readonly RaceCommand[]): RaceEvent[];
  /** Write the cars' current state: `entries.length * FRAME_STRIDE` numbers. */
  writeFrame(out: Float32Array): void;
  /** Finishing order so far, winner first. */
  results(): CarResult[];
}

export interface RaceSim {
  /** Name and version, stored with each race: a replay needs the same one. */
  readonly id: string;
  /** Slow the first time for a track (racing lines), so sims keep what they worked out per track. */
  create(setup: RaceSetup): Promise<LiveRace>;
}

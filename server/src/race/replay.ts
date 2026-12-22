/** Runs a stored race again, exactly: the same sim, setup and commands. */
import { setImmediate as breather } from 'node:timers/promises';
import type { LiveRace, RaceSim } from '../../../shared/liveRace';
import type { RaceCommand, RaceEvent, RaceSetup } from '../../../shared/race';

/** Lets the server's live races go on in between: a long race takes seconds to run again. */
const TICKS_AT_ONCE = 100;

export interface RaceRecord {
  simId: string;
  setup: RaceSetup;
  /** In the order they were given. */
  commands: RaceCommand[];
  lastTick: number;
}

/**
 * `onTick` sees the race after every tick. Returns it as it ended: at `lastTick`, or sooner if it is
 * over by then, as it can be with other commands than it had.
 */
export async function replay(
  sim: RaceSim,
  record: RaceRecord,
  onTick?: (race: LiveRace, events: RaceEvent[]) => void,
): Promise<LiveRace> {
  if (sim.id !== record.simId) throw new Error(`This race ran on '${record.simId}', not '${sim.id}'.`);
  const race = await sim.create(record.setup);
  let next = 0;
  while (race.tick < record.lastTick && !race.finished) {
    if (race.tick % TICKS_AT_ONCE === 0) await breather();
    const from = next;
    while (record.commands[next]?.tick === race.tick + 1) next++;
    const { events } = race.step(record.commands.slice(from, next));
    onTick?.(race, events);
  }
  return race;
}

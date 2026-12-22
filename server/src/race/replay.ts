/** Runs a stored race again, exactly: the same sim, setup and commands. */
import type { LiveRace, RaceSim } from '../../../shared/liveRace';
import type { RaceCommand, RaceEvent, RaceSetup } from '../../../shared/race';

export interface RaceRecord {
  simId: string;
  setup: RaceSetup;
  /** In the order they were given. */
  commands: RaceCommand[];
  lastTick: number;
}

/** `onTick` sees the race after every tick. Returns it as it ended. */
export async function replay(
  sim: RaceSim,
  record: RaceRecord,
  onTick?: (race: LiveRace, events: RaceEvent[]) => void,
): Promise<LiveRace> {
  if (sim.id !== record.simId) throw new Error(`This race ran on '${record.simId}', not '${sim.id}'.`);
  const race = await sim.create(record.setup);
  let next = 0;
  while (race.tick < record.lastTick) {
    const from = next;
    while (record.commands[next]?.tick === race.tick + 1) next++;
    const { events } = race.step(record.commands.slice(from, next));
    onTick?.(race, events);
  }
  return race;
}

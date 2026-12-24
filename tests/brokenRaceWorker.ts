/** A race thread that goes wrong at tick 300: races of 2 laps get stuck for good, races of 3 laps throw. */
import { serveRace } from '../server/src/race/serveRace';
import { sim } from '../server/src/sim';

await serveRace({
  ...sim,
  async create(setup) {
    const race = await sim.create(setup);
    // One car alone is qualifying.
    if (setup.entries.length === 1) return race;
    const step = race.step.bind(race);
    race.step = (commands) => {
      if (race.tick === 300 && setup.laps === 2) for (;;);
      if (race.tick === 300 && setup.laps === 3) throw new Error('On purpose, by a test.');
      return step(commands);
    };
    return race;
  },
});

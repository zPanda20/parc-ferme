/** Works out the racing lines of every track, so that nobody has to wait for them in the lobby. */
import { sim } from '../server/src/sim';
import { CAR_TYPES } from '../shared/carSetup';
import { mayRace, TRACKS } from '../shared/track';

for (const { id, name } of TRACKS) {
  for (const cars of CAR_TYPES.filter((c) => mayRace(c, id))) {
    const start = performance.now();
    await sim.prepare(id, cars);
    console.log(`${name}, ${cars} cars: ${((performance.now() - start) / 1000).toFixed(1)} s`);
  }
}

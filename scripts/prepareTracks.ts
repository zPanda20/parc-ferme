/** Works out the racing lines of every track, so that nobody has to wait for them in the lobby. */
import { sim } from '../server/src/sim';
import { TRACKS } from '../shared/track';

for (const { id, name } of TRACKS) {
  const start = performance.now();
  await sim.prepare(id);
  console.log(`${name}: ${((performance.now() - start) / 1000).toFixed(1)} s`);
}

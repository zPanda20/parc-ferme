/** A race thread that runs every race on the test circuit, whose racing lines are quick to work out. */
import { serveRace } from '../server/src/race/serveRace';
import { sim } from '../server/src/sim';
import { DEFAULT_TRACK } from '../shared/track';

await serveRace({ ...sim, create: (setup) => sim.create({ ...setup, trackId: DEFAULT_TRACK }) });

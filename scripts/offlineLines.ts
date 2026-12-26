/**
 * Writes every track's racing lines to var/offline-lines/ for the offline game, because working
 * them out in the player's browser takes from seconds to minutes. `npm run build:pages` runs it.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Track } from 'race-manager-3d-engine';
import { linesFor } from '../server/src/sim/lines';
import { linesToJson, pack } from '../server/src/sim/packedLines';
import { CAR_TYPES } from '../shared/carSetup';
import { mayRace, TRACKS } from '../shared/track';

const folder = resolve(import.meta.dirname, '../var/offline-lines');
rmSync(folder, { recursive: true, force: true });
mkdirSync(folder, { recursive: true });
for (const def of TRACKS) {
  for (const cars of CAR_TYPES.filter((c) => mayRace(c, def.id)))
    writeFileSync(join(folder, `${def.id}.${cars}.json`), linesToJson(pack(await linesFor(new Track(def), cars))));
  console.log(`${def.name}: ready`);
}

/** Works out one track's racing lines, sends them to the server and ends. Started by lines.ts. */
import { buildLines, Track } from 'race-manager-3d-engine';
import { rulesFor } from '../../../rules';
import type { CarType } from '../../../shared/carSetup';
import { trackDef } from '../../../shared/track';
import { pack } from './packedLines';

const lines = buildLines(rulesFor(process.argv[3] as CarType), new Track(trackDef(process.argv[2]!)));
process.send!(pack(lines), () => process.disconnect());

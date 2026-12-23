/** Works out one track's racing lines, sends them to the server and ends. Started by lines.ts. */
import { buildLines, Track } from 'race-manager-3d-engine';
import { openWheel } from '../../../rules/openwheel';
import { trackDef } from '../../../shared/track';
import { pack } from './packedLines';

const lines = buildLines(openWheel, new Track(trackDef(process.argv[2]!)));
process.send!(pack(lines), () => process.disconnect());

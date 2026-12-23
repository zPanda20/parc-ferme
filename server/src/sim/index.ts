/** The simulation the server races with. Swap it here. */
import type { RaceSim } from '../../../shared/liveRace';
import { engineSim } from './engine';
import { linesFor } from './lines';

export const sim: RaceSim = engineSim(linesFor);

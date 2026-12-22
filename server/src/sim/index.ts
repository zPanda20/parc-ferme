/** The simulation the server races with. Swap it here. */
import type { RaceSim } from '../../../shared/liveRace';
import { engineSim } from './engine';

export const sim: RaceSim = engineSim;

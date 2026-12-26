/** The circuits with their real pit buildings: what trackside.ts and scenery.ts need to know of them. */
import type { Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import type * as THREE from 'three';
import type { Frame, Site, V3 } from './build';
import { BIG_STAND, ennaPits, ennaStand, PADDOCK as ENNA } from './ennaPits';
import { imolaPits, PADDOCK as IMOLA } from './imolaPits';

export interface OwnPits {
  build: (track: Track) => { group: THREE.Group; solids: Solid[] };
  paddock: {
    /** Where the buildings stand. */
    taken: { frame: Frame; long: number; deep: number }[];
    /** Down the middle of the paving, and how wide it is. */
    line: [x: number, z: number][];
    wide: number;
    trucks: { frame: Frame; long: number }[];
    tents: { frame: Frame; long: number }[];
  };
  /** A stand of its own, with people on it. */
  stand?: { frame: Frame; long: number; deep: number; build: (site: Site, people: V3[], rng: () => number) => void };
}

export const OWN_PITS: Record<string, OwnPits> = {
  imola: { build: imolaPits, paddock: IMOLA },
  'enna-pergusa': { build: ennaPits, paddock: ENNA, stand: { ...BIG_STAND, build: ennaStand } },
};

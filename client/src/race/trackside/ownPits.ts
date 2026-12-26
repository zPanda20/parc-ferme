/** Circuits with their real pit buildings instead of the garages of pitLane.ts, and what stands in their paddocks. */
import type { Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import type * as THREE from 'three';
import type { Frame } from './build';
import { dijonPits, DIJON } from './dijonPits';
import { imolaPits, PADDOCK } from './imolaPits';

type Point = [x: number, z: number];
type Row = { frame: Frame; long: number };

export interface OwnPits {
  /** Where the buildings stand. */
  taken: readonly (Row & { deep: number })[];
  /** Paved strips: the line down the middle, and how wide. */
  paved: readonly { line: Point[]; wide: number }[];
  trucks: readonly Row[];
  tents: readonly Row[];
  /** Rows of parked cars. */
  cars?: readonly Row[];
  /** Grass banks with rows of concrete steps to sit on, along the lowest step. They rise to the left of the line. */
  terraces?: readonly { line: Point[]; rows: number }[];
  /** Lines along which people stand on the grass. */
  crowds?: readonly Point[][];
  build(track: Track): { group: THREE.Group; solids: Solid[] };
}

const OWN_PITS: Record<string, OwnPits> = {
  imola: { ...PADDOCK, paved: [{ line: PADDOCK.line, wide: PADDOCK.wide }], build: imolaPits },
  dijon: { ...DIJON, build: dijonPits },
};

export const ownPitsOf = (id: string): OwnPits | undefined => OWN_PITS[id];

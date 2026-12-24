/** What differs between the two chassis: the wings, the sidepods, the floor and the bargeboards. */
import type { Chassis } from '../../../shared/carSetup';

export type Point = readonly [x: number, y: number];
/** A wing's cross-section and how far out it is. Angle in radians, tail up. */
export type Section = readonly [x: number, y: number, front: number, chord: number, thick: number, angle: number];

/** One plane of a wing: straight from the root to the tip on the left, and mirrored. */
export interface Plane {
  material: string;
  root: Section;
  tip: Section;
  /** Too small to see from far away. */
  nearOnly?: true;
}

/** One length of a sidepod: how far out it goes and how high its shoulder and top are. */
export interface Sidepod {
  z: number;
  rake: number;
  out: number;
  shoulder: number;
  top: number;
  inner: number;
  /** Take the paint from here on the template, as if the pod went this far out. Default: where it is. */
  paintOut?: number;
}

export interface Shape {
  /** The first plane is the main one, across the whole car. */
  frontWing: Plane[];
  /** Endplates are outlines seen from the side, as [z, y]. */
  frontEndplate: Point[];
  rearWingTop: Plane[];
  rearWingLow: Plane[];
  rearEndplate: Point[];
  /** Front first. */
  sidepod: Sidepod[];
  /** Half the floor's width under the sidepods. */
  floor: number;
  bargeboards: boolean;
}

/** A plane with the same section all the way across. */
const level = (material: string, from: number, tip: Section): Plane => ({ material, root: [from, tip[1], tip[2], tip[3], tip[4], tip[5]], tip });

export const SHAPES: Record<Chassis, Shape> = {
  /** High downforce: deep wings in several planes, tall endplates, bargeboards. */
  'high-downforce': {
    frontWing: [
      level('Paint2', 0, [0.94, 0.1, 2.6, 0.36, 0.035, 0.08]),
      // The flaps are deeper towards the endplates.
      { material: 'Paint', root: [0.17, 0.15, 2.28, 0.12, 0.018, 0.3], tip: [0.94, 0.15, 2.28, 0.22, 0.02, 0.42] },
      { material: 'Paint2', root: [0.3, 0.2, 2.17, 0.07, 0.014, 0.5], tip: [0.94, 0.245, 2.08, 0.11, 0.016, 0.75], nearOnly: true },
    ],
    frontEndplate: [[2.64, 0.06], [2.62, 0.17], [2.4, 0.27], [1.99, 0.35], [1.95, 0.32], [1.98, 0.06]],
    rearWingTop: [
      level('Paint2', 0, [0.5, 0.86, -1.88, 0.3, 0.04, 0.16]),
      level('Paint', 0, [0.5, 0.925, -2.14, 0.2, 0.025, 0.55]),
    ],
    rearWingLow: [
      level('Paint2', 0, [0.5, 0.5, -1.92, 0.26, 0.03, 0.25]),
      { ...level('Trim', 0, [0.5, 0.57, -2.14, 0.12, 0.02, 0.6]), nearOnly: true },
    ],
    rearEndplate: [[-1.82, 0.42], [-1.8, 0.93], [-1.88, 0.99], [-2.34, 1.05], [-2.36, 0.62], [-2.24, 0.4]],
    sidepod: [
      { z: 0.46, rake: 0.13, out: 0.7, shoulder: 0.45, top: 0.53, inner: 0.345 },
      { z: 0.05, rake: 0, out: 0.75, shoulder: 0.46, top: 0.55, inner: 0.3 },
      { z: -0.5, rake: 0, out: 0.74, shoulder: 0.4, top: 0.5, inner: 0.24 },
      { z: -0.95, rake: 0, out: 0.56, shoulder: 0.33, top: 0.42, inner: 0.16 },
      { z: -1.36, rake: 0, out: 0.3, shoulder: 0.26, top: 0.33, inner: 0.1 },
    ],
    floor: 0.77,
    bargeboards: true,
  },
  /**
   * Low downforce, as for Monza: thin wings, the rear one low, and narrow sidepods and floor.
   * The liveries were painted for the other car, so the top of the rear wing hides the plane
   * below it from above, the sidepods keep their height as far back as the names on them go, and `paintOut`
   * brings the names on top of the wider sidepods along.
   */
  'low-downforce': {
    frontWing: [
      level('Paint2', 0, [0.94, 0.1, 2.6, 0.23, 0.028, 0.04]),
      { material: 'Paint', root: [0.3, 0.12, 2.39, 0.05, 0.012, 0.12], tip: [0.94, 0.12, 2.39, 0.09, 0.014, 0.2] },
    ],
    frontEndplate: [[2.64, 0.06], [2.61, 0.14], [2.46, 0.19], [2.24, 0.2], [2.22, 0.06]],
    rearWingTop: [level('Paint2', 0, [0.5, 0.74, -1.97, 0.3, 0.028, 0.07])],
    rearWingLow: [level('Paint2', 0, [0.5, 0.5, -1.98, 0.18, 0.022, 0.12])],
    rearEndplate: [[-1.88, 0.44], [-1.88, 0.7], [-1.96, 0.77], [-2.34, 0.8], [-2.36, 0.56], [-2.26, 0.42]],
    sidepod: [
      { z: 0.46, rake: 0.13, out: 0.535, shoulder: 0.44, top: 0.51, inner: 0.345, paintOut: 0.69 },
      { z: -0.02, rake: 0, out: 0.56, shoulder: 0.45, top: 0.52, inner: 0.3, paintOut: 0.725 },
      { z: -0.64, rake: 0, out: 0.55, shoulder: 0.385, top: 0.47, inner: 0.21, paintOut: 0.715 },
      { z: -0.96, rake: 0, out: 0.36, shoulder: 0.29, top: 0.36, inner: 0.15, paintOut: 0.5 },
      { z: -1.3, rake: 0, out: 0.23, shoulder: 0.22, top: 0.28, inner: 0.1, paintOut: 0.32 },
    ],
    floor: 0.6,
    bargeboards: false,
  },
};

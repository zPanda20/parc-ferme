/**
 * What the engine's `loadCar()` needs to know about the two cars. Use it like this:
 *
 *   loadCar(url, { ...CARS['high-downforce'], layout: LAYOUT })   // LAYOUT from liveries/layout.ts
 *
 * and dress each car with `wearLivery()` from liveries/liveries.ts.
 *
 * Metres: +X the car's left, +Y up, +Z the front, origin on the ground under the middle of the car.
 */
import type { Chassis } from '../../shared/carSetup';

type Vec3 = [number, number, number];

/** Each has three files: this name, and with `-far` and `-parts` after it. */
export const MODEL_FILES: Record<Chassis, string> = { 'high-downforce': 'open-wheel', 'low-downforce': 'open-wheel-low' };

/** The size the livery template is laid out for. Changing it moves every livery already painted. */
export const LIVERY_BOX = { length: 5.2, width: 2, height: 1.1 };

/** Race numbers: on the nose and on the rear wing's endplates, whose middle is this high. */
const plates = (height: number, width: number) => [
  { name: 'nose', center: [0, 0.528, 1.135] as Vec3, normal: [0, 1, 0.144] as Vec3, up: [0, 0, -1] as Vec3, width: 0.27 },
  { name: 'left', center: [0.522, height, -2.22] as Vec3, normal: [1, 0, 0] as Vec3, up: [0, 1, 0] as Vec3, width },
  { name: 'right', center: [-0.522, height, -2.22] as Vec3, normal: [-1, 0, 0] as Vec3, up: [0, 1, 0] as Vec3, width },
];

const SHARED = {
  /** Material name to team colour. */
  livery: { Paint: 1, Paint2: 2 } as Record<string, 1 | 2>,
  lamps: { Taillight: { color: '#ff2a2a', strength: 1.5 } },
  /** Where engine smoke comes out. */
  engine: [0, 0.6, -1.7] as Vec3,
};

export const CARS = {
  'high-downforce': { ...SHARED, plates: plates(0.76, 0.4) },
  'low-downforce': { ...SHARED, plates: plates(0.61, 0.33) },
};

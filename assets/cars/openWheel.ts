/**
 * What the engine's `loadCar()` needs to know about open-wheel.glb. Use it like this:
 *
 *   loadCar(url, { ...OPEN_WHEEL, layout: liveryLayout(LIVERY_BOX) })
 *
 * Until a team has a painted livery, give its cars `setColours(colour1, colour2)` and no image:
 * the model then shows its own two-colour design.
 *
 * Metres: +X the car's left, +Y up, +Z the front, origin on the ground under the middle of the car.
 */
type Vec3 = [number, number, number];

/** The size the livery template is laid out for. Changing it moves every livery already painted. */
export const LIVERY_BOX = { length: 5.2, width: 2, height: 1.1 };

export const OPEN_WHEEL = {
  /** Material name to team colour. */
  livery: { Paint: 1, Paint2: 2 } as Record<string, 1 | 2>,
  /** Race numbers: on the nose and on the rear wing's endplates. */
  plates: [
    { name: 'nose', center: [0, 0.528, 1.135] as Vec3, normal: [0, 1, 0.144] as Vec3, up: [0, 0, -1] as Vec3, width: 0.27 },
    { name: 'left', center: [0.522, 0.76, -2.22] as Vec3, normal: [1, 0, 0] as Vec3, up: [0, 1, 0] as Vec3, width: 0.4 },
    { name: 'right', center: [-0.522, 0.76, -2.22] as Vec3, normal: [-1, 0, 0] as Vec3, up: [0, 1, 0] as Vec3, width: 0.4 },
  ],
  lamps: { Taillight: { color: '#ff2a2a', strength: 1.5 } },
  /** Where engine smoke comes out. */
  engine: [0, 0.6, -1.7] as Vec3,
};

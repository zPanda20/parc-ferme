/**
 * The coloured ring on the tyre walls, which says what tyres a car is on.
 *
 *   setTyres(car, 'soft');   // cheap to call every frame: it does nothing until the tyres change
 */
import type { RaceCar } from 'race-manager-3d-engine/render';
import * as THREE from 'three';

export const TYRE_COLOURS = {
  soft: '#e0252b',
  medium: '#e9c832',
  hard: '#f2f2ee',
  intermediate: '#2fb24c',
  wet: '#2f7de1',
} as const;
export type Compound = keyof typeof TYRE_COLOURS;

/** One material per compound, shared by every car. */
const paint = new Map<Compound, THREE.MeshStandardMaterial>();
const fitted = new WeakMap<RaceCar, Compound>();

export function setTyres(car: RaceCar, compound: Compound): void {
  if (fitted.get(car) === compound) return;
  fitted.set(car, compound);
  for (const wheel of Object.values(car.car.wheels)) {
    wheel.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material.name === 'TyreMark') o.material = ringPaint(compound, o.material);
    });
  }
}

function ringPaint(compound: Compound, original: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  let ring = paint.get(compound);
  if (!ring) {
    ring = original.clone(); // Keeps the name, so that it is found again at the next change.
    ring.color.set(TYRE_COLOURS[compound]);
    paint.set(compound, ring);
  }
  return ring;
}

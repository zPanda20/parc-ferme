import { readFileSync } from 'node:fs';
import { cloneCar, prepareCar, type RaceCar } from 'race-manager-3d-engine/render';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, test } from 'vitest';
import { CARS } from '../assets/cars/openWheel';
import { setTyres, TYRE_COLOURS } from '../assets/cars/tyres';

const file = readFileSync(new URL('../assets/cars/open-wheel.glb', import.meta.url));
const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(file).buffer, '');
const template = prepareCar(scene, CARS['high-downforce']);
/** As much of a RaceCar as this needs: the number plates only work in a browser. */
const newCar = () => ({ car: cloneCar(template, {}) }) as unknown as RaceCar;

function rings(car: RaceCar): string[] {
  const found: string[] = [];
  car.car.root.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material.name === 'TyreMark') found.push(`#${o.material.color.getHexString()}`);
  });
  return found;
}

test('all four tyres show the compound, and the other cars keep theirs', () => {
  const [one, other] = [newCar(), newCar()];
  expect(rings(one)).toEqual(Array(4).fill(TYRE_COLOURS.medium)); // As the model comes.
  for (const compound of ['soft', 'hard', 'intermediate', 'wet', 'medium'] as const) {
    setTyres(one, compound);
    expect(rings(one)).toEqual(Array(4).fill(TYRE_COLOURS[compound]));
    expect(rings(other)).toEqual(Array(4).fill(TYRE_COLOURS.medium));
  }
});

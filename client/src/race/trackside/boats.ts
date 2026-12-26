/** Boats at their moorings: three low-poly models, drawn many times over on the graphics card. The bow points to +z. */
import * as THREE from 'three';
import { FlatBuilder, hash2, type V3 } from './build';

const WHITE = '#f7f6f2';
const GLASS = '#26343f';
const TEAK = '#c19a6b';
const NAVY = '#24364f';
const RED = '#9a3b32';

/** A pointed hull of that length and width, its deck at `high` (m), rising to the bow. */
function hull(faces: FlatBuilder, long: number, wide: number, high: number, colour: string): void {
  // Along the boat: share of the length from the stern, width at the water and on deck, and height.
  const ribs = [
    [0, 0.8, 0.9, 1],
    [0.45, 0.86, 1, 1],
    [0.75, 0.55, 0.86, 1.12],
    [0.92, 0.16, 0.42, 1.28],
    [1, 0, 0.03, 1.36],
  ].map(([along, water, deck, up]) => {
    const z = (along! - 0.5) * long;
    const line = z - (along! > 0.9 ? long * 0.03 : 0);
    return { low: (side: number): V3 => [(side * water! * wide) / 2, -0.6, line], high: (side: number): V3 => [(side * deck! * wide) / 2, high * up!, z] };
  });
  ribs.slice(1).forEach((b, i) => {
    const a = ribs[i]!;
    for (const side of [-1, 1]) faces.quad(a.low(side), b.low(side), b.high(side), a.high(side), colour);
    faces.quad(a.high(-1), b.high(-1), b.high(1), a.high(1), TEAK);
  });
  const stern = ribs[0]!;
  faces.quad(stern.low(-1), stern.low(1), stern.high(1), stern.high(-1), colour);
}

/** A deckhouse with a band of dark glass, its front sloping back. */
function house(faces: FlatBuilder, from: number, to: number, wide: number, y: number, high: number, slope = high * 0.9): void {
  const w = wide / 2;
  const at = (side: number, share: number, front: boolean, out = 0): V3 => [
    side * (w * (1 - share * 0.08) + out),
    y + high * share,
    front ? to - slope * share + out : from - out,
  ];
  const band = (a: number, b: number, colour: string, out = 0) => {
    for (const side of [-1, 1]) faces.quad(at(side, a, false, out), at(side, a, true, out), at(side, b, true, out), at(side, b, false, out), colour);
    faces.quad(at(-1, a, true, out), at(1, a, true, out), at(1, b, true, out), at(-1, b, true, out), colour);
    faces.quad(at(-1, a, false, out), at(1, a, false, out), at(1, b, false, out), at(-1, b, false, out), colour);
  };
  band(0, 1, WHITE);
  band(0.35, 0.78, GLASS, 0.04);
  faces.quad(at(-1, 1, false), at(-1, 1, true), at(1, 1, true), at(1, 1, false), WHITE);
}

function superyacht(colour: string): THREE.BufferGeometry {
  const faces = new FlatBuilder();
  hull(faces, 46, 9.4, 3.6, colour);
  house(faces, -17, 12, 7.8, 3.6, 2.7);
  house(faces, -12, 8, 6.8, 6.3, 2.5);
  house(faces, -6, 4, 5.4, 8.8, 2.3);
  // The mast with its radar, and a pool on the afterdeck.
  faces.box([0, 11.1, -2], 0, [0.7, 3.4, 1], WHITE);
  faces.box([0, 12.6, -2], 0, [4, 0.3, 0.7], WHITE);
  faces.box([0, 3.6, -20], 0, [4, 0.25, 3], WHITE, '#3fb4d4');
  return faces.build();
}

function cruiser(): THREE.BufferGeometry {
  const faces = new FlatBuilder();
  hull(faces, 24, 6.2, 2.1, WHITE);
  house(faces, -7, 5, 4.9, 2.1, 2.1);
  house(faces, -5, 1.5, 3.9, 4.2, 1.2);
  faces.box([0, 5.4, -3.5], 0, [2.6, 0.25, 0.6], WHITE);
  return faces.build();
}

function sailing(): THREE.BufferGeometry {
  const faces = new FlatBuilder();
  hull(faces, 13, 4.2, 1.2, WHITE);
  house(faces, -2, 3, 2.2, 1.2, 0.7);
  faces.box([0, 1.2, 1.2], 0, [0.22, 16, 0.22], '#d9dcde');
  // The boom, with the sail furled on it.
  faces.box([0, 2.7, -1.6], 0, [0.4, 0.45, 5.4], '#2f5b8f');
  return faces.build();
}

/** @param places x, z, heading and kind of each: 0 a superyacht, 1 a motor cruiser, 2 a sailing boat. Those in a marina have a size too. */
export function boats(places: readonly number[][], sea: number): THREE.InstancedMesh[] {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide });
  const models: [THREE.BufferGeometry, (place: number[], i: number) => boolean][] = [
    [superyacht(WHITE), ([, , , kind], i) => kind === 0 && i % 4 !== 1],
    [superyacht(NAVY), ([, , , kind], i) => kind === 0 && i % 8 === 1],
    [superyacht(RED), ([, , , kind], i) => kind === 0 && i % 8 === 5],
    [cruiser(), ([, , , kind]) => kind === 1],
    [sailing(), ([, , , kind]) => kind === 2],
  ];
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  return models.map(([geometry, mine]) => {
    const own = places.filter(mine);
    const mesh = new THREE.InstancedMesh(geometry, material, own.length);
    own.forEach(([x, z, heading, , given], i) => {
      const size = given ?? 0.88 + hash2(Math.round(x!), Math.round(z!)) * 0.14;
      mesh.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, sea, z), turn.setFromAxisAngle(up, heading!), new THREE.Vector3(size, size, size)));
    });
    mesh.name = 'Boats';
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    return mesh;
  });
}

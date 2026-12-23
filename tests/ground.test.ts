import { roadLift, Track } from 'race-manager-3d-engine';
import type * as THREE from 'three';
import { expect, test } from 'vitest';
import { buildGround } from '../client/src/race/ground';
import { TRACKS } from '../shared/track';

const CELL = 24;

/** Gives the height of the mesh at a place, from the triangle there. */
function heights(mesh: THREE.Mesh) {
  const p = mesh.geometry.attributes.position!.array;
  const index = mesh.geometry.index!.array;
  const cells = new Map<string, number[]>();
  const cellOf = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  for (let t = 0; t < index.length; t += 3) {
    const [xs, zs] = [0, 2].map((axis) => [0, 1, 2].map((k) => p[index[t + k]! * 3 + axis]!)) as [number[], number[]];
    for (let x = Math.floor(Math.min(...xs) / CELL); x <= Math.max(...xs) / CELL; x++)
      for (let z = Math.floor(Math.min(...zs) / CELL); z <= Math.max(...zs) / CELL; z++) {
        const key = `${x},${z}`;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key)!.push(t);
      }
  }
  return (x: number, z: number) => {
    for (const t of cells.get(cellOf(x, z)) ?? []) {
      const [a, b, c] = [0, 1, 2].map((k) => index[t + k]! * 3) as [number, number, number];
      const [bx, bz, cx, cz] = [p[b]! - p[a]!, p[b + 2]! - p[a + 2]!, p[c]! - p[a]!, p[c + 2]! - p[a + 2]!];
      const area = bx * cz - cx * bz;
      const u = ((x - p[a]!) * cz - cx * (z - p[a + 2]!)) / area;
      const v = (bx * (z - p[a + 2]!) - (x - p[a]!) * bz) / area;
      if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001)
        return p[a + 1]! + u * (p[b + 1]! - p[a + 1]!) + v * (p[c + 1]! - p[a + 1]!);
    }
    throw new Error(`No ground at ${x}, ${z}.`);
  };
}

test.each(TRACKS.map((t) => [t.id, t] as const))('the ground stays under the roads at %s', (_, def) => {
  const track = new Track(def);
  const groundAt = heights(buildGround(track, ['#000', '#000', '#000', '#000']));
  let highest = -Infinity;
  for (const [id, path] of [...track.routes.map((id) => [id, track.paths[id]!] as const), ...Object.entries(track.otherRoads)]) {
    for (let s = 0; s < path.length; s += 3)
      for (const side of [-0.5, -0.25, 0, 0.25, 0.5]) {
        const [x, z] = path.pointAt(s, side * 2 * path.halfAt(s));
        highest = Math.max(highest, groundAt(x, z) - track.heightOn(id, s, x, z) - roadLift(id));
      }
  }
  expect(highest).toBeLessThan(0);
});

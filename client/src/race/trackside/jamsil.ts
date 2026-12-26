/**
 * What stands around Seoul's circuit besides plain blocks: the round arena, the swimming hall and the round gym of the
 * Jamsil sports complex, the Lotte World Tower on the horizon, and the Han with the Tancheon. Outlines are the map's.
 * The tower is 555 m high; the other heights and the roofs are by eye, after the drawing on Luke's circuit map.
 */
import * as THREE from 'three';
import { FlatBuilder, type V3 } from './build';
import type { Paints } from './city';
import { block, middleOf, ringOf, shrunk, turned, type HeightAt, type Ring } from './landmarks';

export type JamsilOutlines = Record<'arena' | 'pool' | 'gym', number[]>;

const pair = (a: string, b: string) => [new THREE.Color(a), new THREE.Color(b)] as const;
/** The ground: car parks and plazas, lawns under the trees, and sand. */
export const PLAZA = {
  plain: '#93998a',
  covers: [pair('#a3a29c', '#adaba4'), pair('#6f8a4a', '#7c9552'), pair('#cbb98f', '#c2ae84')],
};

/** White and pale apartment towers, and low brick houses with green and grey roofs. */
export const APARTMENTS: Paints = {
  walls: ['#d9cfc0', '#c9b8a4', '#bfa590', '#e2ddd2', '#b98f78', '#cfd2d0'],
  tall: ['#eceae4', '#e3e1db', '#dcd9d0', '#d3d8da', '#e8e0d2'],
  roofs: ['#bdbab2', '#aeb1b0', '#c8c4ba'],
  tiles: ['#8fa08c', '#a8a39b', '#9da3a6', '#b3a99c'],
  houses: 11,
  windows: [4.2, 1.7],
};

const WALL = '#dedad0';
const FRAME = '#f0eee8';
const GLASS = '#5d7482';
const ROOF = ['#9fb6c6', '#b1c4d1'] as const;
const WATER = ['#5b8fa3', '#588ca1', '#5e92a5'] as const;
/** Water lies this far above the ground (m), which is flat under it. */
const LIFT = 0.5;
/** Pieces of water are no longer than this (m), so that they follow the ground. */
const PIECE = 90;
const TOWER = { x: 2575, z: -38, high: 555 };

const levels = (ring: Ring, heightAt: HeightAt) => {
  const heights = ring.map(({ x, y }) => heightAt(x, y));
  return { low: Math.min(...heights) - 1, base: Math.max(...heights) };
};

/** A round hall: glass behind columns, a white rim, and a roof of wedges in two shades. */
function roundHall(faces: FlatBuilder, outline: Ring, heightAt: HeightAt, { wall, roof, wedges, ridge }: { wall: number; roof: readonly (readonly [share: number, up: number])[]; wedges: number; ridge: number }): void {
  const { x, y: z } = middleOf(outline);
  const { low, base } = levels(outline, heightAt);
  const r = Math.min(...outline.map((p) => Math.hypot(p.x - x, p.y - z)));
  const at = (k: number, far: number, y: number): V3 => {
    const a = (k / wedges) * Math.PI * 2;
    return [x + Math.cos(a) * far, base + y, z + Math.sin(a) * far];
  };
  turned(faces, x, z, low, [[r, 0], [r, base + 1.2 - low]], wedges, WALL);
  turned(faces, x, z, base, [[r * 0.93, 1], [r * 0.93, wall]], wedges, GLASS);
  turned(faces, x, z, base, [[r * 0.93, wall], [r, wall], [r, wall + 2.4]], wedges, FRAME);
  for (let k = 0; k < wedges; k++) {
    const pier = at(k + 0.5, r * 0.97, 0);
    if (k % 2 === 0) faces.box(pier, -((k + 0.5) / wedges) * Math.PI * 2, [r * 0.06, wall, 1], FRAME);
    roof.slice(1).forEach(([share, up], i) => {
      const [before, from] = roof[i]!;
      // The middle of each wedge stands up a little, so that the roof shows its folds.
      const folds = [[k, 0], [k + 0.5, ridge], [k + 1, 0]] as const;
      for (let j = 0; j < 2; j++) {
        const [[k0, up0], [k1, up1]] = [folds[j]!, folds[j + 1]!];
        faces.quad(at(k0, r * before, wall + 2.4 + from + up0 * before), at(k0, r * share, wall + 2.4 + up + up0 * share), at(k1, r * share, wall + 2.4 + up + up1 * share), at(k1, r * before, wall + 2.4 + from + up1 * before), ROOF[(k + j) % 2]!);
      }
    });
  }
}

/** The swimming hall: a long roof that steps up to a skylight. */
function swimmingHall(faces: FlatBuilder, outline: Ring, heightAt: HeightAt): void {
  const { low, base } = levels(outline, heightAt);
  // Without the stairs at both ends.
  const middle = middleOf(outline);
  const steps = [[0, 9], [0.12, 11.5], [0.26, 14], [0.42, 16.5], [0.58, 19]] as const;
  block(faces, outline, low, base + 5, WALL, '#c9c5ba');
  const hall = shrunk(outline, 0.08);
  block(faces, hall, base + 5, base + 8, GLASS, null);
  steps.forEach(([share, top], i) => {
    const ring = shrunk(hall, share);
    block(faces, ring, i ? steps[i - 1]![1] + base : base + 8, base + top, FRAME, ROOF[i % 2]!);
  });
  const far = outline.reduce((best, p) => (p.distanceTo(middle) > best.distanceTo(middle) ? p : best));
  const yaw = Math.atan2(far.x - middle.x, far.y - middle.y);
  faces.box([middle.x, base + 19, middle.y], yaw, [7, 2, 48], GLASS, '#4d6170');
}

/** The Lotte World Tower: slender and round-cornered, narrowing to a crown that is open at the seams. */
function tower(faces: FlatBuilder, heightAt: HeightAt): void {
  const { x, z, high } = TOWER;
  const y = heightAt(x, z);
  const profile: [r: number, h: number][] = [[37, -20], [36, 110], [33, 230], [28, 350], [21, 460], [13, high - 25]];
  turned(faces, x, z, y, profile, 12, '#c3d3dc');
  const top = profile.at(-1)!;
  turned(faces, x, z, y, [top, [0, top[1]]], 12, '#8fa3af');
  // The two halves of the crown lean together.
  for (const side of [-1, 1]) for (const across of [-5, 5]) faces.wall([x + side * 7, y + top[1] - 4, z + across], [x + side * 7, y + top[1] - 4, z + across * 0.2], 29, 4, '#dfe8ec');
  // The mall at its foot.
  faces.box([x + 30, y - 20, z + 120], 0.1, [190, 65, 130], '#c9ced0', '#b7bbb9');
}

/** Water as rings of x, z of each corner: the shore, then the islands. */
export function riversOf(rivers: readonly number[][][], heightAt: HeightAt): THREE.Mesh {
  const faces = new FlatBuilder();
  const at = (p: THREE.Vector2): V3 => [p.x, heightAt(p.x, p.y) + LIFT, p.y];
  let n = 0;
  const lay = (a: THREE.Vector2, b: THREE.Vector2, c: THREE.Vector2): void => {
    const sides = [a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)];
    const longest = sides.indexOf(Math.max(...sides));
    const middle = a.clone().add(b).add(c).divideScalar(3);
    // Far off, bigger pieces will do.
    if (sides[longest]! < Math.max(PIECE, middle.length() / 6)) return faces.tri(at(a), at(c), at(b), WATER[n++ % WATER.length]!);
    const [p, q, r] = longest === 0 ? [a, b, c] : longest === 1 ? [b, c, a] : [c, a, b];
    const half = p.clone().lerp(q, 0.5);
    lay(p, half, r);
    lay(half, q, r);
  };
  for (const [edge, ...islands] of rivers) {
    const [ring, holes] = [ringOf(edge!), islands.map(ringOf)];
    const all = [...ring, ...holes.flat()];
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(ring, holes)) lay(all[i!]!, all[j!]!, all[k!]!);
  }
  const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }));
  mesh.name = 'Water';
  mesh.receiveShadow = true;
  return mesh;
}

/** The halls and the tower. */
export function jamsil(outlines: JamsilOutlines, heightAt: HeightAt): THREE.Mesh {
  const faces = new FlatBuilder();
  roundHall(faces, ringOf(outlines.arena), heightAt, { wall: 15, roof: [[1, 0], [0.72, 5], [0.36, 8.5], [0.1, 9.5], [0, 9.5]], wedges: 32, ridge: 0.8 });
  roundHall(faces, ringOf(outlines.gym), heightAt, { wall: 12, roof: [[1, 0], [0.2, 6], [0, 6]], wedges: 28, ridge: 2 });
  swimmingHall(faces, ringOf(outlines.pool), heightAt);
  tower(faces, heightAt);
  const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, shadowSide: THREE.BackSide }));
  mesh.name = 'Landmarks';
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

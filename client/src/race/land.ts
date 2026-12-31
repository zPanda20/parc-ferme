/**
 * The real land around a circuit, for those that have a file in tracks/land/: hills, coast, quays and piers, made by
 * tracks/source/land.py. It takes the place of ground.ts there. Under the roads it follows the track, so what is
 * drawn there is what cars drive on. Over a tunnel there is a roof of its own, which can be seen through.
 */
import type { Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import bern from '../../../tracks/land/bern.json';
import lavaCoast from '../../../tracks/land/lava-coast.json';
import hongKong from '../../../tracks/land/hong-kong.json';
import monaco from '../../../tracks/land/monaco.json';
import { hash2 } from './trackside/build';

interface LandFile {
  /** The height of the sea, like all heights from the start line (m). Null where there is none. */
  sea: number | null;
  kinds: string[];
  /** x, height and z of each corner in turn, with the height above the road for those in `onRoad`. */
  corners: number[];
  onRoad: number[];
  /** For each kind, three corners per triangle. */
  land: number[][];
  roof: number[][];
  /** Where on the lap the tunnel starts and ends (m). Empty if there is no tunnel. */
  tunnel: number[];
  /** Colours of kinds that differ here from COLOURS. */
  colours?: Record<string, string>;
}

const FILES: Record<string, LandFile> = { bern, 'hong-kong': hongKong, monaco, 'lava-coast': lavaCoast };

const COLOURS: Record<string, string> = {
  town: '#bfb7a8',
  green: '#7c8c57',
  rock: '#aaa195',
  paving: '#b3aea3',
  sand: '#dccda0',
  wall: '#a59e90',
  wood: '#65764f',
  road: '#8b877e',
  water: '#5d9b94',
  // Lava Coast: old flows, rough clinker, the red cinders of a cone, ash, dry scrub, black sand, the harbour's concrete, and molten rock.
  lava: '#2c2927',
  clinker: '#3a3430',
  cinder: '#6b4333',
  ash: '#4f4a45',
  scrub: '#5e6440',
  blacksand: '#3c3b3f',
  quay: '#9a968c',
  glow: '#ff6a1a',
};
/** The ground stays this far under a road (m): what scenery.ts draws there comes on top. */
const UNDER_ROAD = 0.25;
/** Right beside a road (m), it is no higher than that road, or it would cut into it where another runs above. */
const BESIDE = 2;
/** Side of the squares that triangles are looked up in, and how far from the start line there are any (m). */
const SQUARE = 32;
const REACH = 1600;
/** The helicopter stays this high above the road (m). The engine keeps it 18 m above whatever ground it is given. */
export const OVER_TOWN = 44 - 18;
/** Closer to a road than this, a camera that follows a car goes by the height of the road, not of the wall beside it (m). */
const BY_THE_ROAD = 14;

export interface Land {
  /** Everything but the roof. */
  ground: THREE.Mesh;
  /** Over the tunnel, if there is one. */
  roof: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | null;
  /** The roof and whatever stands on it: from above, all of it has to let the cars show. */
  over: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[];
  sea: number | null;
  /** The lowest of it (m). */
  lowest: number;
  solids: Solid[];
  /** The ground for a camera that moves along with the cars. */
  floorAt: (x: number, z: number) => number;
  /** The same for the helicopter, about a car on a road at height `y`. Over a town it flies high, to look down between the houses. */
  floorUnderHelicopter: (x: number, z: number, y: number) => number;
  inTunnel: (x: number, z: number) => boolean;
}

/**
 * Null for a circuit without such a file. Otherwise `track` stands on this land from now on: beside the roads,
 * its heights are those of the land.
 */
export function buildLand(track: Track): Land | null {
  const file = FILES[track.def.id];
  if (!file) return null;
  const roadAt = track.heightAt.bind(track);
  const { main } = track.paths;

  const corners = Float32Array.from(file.corners);
  const roads: [x: number, z: number, half: number, y: number][] = [];
  for (const path of track.routes.map((id) => track.paths[id]!))
    for (let i = 0; i < path.count; i++) {
      const [x, z] = [path.xs[i]!, path.zs[i]!];
      roads.push([x, z, path.halves[i]!, roadAt(x, z)]);
    }
  for (const i of file.onRoad) {
    const [x, above, z] = corners.subarray(i * 3, i * 3 + 3) as unknown as [number, number, number];
    let y = roadAt(x, z);
    if (above === 0)
      for (const [rx, rz, half, ry] of roads) if (Math.hypot(rx - x, rz - z) < half + BESIDE) y = Math.min(y, ry);
    corners[i * 3 + 1] = y + (above || -UNDER_ROAD);
  }

  const ground = drawn(corners, file.land, file.kinds, file.colours);
  ground.name = 'Ground';
  ground.renderOrder = -1;
  const [from, to] = file.tunnel;
  const roof = from === undefined ? null : drawn(corners, file.roof, file.kinds, file.colours);
  if (roof) {
    roof.name = 'Roof';
    roof.castShadow = true;
  }

  let lowest = Infinity;
  for (let i = 1; i < corners.length; i += 3) lowest = Math.min(lowest, corners[i]!);
  const heightAt = lookup(corners, file, (x, z) => roadAt(x, z), file.sea ?? lowest);
  track.heightAt = heightAt;
  return {
    ground,
    roof,
    over: roof ? [roof] : [],
    sea: file.sea,
    lowest,
    solids: roof ? [{ positions: roof.geometry.attributes.position!.array, index: null }] : [],
    floorAt: (x, z) => (track.roadDistance(x, z) < BY_THE_ROAD ? roadAt(x, z) : heightAt(x, z)),
    floorUnderHelicopter: (x, z, y) => Math.max(heightAt(x, z), y + OVER_TOWN),
    inTunnel: (x, z) => {
      if (from === undefined) return false;
      const { s, dist } = main.project(x, z);
      return s > from && s < to! && dist < main.width;
    },
  };
}

/** Triangles with a colour each, a little different from their neighbours'. */
function drawn(corners: Float32Array, faces: number[][], kinds: string[], own: Record<string, string> = {}) {
  const count = faces.reduce((sum, face) => sum + face.length, 0);
  const [positions, colours] = [new Float32Array(count * 3), new Float32Array(count * 3)];
  const c = new THREE.Color();
  let at = 0;
  faces.forEach((face, kind) => {
    const colour = new THREE.Color(own[kinds[kind]!] ?? COLOURS[kinds[kind]!]);
    const varied = kinds[kind] === 'road' || kinds[kind] === 'wall' || kinds[kind] === 'water' ? 0.02 : 0.08;
    face.forEach((i, k) => {
      if (k % 3 === 0) c.copy(colour).multiplyScalar(1 + (hash2(i, face[k + 1]!) - 0.5) * varied);
      positions.set(corners.subarray(i * 3, i * 3 + 3), at);
      c.toArray(colours, at);
      at += 3;
    });
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

/** The height of the land at (x, z): the road's own where the land is cut out for it, `outside` where there is none. */
function lookup(corners: Float32Array, file: LandFile, roadAt: (x: number, z: number) => number, outside: number) {
  const side = Math.ceil((2 * REACH) / SQUARE);
  const squares: number[][] = [];
  const road = file.kinds.indexOf('road');
  const wall = file.kinds.indexOf('wall');
  const triangles: { a: number; b: number; c: number; road: boolean }[] = [];
  const squareOf = (v: number) => THREE.MathUtils.clamp(Math.floor((v + REACH) / SQUARE), 0, side - 1);
  file.land.forEach((face, kind) => {
    if (kind === wall) return;
    for (let k = 0; k < face.length; k += 3) {
      const [a, b, c] = [face[k]! * 3, face[k + 1]! * 3, face[k + 2]! * 3];
      const xs = [corners[a]!, corners[b]!, corners[c]!];
      const zs = [corners[a + 2]!, corners[b + 2]!, corners[c + 2]!];
      const n = triangles.push({ a, b, c, road: kind === road }) - 1;
      for (let j = squareOf(Math.min(...zs)); j <= squareOf(Math.max(...zs)); j++)
        for (let i = squareOf(Math.min(...xs)); i <= squareOf(Math.max(...xs)); i++) (squares[j * side + i] ??= []).push(n);
    }
  });
  return (x: number, z: number): number => {
    for (const n of squares[squareOf(z) * side + squareOf(x)] ?? []) {
      const { a, b, c, road } = triangles[n]!;
      const [bx, bz] = [corners[b]! - corners[a]!, corners[b + 2]! - corners[a + 2]!];
      const [cx, cz] = [corners[c]! - corners[a]!, corners[c + 2]! - corners[a + 2]!];
      const area = bx * cz - cx * bz;
      // A cliff over the sea: it has no width.
      if (Math.abs(area) < 1e-3) continue;
      const [px, pz] = [x - corners[a]!, z - corners[a + 2]!];
      const u = (px * cz - cx * pz) / area;
      const v = (bx * pz - px * bz) / area;
      if (u < 0 || v < 0 || u + v > 1) continue;
      if (road) return roadAt(x, z);
      const y = corners[a + 1]!;
      return y + u * (corners[b + 1]! - y) + v * (corners[c + 1]! - y);
    }
    return outside;
  };
}

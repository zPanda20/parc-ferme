/**
 * The town around Monaco, from tracks/town/ (made by tracks/source/town.py): plain blocks with painted-on windows, as in
 * city.ts, but on real hills. Its landmarks are built by hand in landmarks.ts, and the boats are three models, each
 * drawn many times over.
 */
import type { Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import monaco from '../../../../tracks/town/monaco.json';
import type { Land } from '../land';
import * as around from './around';
import { boats } from './boats';
import { FlatBuilder, hash2, type V3 } from './build';
import { drawBuildings, type Paints } from './city';
import { auditorium, casino, hotel, pool } from './landmarks';
import type { Palette } from './looks';
import type { Room } from './room';
import { drawTrees } from './trees';

export interface TownMap {
  /** Outlines, as x, z of each corner. */
  landmarks: Record<string, number[][]>;
  /** As in city.ts. */
  buildings: number[][];
  streets: number[][];
  trees: number[];
  palms: number[];
  /** x, z, heading and kind of each. */
  boats: number[][];
}

const TOWNS: Record<string, TownMap> = { monaco };

const RIVIERA: Paints = {
  walls: ['#f8efdf', '#f3e2c8', '#faf5ea', '#f0d8bd', '#f6e8cb', '#eceee9', '#f1dccd'],
  roofs: ['#c9c0b1', '#bfb7a9', '#d3cabb'],
  tiles: ['#b9785a', '#c08a68', '#a96b50'],
  houses: 13,
};
const ASPHALT = '#7f7e7d';
/** Streets lie this far above the land (m), which bends under them. */
const STREET = 0.35;

export interface Town {
  meshes: THREE.Object3D[];
  /** What cameras can't see through. */
  solids: Solid[];
  /** What stands over the tunnel. It has to be seen through along with the roof of the tunnel. */
  over: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[];
}

export function buildTown(track: Track, land: Land, room: Room, palette: Palette): Town | null {
  const map = TOWNS[track.def.id];
  if (!map) return null;
  const heightAt = (x: number, z: number) => track.heightAt(x, z);
  const buildings = drawBuildings(map, heightAt, RIVIERA);

  const small = new FlatBuilder();
  for (let i = 0; i < map.palms.length; i += 2) {
    const [x, z] = [map.palms[i]!, map.palms[i + 1]!];
    if (room.free(x, z, 1.5)) around.palm(small, heightAt, x, z, i);
  }
  pool(small, heightAt);
  casino(small, map.landmarks, heightAt);
  const details = plain(small);

  const seafront = new FlatBuilder();
  hotel(seafront, map.landmarks.hotel![0]!, heightAt, land.sea);
  auditorium(seafront, map.landmarks.auditorium![0]!, heightAt, land.sea);
  const over = plain(seafront);

  const parks = [];
  for (let i = 0; i < map.trees.length; i += 2) {
    const [x, z] = [map.trees[i]!, map.trees[i + 1]!];
    if (room.free(x, z, 3)) parks.push({ x, z, size: 0.7 + hash2(i, 3) * 0.5, round: hash2(i, 4) < 0.7 });
  }
  const trees = drawTrees({ heightAt }, parks, palette);
  return {
    meshes: [...buildings, details, over, ...trees, drawStreets(map, room, heightAt), ...boats(map.boats, land.sea)],
    solids: [...buildings, details, over, ...trees].map(({ geometry }) => ({ positions: geometry.attributes.position!.array, index: null })),
    over: [over],
  };
}

function plain(faces: FlatBuilder) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(faces.build(), material);
  mesh.name = 'City';
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function drawStreets(map: TownMap, room: Room, heightAt: (x: number, z: number) => number): THREE.Mesh {
  const faces = new FlatBuilder();
  const STEP = 7;
  for (const [width, ...line] of map.streets) {
    const points = Array.from({ length: line.length / 2 }, (_, i) => new THREE.Vector2(line[2 * i], line[2 * i + 1]));
    let last: [V3, V3] | null = null;
    points.forEach((p, i) => {
      const next = points[i + 1];
      const way = (next ?? p).clone().sub(points[i - 1] ?? p).normalize();
      const steps = next ? Math.ceil(p.distanceTo(next) / STEP) : 1;
      for (let k = 0; k < steps; k++) {
        const at = next ? p.clone().lerp(next, k / steps) : p;
        const here = k === 0 ? way : next!.clone().sub(p).normalize();
        const side = (d: number): V3 => {
          const [x, z] = [at.x - here.y * d, at.y + here.x * d];
          return [x, heightAt(x, z) + STREET, z];
        };
        const now: [V3, V3] | null = room.free(at.x, at.y, width! / 2 + 1) ? [side(-width! / 2), side(width! / 2)] : null;
        // Not over the edge of a cliff.
        if (last && now && Math.abs(last[0][1] - now[0][1]) < STEP / 2 && Math.abs(now[0][1] - now[1][1]) < width! / 3)
          faces.quad(last[0], last[1], now[1], now[0], ASPHALT);
        last = now;
      }
    });
  }
  const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }));
  mesh.name = 'Streets';
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * The towns around Monaco and Bern, from tracks/town/ (made by tracks/source/town.py): plain blocks with painted-on
 * windows, as in city.ts, but on real hills. Their landmarks are built by hand in landmarks.ts and bern.ts, and the
 * boats are three models, each drawn many times over.
 */
import type { Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import bernMap from '../../../../tracks/town/bern.json';
import hongKongMap from '../../../../tracks/town/hong-kong.json';
import monaco from '../../../../tracks/town/monaco.json';
import type { Land } from '../land';
import * as around from './around';
import { bern, gardens, type Bridge } from './bern';
import { boats } from './boats';
import { FlatBuilder, hash2, type V3 } from './build';
import { besideAny, drawBuildings, type Paints, type Roof } from './city';
import { hongKong } from './hongKong';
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
  /** Only in Bern, for each building in turn: 1 for one of the terraces of the old town, and its roof. */
  terraces?: number[];
  roofs?: Roof[];
  bridges?: Bridge[];
}

const TOWNS: Record<string, TownMap> = { bern: bernMap as unknown as TownMap, 'hong-kong': hongKongMap as unknown as TownMap, monaco };

const RIVIERA: Paints = {
  walls: ['#f8efdf', '#f3e2c8', '#faf5ea', '#f0d8bd', '#f6e8cb', '#eceee9', '#f1dccd'],
  roofs: ['#c9c0b1', '#bfb7a9', '#d3cabb'],
  tiles: ['#b9785a', '#c08a68', '#a96b50'],
  houses: 13,
};
/** Bern's old town is all of one grey-green sandstone, under brown tiles. */
const SANDSTONE: Paints = {
  walls: ['#d3cbb1', '#dad1b6', '#c9c4ab', '#d8cba8', '#c4c0a6'],
  roofs: ['#a29d90', '#969286'],
  tiles: ['#8c6756', '#96705d', '#815e4f', '#7c6256'],
  houses: 99,
  shops: ['#b5ae96', '#aaa48d'],
  windows: [2.7, 1.5],
};
/** And around it stand villas in gardens. */
const VILLAS: Paints = {
  walls: ['#efe9da', '#e6decb', '#dcd6c6', '#ebdcbb', '#d5d9d0', '#e9d2bd'],
  roofs: ['#b3aea2', '#a7a296'],
  tiles: ['#9b6e5a', '#8b6353', '#77665f', '#a87c67', '#6e6c6a'],
  houses: 99,
  shops: ['#cfc8b8', '#c2bcab'],
  windows: [3.4, 2],
};
/** Hong Kong's towers of glass and pale tiles. */
const TOWERS: Paints = {
  walls: ['#c5ced2', '#a9b9c3', '#d9d5cb', '#cdd5d8', '#9db0bb', '#e1ddd1', '#b8c4c7', '#d6c9ba', '#8fa6b3'],
  roofs: ['#aeb1ae', '#9ea3a2', '#bcbbb4'],
  tiles: ['#a7aaa6', '#b7b5ad'],
  houses: 0,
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
  /** Is there a building within `margin` metres? Only where stands go up between the houses. */
  closed?: (x: number, z: number, margin: number) => boolean;
  /** Its trees, where there is still room for them. */
  plant?: (room: Room) => { meshes: THREE.Mesh[]; solids: Solid[] };
}

export function buildTown(track: Track, land: Land, room: Room, palette: Palette): Town | null {
  const map = TOWNS[track.def.id];
  if (!map) return null;
  const heightAt = (x: number, z: number) => track.heightAt(x, z);
  if (map.bridges) return onTheAare(map, map.bridges, heightAt, room, palette);
  const sea = land.sea!;
  if (track.def.id === 'hong-kong') return onVictoriaHarbour(map, sea, heightAt, room, palette);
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
  hotel(seafront, map.landmarks.hotel![0]!, heightAt, sea);
  auditorium(seafront, map.landmarks.auditorium![0]!, heightAt, sea);
  const over = plain(seafront);

  const trees = plant(map, heightAt, room, palette, 0.7);
  return {
    meshes: [...buildings, details, over, ...trees, drawStreets(map, room, heightAt), ...boats(map.boats, sea)],
    solids: [...buildings, details, over, ...trees].map(solidOf),
    over: [over],
  };
}

const solidOf = ({ geometry }: THREE.Mesh): Solid => ({ positions: geometry.attributes.position!.array, index: null });

/** Bern: terraces in the bend of the river, villas on the hills around it, and the landmarks of bern.ts. */
function onTheAare(map: TownMap, bridges: Bridge[], heightAt: (x: number, z: number) => number, room: Room, palette: Palette): Town {
  const [terraces, roofs] = [map.terraces!, map.roofs!];
  const quarter = (which: number, paints: Paints) => {
    const mine = <T>(all: readonly T[]) => all.filter((_, i) => terraces[i] === which);
    return drawBuildings({ buildings: mine(map.buildings) }, heightAt, paints, mine(roofs));
  };
  const buildings = [...quarter(1, SANDSTONE), ...quarter(0, VILLAS)];
  const details = new FlatBuilder();
  bern(details, map.landmarks, bridges, heightAt);
  const landmarks = plain(details);
  return {
    meshes: [...buildings, landmarks, drawStreets(map, room, heightAt)],
    solids: [...buildings, landmarks].map(solidOf),
    over: [],
    closed: besideAny([...map.buildings.map((b) => b.slice(3)), ...gardens()]),
    plant: (left) => {
      const trees = plant(map, heightAt, left, palette, 0.93);
      return { meshes: trees, solids: trees.map(solidOf) };
    },
  };
}

/** Hong Kong: towers between the harbour and the hills, and those of Kowloon across the water. */
function onVictoriaHarbour(map: TownMap, sea: number, heightAt: (x: number, z: number) => number, room: Room, palette: Palette): Town {
  const buildings = drawBuildings(map, heightAt, TOWERS);
  const landmarks = hongKong(map.landmarks, heightAt, sea);
  return {
    meshes: [...buildings, ...landmarks, drawStreets(map, room, heightAt)],
    solids: [...buildings, ...landmarks].map(solidOf),
    over: [],
    closed: besideAny([...map.buildings.map((b) => b.slice(3)), ...Object.values(map.landmarks).flat()]),
    plant: (left) => {
      const trees = plant(map, heightAt, left, palette, 1);
      return { meshes: trees, solids: trees.map(solidOf) };
    },
  };
}

function plant(map: TownMap, heightAt: (x: number, z: number) => number, room: Room, palette: Palette, round: number): THREE.Mesh[] {
  const parks = [];
  for (let i = 0; i < map.trees.length; i += 2) {
    const [x, z] = [map.trees[i]!, map.trees[i + 1]!];
    if (room.free(x, z, 3)) parks.push({ x, z, size: 0.7 + hash2(i, 3) * 0.5, round: hash2(i, 4) < round });
  }
  return drawTrees({ heightAt }, parks, palette);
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

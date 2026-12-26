/**
 * What makes the town around the circuit Marrakesh: hotels like kasbahs with their pools, and the long earthen wall
 * around the gardens of the Agdal. Outlines are the map's; heights, towers and windows are by eye. The colours and the
 * battlements are those of the hotels in photos of the town, where every house has to be the colour of its earth.
 */
import * as THREE from 'three';
import { FlatBuilder, hash2, type V3 } from './build';
import type { Paints } from './city';
import { block, middleOf, ringOf, type HeightAt, type Ring } from './landmarks';

export interface Oasis {
  /** Height, then x, z of each corner. */
  forts: number[][];
  pools: number[][];
  rampart: number[][];
}

const pair = (a: string, b: string) => [new THREE.Color(a), new THREE.Color(b)] as const;
/** The ground: bare earth, watered lawns, and the floor of the groves. */
export const EARTH = {
  plain: '#b08463',
  covers: [pair('#a97a58', '#ba8d6b'), pair('#6f8a48', '#7f9553'), pair('#9a8557', '#a98f62')],
};

export const TERRACOTTA: Paints = {
  walls: ['#c98d68', '#bd7f5c', '#d09a76', '#c4835f', '#b87656', '#d4a582'],
  roofs: ['#c7a384', '#b8937a', '#cdb096'],
  tiles: ['#c7a384', '#bf9477', '#d0b295'],
  houses: 9,
  shops: ['#c08a68', '#b67d5c'],
  windows: [3.6, 2.2],
};

const WALLS = ['#c88a64', '#c17f5b', '#cf946e'];
const FLOOR = '#c9a588';
const DARK = '#4a332a';
const GREEN = '#3f7f6b';
const RAMPART = ['#c08a66', '#b98260', '#c5916d'];
const WATER = '#35b3d6';
const STONE = '#e6d8c6';
/** From one merlon to the next, and how long and high each is (m). */
const MERLON = { every: 2.6, long: 1.3, high: 0.9, thick: 0.4 };
/** The wall of the Agdal, and its towers (m). */
const AGDAL = { high: 6, thick: 1.4, every: 42, tower: 4.6, over: 2 };
const STOREY = 3.2;

/** Battlements along an edge whose ends have heights of their own. */
function merlons(faces: FlatBuilder, [ax, ay, az]: V3, [bx, by, bz]: V3, colour: string, { every, long, high, thick } = MERLON): void {
  const l = Math.hypot(bx - ax, bz - az);
  const count = Math.floor(l / every);
  const yaw = Math.atan2(bx - ax, bz - az);
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    faces.box([ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t], yaw, [thick, high, long], colour);
  }
}

/** A square tower with battlements, or with a low roof of green tiles. */
function tower(faces: FlatBuilder, [x, y, z]: V3, yaw: number, wide: number, high: number, colour: string, tiled: boolean): void {
  faces.box([x, y, z], yaw, [wide, high, wide], colour, FLOOR);
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const corner = (k: number, r: number, up: number): V3 => {
    const [u, v] = [[-r, -r], [r, -r], [r, r], [-r, r]][k % 4] as [number, number];
    return [x + u * c + v * s, y + high + up, z - u * s + v * c];
  };
  for (let k = 0; k < 4; k++) {
    if (tiled) faces.tri(corner(k + 1, wide * 0.6, 0), corner(k, wide * 0.6, 0), [x, y + high + wide * 0.4, z], GREEN);
    else merlons(faces, corner(k, wide / 2 - 0.2, 0), corner(k + 1, wide / 2 - 0.2, 0), colour);
  }
}

function fort(faces: FlatBuilder, [high, ...flat]: readonly number[], heightAt: HeightAt, n: number): void {
  const ring = ringOf(flat);
  const grounds = ring.map(({ x, y }) => heightAt(x, y));
  const base = Math.max(...grounds);
  const roof = base + high!;
  const colour = WALLS[n % WALLS.length]!;
  block(faces, ring, Math.min(...grounds) - 0.5, roof, colour, FLOOR);
  let since = Infinity;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]!;
    const l = p.distanceTo(q);
    const yaw = Math.atan2(q.x - p.x, q.y - p.y);
    merlons(faces, [p.x, roof, p.y], [q.x, roof, q.y], colour);
    // Tall narrow windows on every floor, on the outside of the wall.
    const bays = Math.floor(l / 4.4);
    const [wx, wz] = [(q.x - p.x) / (l || 1), (q.y - p.y) / (l || 1)];
    const pane = (u: number, y: number): V3 => [p.x + wx * u + wz * 0.06, y, p.y + wz * u - wx * 0.06];
    for (let k = 0; k < bays; k++)
      for (let floor = 0; (floor + 1) * STOREY < high!; floor++) {
        const [u, y] = [((k + 0.5) / bays) * l, base + 0.9 + floor * STOREY];
        faces.quad(pane(u - 0.55, y), pane(u + 0.55, y), pane(u + 0.55, y + 1.7), pane(u - 0.55, y + 1.7), DARK);
      }
    // Towers at corners, well apart.
    const before = ring[(i + ring.length - 1) % ring.length]!;
    const turn = (p.x - before.x) * (q.y - p.y) - (p.y - before.y) * (q.x - p.x);
    since += p.distanceTo(before);
    if (since > 48 && Math.abs(turn) > 0.6 * l * p.distanceTo(before) && l > 6) {
      since = 0;
      tower(faces, [p.x, heightAt(p.x, p.y) - 0.5, p.y], yaw, 5.4, roof - heightAt(p.x, p.y) + 3.4, colour, hash2(i, n) > 0.5);
    }
  });
}

/** Earth rammed between planks, on the slope of the land. */
function rampart(faces: FlatBuilder, line: Ring, heightAt: HeightAt): void {
  let from = AGDAL.every / 2;
  line.slice(1).forEach((q, i) => {
    const p = line[i]!;
    const l = p.distanceTo(q);
    const yaw = Math.atan2(q.x - p.x, q.y - p.y);
    const at = (u: number): V3 => {
      const [x, z] = [p.x + ((q.x - p.x) * u) / l, p.y + ((q.y - p.y) * u) / l];
      return [x, heightAt(x, z), z];
    };
    const pieces = Math.ceil(l / 14);
    for (let k = 0; k < pieces; k++) {
      const [a, b] = [at((k * l) / pieces), at(((k + 1) * l) / pieces)];
      const down = ([x, y, z]: V3): V3 => [x, y - 0.6, z];
      const up = ([x, y, z]: V3): V3 => [x, y + AGDAL.high, z];
      const colour = RAMPART[Math.floor(hash2(k, i) * RAMPART.length)]!;
      faces.wall(down(a), down(b), AGDAL.high + 0.6, AGDAL.thick, colour);
      merlons(faces, up(a), up(b), colour, { every: 3.5, long: 1.6, high: 0.8, thick: 0.7 });
    }
    for (; from < l; from += AGDAL.every) {
      const [x, y, z] = at(from);
      tower(faces, [x, y - 0.6, z], yaw, AGDAL.tower, AGDAL.high + AGDAL.over + 0.6, RAMPART[1]!, false);
    }
    from -= l;
  });
}

/** Hotels and the wall in one mesh, and the pools in another. */
export function marrakesh({ forts, pools, rampart: walls }: Oasis, heightAt: HeightAt): [solid: THREE.Mesh, water: THREE.Mesh] {
  const faces = new FlatBuilder();
  forts.forEach((f, n) => fort(faces, f, heightAt, n));
  for (const line of walls) rampart(faces, ringOf(line), heightAt);

  const water = new FlatBuilder();
  for (const flat of pools) {
    const ring = ringOf(flat);
    const middle = middleOf(ring);
    const y = Math.max(...ring.map((p) => heightAt(p.x, p.y))) + 0.25;
    const deck = ring.map((p) => p.clone().add(p.clone().sub(middle).setLength(2.2)));
    block(water, deck, y - 1.5, y, STONE, STONE);
    block(water, ring, y, y + 0.06, WATER, WATER);
  }
  const solid = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, shadowSide: THREE.BackSide }));
  solid.name = 'Landmarks';
  solid.castShadow = solid.receiveShadow = true;
  const blue = new THREE.Mesh(water.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, side: THREE.DoubleSide }));
  blue.name = 'Pools';
  return [solid, blue];
}

/**
 * A public road that crosses over the lap on a bridge, as Via Cristoforo Colombo does in Rome: a wide deck on two
 * abutments and rows of columns, with the road running onto it over banks of grass. Nothing races on it.
 */
import { barriersOf, type Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import { runoff } from '../../../../rules/openwheel/runoff';
import { FlatBuilder, type V3 } from './build';
import type { Room } from './room';

export interface OverpassPlan {
  /** Where the middle of the bridge is over the lap, and which way the road on it runs. */
  middle: [x: number, z: number];
  way: [x: number, z: number];
  /** Metres along the road from the middle: both ends of the bridge, and where the road is back on the ground. */
  bridge: [from: number, to: number];
  road: [from: number, to: number];
  /** Metres across, and from the lap up to the road on the bridge. */
  wide: number;
  high: number;
}

/** From the region's map: the bridge is 60 by 47 m, its road 27.9 m above the sea and the lap under it 16.9 m. */
export const ROME_OVERPASS: OverpassPlan = {
  middle: [51.75, -542.5],
  way: [0.3749, -0.927],
  bridge: [-30, 30],
  road: [-130, 85],
  wide: 47,
  high: 11,
};

const PLANS: Record<string, OverpassPlan> = { rome: ROME_OVERPASS };

const SLAB = 1.3;
const PARAPET = { high: 1, thick: 0.35 };
/** The rows of columns stand this far behind the barriers of the lap, and this far apart (m). */
const COLUMNS = { behind: 3.5, apart: 7.5, thick: 1.1 };
/** Walls and columns go this far into the ground (m). */
const FOOTING = 1.5;
/** Metres the banks rise per metre. */
const STEEP = 0.6;
/** The road lies at least this far above the ground (m), or the ground would show through. */
const CLEAR = 0.25;
const STEP = 5;

const CONCRETE = '#c3bfb4';
const JOINT = '#b8b4a9';
const SHADE = '#918e86';
const ASPHALT = ['#5c5f63', '#595c60'];
const LINE = '#dcdcd6';

/** What hides the cars from above: broadcast.ts lets them show through it. */
export interface Roof {
  over: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[];
  covers(x: number, z: number): boolean;
  /** For a building: is this place inside it? No rain falls there, and a camera in it doesn't look through the roof. */
  indoors?(x: number, y: number, z: number): boolean;
}

export interface Overpass extends Roof {
  /** Banks, abutments and columns. */
  meshes: THREE.Mesh[];
  solids: Solid[];
}

export const overpassPlan = (track: Track): OverpassPlan | null => PLANS[track.def.id] ?? null;

/** @param grass the colour of the banks */
export function buildOverpass(track: Track, room: Room, grass: THREE.ColorRepresentation): Overpass | null {
  const plan = overpassPlan(track);
  if (!plan) return null;
  const { middle, way, bridge, road, wide, high } = plan;
  const { main } = track.paths;
  const half = wide / 2;
  /** `u` metres along the road, `v` metres right of its middle. */
  const place = (u: number, v: number): [x: number, z: number] => [middle[0] + u * way[0] - v * way[1], middle[1] + u * way[1] + v * way[0]];
  const ground = (u: number, v: number) => track.heightAt(...place(u, v));
  const at = (u: number, v: number, y: number): V3 => {
    const [x, z] = place(u, v);
    return [x, y, z];
  };

  const top = track.heightAt(...middle) + high;
  const highest = (u: number) => Math.max(...[-1, -0.5, 0, 0.5, 1].map((share) => ground(u, share * half))) + CLEAR;
  /** Height of the road: level on the bridge, then evenly down, or up, to the ground at each end. */
  const surface = (u: number) => {
    const end = u < bridge[0] ? 0 : u > bridge[1] ? 1 : null;
    if (end === null) return top;
    const share = (u - bridge[end]) / (road[end]! - bridge[end]!);
    return Math.max(highest(u), top + (highest(road[end]!) - top) * share);
  };

  const deck = new FlatBuilder();
  const base = new FlatBuilder();

  /** Asphalt with lines on it, from `u0` to `u1`. */
  const paved = (faces: FlatBuilder, u0: number, u1: number, i: number) => {
    const [y0, y1] = [surface(u0), surface(u1)];
    faces.quad(at(u0, -half, y0), at(u0, half, y0), at(u1, half, y1), at(u1, -half, y1), ASPHALT[i % 2]!);
    for (const v of [-half + 1.2, -half / 2, 0, half / 2, half - 1.2]) {
      // Solid at the sides and in the middle, broken between the lanes.
      if (Math.abs(v) === half / 2 && i % 2) continue;
      faces.quad(at(u0, v - 0.1, y0 + 0.04), at(u0, v + 0.1, y0 + 0.04), at(u1, v + 0.1, y1 + 0.04), at(u1, v - 0.1, y1 + 0.04), LINE);
    }
  };
  const pieces = (from: number, to: number, draw: (u0: number, u1: number, i: number) => void) => {
    const count = Math.max(1, Math.round((to - from) / STEP));
    for (let i = 0; i < count; i++) draw(from + ((to - from) * i) / count, from + ((to - from) * (i + 1)) / count, i);
  };

  pieces(bridge[0], bridge[1], (u0, u1, i) => {
    paved(deck, u0, u1, i);
    const below = top - SLAB;
    deck.quad(at(u0, half, below), at(u0, -half, below), at(u1, -half, below), at(u1, half, below), SHADE);
    for (const side of [-1, 1]) {
      const [inner, outer] = [side * half, side * (half + PARAPET.thick)];
      deck.wall(at(u0, (inner + outer) / 2, below), at(u1, (inner + outer) / 2, below), SLAB + PARAPET.high, PARAPET.thick, i % 2 ? CONCRETE : JOINT);
    }
  });

  for (const [from, to] of [[road[0], bridge[0]], [bridge[1], road[1]]] as const)
    pieces(from, to, (u0, u1, i) => {
      paved(base, u0, u1, i);
      for (const side of [-1, 1]) {
        /** Where the bank meets the ground, a little under it. */
        const foot = (u: number): V3 => {
          const y = surface(u);
          let out = 0;
          while (out < 30 && y - out * STEEP > ground(u, side * (half + out))) out += 0.5;
          return at(u, side * (half + out + 0.5), y - (out + 0.5) * STEEP);
        };
        base.quad(at(u0, side * half, surface(u0)), at(u1, side * half, surface(u1)), foot(u1), foot(u0), grass);
      }
    });

  // The abutments, with the ends of the banks behind wing walls.
  for (const [end, u] of bridge.entries()) {
    const reach = half + PARAPET.thick;
    const lowest = Math.min(...[-1, -0.5, 0, 0.5, 1].map((share) => ground(u, share * reach))) - FOOTING;
    base.wall(at(u, -reach, lowest), at(u, reach, lowest), top - 0.05 - lowest, 1, CONCRETE);
    // Wing walls close the ends of the banks, in line with their slope.
    const front = u + (end ? -0.05 : 0.05);
    for (const side of [-1, 1]) {
      const long = (top - lowest) / STEEP;
      base.tri(at(front, side * (half + 0.4), top + 0.3), at(front, side * (half + 0.9 + long), lowest), at(front, side * half, lowest), end ? CONCRETE : JOINT);
    }
  }

  const barriers = barriersOf(track, runoff.width);
  const { s } = main.project(...middle);
  for (const side of [-1, 1] as const)
    for (let v = -half + 2; v <= half - 2; v += COLUMNS.apart) {
      const beside = main.project(...place(0, v), s, 60).s;
      const limits = side > 0 ? barriers.right : barriers.left;
      const [x, z] = main.pointAt(beside, side * (limits[main.indexAt(beside)]! + COLUMNS.behind));
      const low = track.heightAt(x, z) - FOOTING;
      base.box([x, low, z], Math.atan2(way[0], way[1]), [COLUMNS.thick, top - SLAB - low, COLUMNS.thick], CONCRETE);
    }

  for (let u = road[0]; u <= road[1]; u += 10) for (let v = -half; v <= half; v += 10) room.take(...place(u, v), 14);

  const mesh = (faces: FlatBuilder, name: string) => {
    const made = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }));
    made.name = name;
    made.castShadow = made.receiveShadow = true;
    return made;
  };
  const over = mesh(deck, 'Overpass');
  const banks = mesh(base, 'Overpass banks');
  return {
    over: [over],
    covers: (x, z) => {
      const [dx, dz] = [x - middle[0], z - middle[1]];
      const [u, v] = [dx * way[0] + dz * way[1], dz * way[0] - dx * way[1]];
      return u > bridge[0] && u < bridge[1] && Math.abs(v) < half + 4;
    },
    meshes: [banks],
    solids: [over, banks].map(({ geometry }) => ({ positions: geometry.attributes.position!.array, index: null })),
  };
}

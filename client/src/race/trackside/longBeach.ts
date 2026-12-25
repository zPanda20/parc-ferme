/**
 * Long Beach's landmarks: the dolphin fountain at turns 2 and 3, the two footbridges over the lap, the aquarium, the
 * Pike's big wheel, the Hyatt, the convention centre with its theatre and its arena under Wyland's whales, the
 * lighthouse, Shoreline Village, the Villa Riviera and, across the harbour, the Queen Mary.
 * Places and outlines are from the map (tracks/source/city.py). Heights are the real ones where they are known (the
 * arena, the lighthouses, the Villa Riviera, the ship, the dolphins); the rest is our own impression.
 */
import * as THREE from 'three';
import * as around from './around';
import { FlatBuilder, Site, hash2, type V3 } from './build';
import { block, middleOf, ringOf, shrunk, turned, type HeightAt } from './landmarks';
import type { Room } from './room';

export type Outlines = Record<'aquarium' | 'hyatt' | 'convention centre' | 'villa riviera', number[]>;

const WHITE = '#f4f2ec';
const CREAM = '#ece2cd';
const CONCRETE = '#cfccc3';
const STEEL = '#e9ecec';
const BLUE = '#2f78b8';
const GLASS = '#4f7f8d';
const DARK_GLASS = '#3d5a66';
const WATER = '#4fb9cf';
const SPRAY = '#eaf7f9';
const BRONZE = '#587068';
const BELLY = '#7d948a';
const LANTERN = '#a8322b';
const TERRACOTTA = '#b5533a';
const COPPER = '#7fa596';

/** Where round things stand, and how much room they need (m). */
const FOUNTAIN = { x: -743, z: -120, r: 8.6 };
const ARENA = { x: -32, z: -238, r: 58 };
const LIGHTHOUSE = { x: -563.5, z: 189, r: 4 };
const PARKERS = { x: -372, z: 229, r: 13 };
const WHEEL = { x: -516, z: -217, r: 15 };
const THEATRE = { x: -127, z: -367, r: 40 };

/** Is a landmark within `margin` metres of a place? Those with an outline of their own are left to the caller. */
export const besideLandmark = (x: number, z: number, margin: number): boolean =>
  [FOUNTAIN, ARENA, LIGHTHOUSE, PARKERS, WHEEL, THEATRE].some((c) => Math.hypot(x - c.x, z - c.z) < c.r + margin);

/** The jets of water, and two meshes, because the sun's shadows reach only 90 m from the picture's subject: big buildings cast none. */
export function longBeach(outlines: Outlines, room: Room, heightAt: HeightAt, sea: number): THREE.Mesh[] {
  const near = new FlatBuilder();
  const spray = new FlatBuilder();
  fountain(near, spray, heightAt);
  coasterBridge(near, room, heightAt);
  promenade(near, room, heightAt);
  wheel(near, heightAt);

  const far = new FlatBuilder();
  aquarium(far, outlines.aquarium, heightAt);
  hyatt(far, outlines.hyatt, heightAt, sea);
  conventionCentre(far, outlines['convention centre'], heightAt);
  theatre(far, heightAt);
  arena(far, heightAt);
  lighthouse(far, heightAt);
  village(far, heightAt);
  villaRiviera(far, outlines['villa riviera'], heightAt);
  queenMary(far, sea);

  const jets = new THREE.Mesh(spray.build(), new THREE.MeshBasicMaterial({ color: SPRAY, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false }));
  jets.name = 'Spray';
  const solid = [near, far].map((faces, i) => {
    const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }));
    mesh.name = 'Landmarks';
    mesh.castShadow = i === 0;
    mesh.receiveShadow = true;
    return mesh;
  });
  return [...solid, jets];
}

const highest = (points: readonly (readonly [number, number])[], heightAt: HeightAt): number => Math.max(...points.map(([x, z]) => heightAt(x, z)));
const lowest = (points: readonly (readonly [number, number])[], heightAt: HeightAt): number => Math.min(...points.map(([x, z]) => heightAt(x, z)));

/** "Rainbow Riders": three bronze dolphins, 3 m high, leaping from a round pool with jets of water about them. */
function fountain(faces: FlatBuilder, spray: FlatBuilder, heightAt: HeightAt): void {
  const { x, z, r } = FOUNTAIN;
  const rim = Array.from({ length: 12 }, (_, i) => [x + Math.cos((i * Math.PI) / 6) * r, z + Math.sin((i * Math.PI) / 6) * r] as const);
  const y = highest(rim, heightAt);
  // A bed of flowers, the wall of the pool and the water.
  turned(faces, x, z, y, [[r, -1], [r, 0.25], [r - 0.3, 0.25]], 24, WHITE);
  turned(faces, x, z, y, [[r - 0.3, 0.2], [r - 1.6, 0.35]], 24, '#5d8b45');
  for (let i = 0; i < 56; i++) {
    const a = (i / 56) * Math.PI * 2;
    const out = r - 0.65 - hash2(i, 1) * 0.6;
    faces.box([x + Math.cos(a) * out, y + 0.25, z + Math.sin(a) * out], a, [0.42, 0.36, 0.42], ['#e2574c', '#f4c43c', '#f6f1e6', '#d95f9a'][i % 4]!);
  }
  turned(faces, x, z, y, [[r - 1.6, 0], [r - 1.6, 0.85], [r - 2.1, 0.85], [r - 2.1, 0.5]], 24, CREAM);
  turned(faces, x, z, y, [[r - 2.1, 0.62], [0, 0.62]], 24, WATER);
  // The wave that the dolphins ride on.
  turned(faces, x, z, y, [[2.5, 0.5], [1.9, 0.95], [0.9, 1.2], [0.45, 1.7], [0, 1.8]], 9, '#8cc0c6');
  for (let k = 0; k < 3; k++) dolphin(faces, x, y + 0.95, z, (k / 3) * Math.PI * 2 + 0.4);
  // Jets, leaning in.
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2;
    const at = (out: number, up: number, side: number): V3 => [x + Math.cos(a) * out - Math.sin(a) * side, y + up, z + Math.sin(a) * out + Math.cos(a) * side];
    const arc = (t: number): [number, number] => [5.7 - t * 2.9, 0.62 + 4 * t * (1 - t) * 1.9];
    for (let k = 0; k < 6; k++) {
      const [[o0, u0], [o1, u1]] = [arc(k / 6), arc((k + 1) / 6)];
      const [w0, w1] = [0.05 + k * 0.025, 0.075 + k * 0.025];
      spray.quad(at(o0, u0, -w0), at(o0, u0, w0), at(o1, u1, w1), at(o1, u1, -w1), SPRAY);
      spray.quad(at(o0 - w0, u0, 0), at(o0 + w0, u0, 0), at(o1 + w1, u1, 0), at(o1 - w1, u1, 0), SPRAY);
    }
  }
}

/** A dolphin leaping outwards from the middle: its tail low at (x, y, z), its back towards the sky. */
function dolphin(faces: FlatBuilder, x: number, y: number, z: number, heading: number): void {
  const [c, s] = [Math.cos(heading), Math.sin(heading)];
  /** Metres out from the middle, up, and to the side. */
  const at = (out: number, up: number, side: number): V3 => [x + c * out - s * side, y + up, z + s * out + c * side];
  const R = 1.55;
  const spine = (t: number) => {
    const a = Math.PI * (0.98 - t * 0.78);
    return { out: 2 + Math.cos(a) * R, up: 0.55 + Math.sin(a) * R, nx: Math.cos(a), ny: Math.sin(a) };
  };
  const thick = [0.07, 0.15, 0.27, 0.36, 0.37, 0.3, 0.2, 0.09, 0.05];
  const ring = (k: number): V3[] => {
    const p = spine(k / (thick.length - 1));
    return Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2;
      const [across, back] = [Math.sin(a) * thick[k]! * 0.85, Math.cos(a) * thick[k]!];
      return at(p.out + p.nx * back, p.up + p.ny * back, across);
    });
  };
  for (let k = 0; k + 1 < thick.length; k++) {
    const [a, b] = [ring(k), ring(k + 1)];
    for (let i = 0; i < 6; i++) faces.quad(a[i]!, b[i]!, b[(i + 1) % 6]!, a[(i + 1) % 6]!, i === 2 || i === 3 ? BELLY : BRONZE);
  }
  // The fin on its back, the flippers and the fluke.
  const [front, rear, tail] = [spine(0.56), spine(0.42), spine(0)];
  const off = (p: typeof front, more: number, side = 0) => at(p.out + p.nx * more, p.up + p.ny * more, side);
  faces.tri(off(rear, 0.25), off(front, 0.25), off(rear, 0.8), BRONZE);
  const flipper = spine(0.66);
  for (const side of [-1, 1]) {
    faces.tri(off(front, -0.05, side * 0.28), off(flipper, -0.05, side * 0.22), off(front, -0.45, side * 0.75), BRONZE);
    faces.tri(off(tail, 0, 0), at(tail.out - 0.1, tail.up + 0.15, side * 0.1), at(tail.out - 0.25, tail.up - 0.42, side * 0.6), BRONZE);
  }
}

/** The Pike's footbridge over Shoreline Drive, built to look like the old Cyclone Racer: a white lattice under a blue rail. */
function coasterBridge(faces: FlatBuilder, room: Room, heightAt: HeightAt): void {
  const [from, to] = [new THREE.Vector2(-650, -198), new THREE.Vector2(-590, -307)];
  const long = from.distanceTo(to);
  const way = to.clone().sub(from).divideScalar(long);
  const [BAY, WIDE, DECK] = [3.1, 2.3, 6.3];
  const at = (d: number, side: number, y: number): V3 => [from.x + way.x * d - way.y * side, y, from.y + way.y * d + way.x * side];
  const ground = (d: number, side = 0) => {
    const [x, , z] = at(d, side, 0);
    return heightAt(x, z);
  };
  const spans = Array.from({ length: Math.floor(long / 2) }, (_, i) => ground(i * 2));
  const deck = Math.max(...spans) + DECK;
  const yaw = Math.atan2(way.x, way.y);
  /** The humps of the coaster, above the deck. */
  const rail = (d: number) => 2.1 + 1.5 * (1 - Math.cos((d / long) * Math.PI * 6)) + Math.sin((d / long) * Math.PI) * 0.6;
  const n = Math.round(long / BAY);
  const step = long / n;
  faces.box([(from.x + to.x) / 2, deck - 0.35, (from.y + to.y) / 2], yaw, [WIDE * 2, 0.35, long], CONCRETE, '#b9b6ad');
  for (const side of [-WIDE, WIDE])
    for (let i = 0; i <= n; i++) {
      const d = i * step;
      const [x, , z] = at(d, side, 0);
      faces.box([x, deck - 0.9, z], yaw, [0.14, rail(d) + 0.9, 0.14], STEEL);
      if (i === n) continue;
      const e = d + step;
      faces.wall(at(d, side, deck + rail(d)), at(e, side, deck + rail(e)), 0.28, 0.32, BLUE);
      faces.wall(at(d, side, deck + rail(d) / 2), at(e, side, deck + rail(e) / 2), 0.1, 0.1, STEEL);
      faces.wall(at(d, side, deck - 0.9), at(e, side, deck - 0.9), 0.14, 0.14, STEEL);
      faces.wall(at(d, side, i % 2 ? deck + rail(d) : deck - 0.9), at(e, side, i % 2 ? deck - 0.9 : deck + rail(e)), 0.1, 0.1, STEEL);
    }
  // Trestles, wherever they don't stand in the road.
  for (let i = 0; i <= n; i += 3) {
    const d = i * step;
    const feet = [-WIDE - 1.2, WIDE + 1.2].map((side) => at(d, side, ground(d, side) - 0.5));
    if (feet.some(([x, , z]) => !room.free(x, z, 1.2))) continue;
    const heads = [-WIDE, WIDE].map((side) => at(d, side, deck - 0.9));
    feet.forEach((foot, k) => leg(faces, foot, heads[k]!, 0.26, STEEL));
    leg(faces, feet[0]!, heads[1]!, 0.12, STEEL);
    leg(faces, feet[1]!, heads[0]!, 0.12, STEEL);
  }
  stairs(faces, at(-2.5, 0, 0), yaw, heightAt, deck);
  stairs(faces, at(long + 2.5, 0, 0), yaw, heightAt, deck);
}

/** A leaning post: two crossed blades. */
function leg(faces: FlatBuilder, [x0, y0, z0]: V3, [x1, y1, z1]: V3, thick: number, colour: string): void {
  const t = thick / 2;
  faces.quad([x0 - t, y0, z0], [x0 + t, y0, z0], [x1 + t, y1, z1], [x1 - t, y1, z1], colour);
  faces.quad([x0, y0, z0 - t], [x0, y0, z0 + t], [x1, y1, z1 + t], [x1, y1, z1 - t], colour);
}

/** The stair and lift tower at the end of a bridge. */
function stairs(faces: FlatBuilder, [x, , z]: V3, yaw: number, heightAt: HeightAt, deck: number): void {
  const y = heightAt(x, z) - 0.6;
  faces.box([x, y, z], yaw, [6, deck - y, 5], CREAM, CONCRETE);
  faces.box([x, deck, z], yaw, [3, 3.2, 3], GLASS, WHITE);
}

/** The promenade from the convention centre to the harbour: a long straight deck over the lap, and a spiral down to the water. */
function promenade(faces: FlatBuilder, room: Room, heightAt: HeightAt): void {
  const [X, NORTH, SOUTH, WIDE] = [-338.6, -204.6, -26.8, 2.4];
  const road = Math.max(...Array.from({ length: 21 }, (_, i) => heightAt(X, -67 + i)));
  const [start, over] = [Math.max(heightAt(X, NORTH) + 4, road + 6.4), road + 6.4];
  const deck = (z: number) => THREE.MathUtils.lerp(start, over, THREE.MathUtils.clamp((z - NORTH) / 90, 0, 1));
  const STEP = 6;
  const slab = (a: readonly [number, number, number], b: readonly [number, number, number], [ax, az]: readonly [number, number], [bx, bz]: readonly [number, number]) => {
    const p = ([x, y, z]: readonly [number, number, number], [nx, nz]: readonly [number, number], side: number, up: number): V3 => [x + nx * side * WIDE, y + up, z + nz * side * WIDE];
    const [na, nb] = [[ax, az] as const, [bx, bz] as const];
    faces.quad(p(a, na, -1, 0), p(b, nb, -1, 0), p(b, nb, 1, 0), p(a, na, 1, 0), '#c4c0b5');
    faces.quad(p(a, na, -1, -0.7), p(b, nb, -1, -0.7), p(b, nb, 1, -0.7), p(a, na, 1, -0.7), CONCRETE);
    for (const side of [-1, 1]) {
      faces.quad(p(a, na, side, -0.7), p(b, nb, side, -0.7), p(b, nb, side, 0.15), p(a, na, side, 0.15), WHITE);
      faces.quad(p(a, na, side, 1), p(b, nb, side, 1), p(b, nb, side, 1.12), p(a, na, side, 1.12), BLUE);
      faces.quad(p(a, na, side, 0.15), p(a, na, side * 0.98, 1), p(a, na, side * 0.94, 1), p(a, na, side * 0.94, 0.15), BLUE);
    }
  };
  for (let z = NORTH; z < SOUTH - 0.1; z += STEP) {
    const next = Math.min(SOUTH, z + STEP);
    slab([X, deck(z), z], [X, deck(next), next], [1, 0], [1, 0]);
  }
  for (let z = NORTH + 4; z < SOUTH; z += 24) if (room.free(X, z, 1.5)) turned(faces, X, z, heightAt(X, z) - 3, [[0.7, 0], [0.7, deck(z) - heightAt(X, z) + 2.4]], 8, CONCRETE);
  // The spiral, a turn and a half.
  const R = 7.9;
  const [cx, cz] = [X - R, SOUTH + 4.6];
  const from = Math.atan2(SOUTH - cz, X - cx);
  const foot = lowest([[cx - R, cz], [cx, cz + R]], heightAt) + 0.1;
  const turns = Math.PI * 3;
  const at = (t: number) => {
    const a = from + t * turns;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return { p: [cx + c * R, THREE.MathUtils.lerp(over, foot, t), cz + s * R] as const, n: [c, s] as const };
  };
  for (let i = 0; i < 36; i++) {
    const [a, b] = [at(i / 36), at((i + 1) / 36)];
    slab(a.p, b.p, a.n, b.n);
    if (i % 6 === 3 && i < 24) turned(faces, a.p[0], a.p[2], foot - 2.5, [[0.35, 0], [0.35, a.p[1] - foot + 1.9]], 6, CONCRETE);
  }
  turned(faces, cx, cz, foot - 2, [[0.5, 0], [0.4, over - foot + 9], [0, over - foot + 9.2]], 8, WHITE);
}

/** The big wheel at the Pike, its flat side to Shoreline Drive. */
function wheel(faces: FlatBuilder, heightAt: HeightAt): void {
  const D = 27;
  const [dirX, dirZ] = [0.89, 0.456];
  around.ferrisWheel(new Site({ x: WHEEL.x - (dirX * D) / 2, z: WHEEL.z - (dirZ * D) / 2, dirX, dirZ }, faces, heightAt), D, 20);
}

/** The Aquarium of the Pacific: a roof in waves over white walls, and the round blue glass front towards the lap. */
function aquarium(faces: FlatBuilder, outline: readonly number[], heightAt: HeightAt): void {
  const ring = ringOf(outline);
  const [z0, z1] = [Math.min(...ring.map((p) => p.y)), Math.max(...ring.map((p) => p.y))];
  /** From the western to the eastern wall at z. */
  const across = (z: number): [number, number] => {
    const xs = ring.flatMap((p, i) => {
      const q = ring[(i + 1) % ring.length]!;
      return p.y > z === q.y > z ? [] : [p.x + ((q.x - p.x) * (z - p.y)) / (q.y - p.y)];
    });
    return [Math.min(...xs), Math.max(...xs)];
  };
  const base = highest(ring.map((p) => [p.x, p.y] as const), heightAt);
  const foot = lowest(ring.map((p) => [p.x, p.y] as const), heightAt) - 1;
  const FRONT = -62;
  const rows = 44;
  const zAt = (i: number) => z0 + 0.3 + ((z1 - z0 - 0.6) * i) / rows;
  /** Waves run along the building, higher in the middle of its width. */
  const roof = (z: number, share: number) => {
    const dome = Math.sin(share * Math.PI);
    return z < FRONT ? base + 9 + 6 * dome * Math.sin(Math.min(1, (z - z0) / 22) * (Math.PI / 2)) : base + 10.5 + 5 * dome * Math.abs(Math.sin(((z - FRONT) / 29) * Math.PI)) + 2.8 * dome;
  };
  for (let i = 0; i < rows; i++) {
    const [a, b] = [zAt(i), zAt(i + 1)];
    const [wa, wb] = [across(a), across(b)];
    const front = (a + b) / 2 < FRONT;
    const p = (w: [number, number], z: number, share: number): V3 => [w[0] + (w[1] - w[0]) * share, roof(z, share), z];
    for (let k = 0; k < 8; k++) {
      const [u, v] = [k / 8, (k + 1) / 8];
      const colour = front ? ['#3f8fb4', '#58a5c4', '#347fa6'][(i + k) % 3]! : ['#dfe5e4', '#d3dbdb'][i % 2]!;
      faces.quad(p(wa, a, u), p(wb, b, u), p(wb, b, v), p(wa, a, v), colour);
    }
    for (const k of [0, 1] as const) {
      const wall = (from: number, to: number, colour: string, out = 0) => {
        const [xa, xb] = [wa[k] + (k ? out : -out), wb[k] + (k ? out : -out)];
        faces.quad([xa, from, a], [xa, to, a], [xb, to, b], [xb, from, b], colour);
      };
      wall(foot, base + (front ? 1.2 : 3), WHITE);
      wall(base + (front ? 1.2 : 3), base + 8, front ? ['#3f8fb4', '#58a5c4'][i % 2]! : i % 4 === 0 ? WHITE : GLASS);
      wall(base + 8, Math.max(roof(a, k), roof(b, k)), front ? '#58a5c4' : WHITE);
    }
  }
  for (const [z, colour] of [[zAt(0), '#3f8fb4'], [zAt(rows), WHITE]] as const) {
    const [w, e] = across(z);
    faces.quad([w, foot, z], [e, foot, z], [e, base + 9, z], [w, base + 9, z], colour);
  }
}

/** The Hyatt Regency: a long slab of green mirror glass on a low white base, beside the lagoon. */
function hyatt(faces: FlatBuilder, outline: readonly number[], heightAt: HeightAt, sea: number): void {
  const ring = ringOf(outline);
  const base = highest(ring.map((p) => [p.x, p.y] as const), heightAt);
  block(faces, ring, sea - 1, base + 7, WHITE, CONCRETE);
  block(faces, shrunk(ring, 0.004), base + 7, base + 7.8, WHITE, null);
  const [x0, x1, z0, z1] = [-333, -247, -188.5, -165];
  const [STOREY, FLOORS] = [3.05, 15];
  const y = base + 7;
  const top = y + FLOORS * STOREY;
  const PANES = 22;
  const wide = (x1 - x0) / PANES;
  // Its long sides reflect the sky: each pane a shade of its own.
  const pane = (k: number, floor: number) => new THREE.Color(['#4f9a97', '#5aa7a3', '#478d8d'][Math.floor(hash2(k, floor) * 3)]!).offsetHSL(0, 0, (floor / FLOORS) * 0.08);
  for (let floor = 0; floor < FLOORS; floor++) {
    const [a, b] = [y + floor * STOREY, y + (floor + 1) * STOREY - 0.35];
    for (let k = 0; k < PANES; k++) {
      const [u, v] = [x0 + k * wide, x0 + (k + 1) * wide - 0.3];
      faces.quad([u, a, z1 + 0.12], [v, a, z1 + 0.12], [v, b, z1 + 0.12], [u, b, z1 + 0.12], pane(k, floor));
      faces.quad([v, a, z0 - 0.12], [u, a, z0 - 0.12], [u, b, z0 - 0.12], [v, b, z0 - 0.12], pane(k + 50, floor));
    }
    for (const x of [x0 - 0.12, x1 + 0.12]) faces.quad([x, a, z0 + 7], [x, a, z1 - 7], [x, b, z1 - 7], [x, b, z0 + 7], '#478d8d');
  }
  faces.box([(x0 + x1) / 2, y, (z0 + z1) / 2], 0, [x1 - x0, top - y, z1 - z0], '#d9e4e0', CONCRETE);
  faces.box([(x0 + x1) / 2 - 24, top, (z0 + z1) / 2], 0, [30, 4.5, 14], WHITE, CONCRETE);
}

/** The convention centre: big plain halls, with the glass of its lobbies along Pine Avenue. */
function conventionCentre(faces: FlatBuilder, outline: readonly number[], heightAt: HeightAt): void {
  const ring = ringOf(outline);
  const base = highest(ring.map((p) => [p.x, p.y] as const), heightAt);
  const foot = lowest(ring.map((p) => [p.x, p.y] as const), heightAt) - 1;
  const top = base + 13;
  block(faces, ring, foot, top, '#e4dfd4', '#cbc8bf');
  const sign = THREE.ShapeUtils.area(ring) > 0 ? 1 : -1;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]!;
    const long = p.distanceTo(q);
    if (long < 6) return;
    const way = q.clone().sub(p).divideScalar(long);
    const out = new THREE.Vector2(way.y, -way.x).multiplyScalar(sign);
    const at = (d: number, off: number, y: number): V3 => [p.x + way.x * d + out.x * off, y, p.y + way.y * d + out.y * off];
    const band = (a: number, b: number, from: number, to: number, colour: string, off = 0.15) => faces.quad(at(a, off, from), at(b, off, from), at(b, off, to), at(a, off, to), colour);
    band(0, long, top - 1.6, top + 0.5, '#4a86a8', 0.25);
    const lobby = p.x < -365 && q.x < -365;
    const bays = Math.max(1, Math.round(long / (lobby ? 5 : 11)));
    for (let k = 0; k < bays; k++) {
      const [a, b] = [(k / bays) * long, ((k + 1) / bays) * long];
      if (lobby) band(a + 0.3, b - 0.3, base + 0.6, top - 2.2, k % 2 ? GLASS : '#5a8b98');
      else band(b - 0.5, b, foot, top - 1.6, '#cfc9bb');
    }
  });
  // Skylights over the halls.
  for (let z = -395; z < -225; z += 24) faces.box([-290, top, z], 0, [66, 2.4, 9], WHITE, '#9fb6bd');
}

/** The Terrace Theater, and the round front of the Beverly O'Neill Theater behind it. */
function theatre(faces: FlatBuilder, heightAt: HeightAt): void {
  const base = heightAt(THEATRE.x, THEATRE.z);
  const foot = base - 5;
  faces.box([-127, foot, -367], 0, [78, 20, 70], '#ded8cb', CONCRETE);
  faces.box([-127, foot + 20, -360], 0, [44, 11, 40], '#e9e4d8', CONCRETE);
  // A glass foyer behind tall white columns, towards Ocean Boulevard.
  faces.box([-127, base, -402.3], 0, [70, 12.5, 0.5], DARK_GLASS);
  for (let x = -162; x <= -92; x += 7) faces.box([x, foot, -403.5], 0, [1.1, 20, 1.6], WHITE);
  faces.box([-127, foot + 19, -403], 0, [82, 1.6, 5], WHITE);
  turned(faces, -126.5, -314, foot, [[22, 0], [22, 16], [0, 18]], 10, '#d6cfbf');
}

/** A life-size whale or dolphin, as an outline: shares of its length along (tail to nose) and up. */
const WHALE = [
  [0, 0.02], [0.05, 0.07], [0.1, 0.03], [0.3, 0.075], [0.55, 0.11], [0.8, 0.1], [0.95, 0.06], [1, 0],
  [0.93, -0.05], [0.75, -0.09], [0.66, -0.17], [0.62, -0.085], [0.4, -0.06], [0.1, -0.012], [0.04, -0.06],
].map(([a, b]) => new THREE.Vector2(a, b));

/** The arena, 105 feet high, all of its round wall painted with Wyland's "Planet Ocean", and the earth on its roof. */
function arena(faces: FlatBuilder, heightAt: HeightAt): void {
  const { x, z } = ARENA;
  const [R, HIGH, SIDES] = [55, 32, 64];
  const rim = Array.from({ length: 16 }, (_, i) => [x + Math.cos((i * Math.PI) / 8) * R, z + Math.sin((i * Math.PI) / 8) * R] as const);
  const base = lowest(rim, heightAt);
  /** A place on the wall: metres around it and up it. */
  const at = (along: number, up: number, off = 0): V3 => [x + Math.cos(along / R) * (R + off), base + up, z + Math.sin(along / R) * (R + off)];
  const DEPTHS = ['#0f3f73', '#13528a', '#1a69a3', '#2583ba', '#3a9fcd', '#6cc0dc', '#a9dce8'];
  const round = Math.PI * 2 * R;
  const step = round / SIDES;
  DEPTHS.forEach((colour, k) => {
    const [a, b] = [k === 0 ? -2 : (k / DEPTHS.length) * HIGH, ((k + 1) / DEPTHS.length) * HIGH];
    // The light comes down in broken bands.
    for (let i = 0; i < SIDES; i++)
      faces.quad(at(i * step, a), at(i * step, b), at((i + 1) * step, b), at((i + 1) * step, a), new THREE.Color(colour).offsetHSL(0, 0, (hash2(i, k) - 0.5) * 0.035));
  });
  /** Painted on, in strips narrow enough to follow the wall. */
  const paint = (middle: number, up: number, long: number, facing: 1 | -1, colour: string, belly: string) => {
    const outline = WHALE.map((p) => new THREE.Vector2(p.x, p.y));
    const edge = (share: number, upper: boolean) => {
      const ys = outline.flatMap((p, i) => {
        const q = outline[(i + 1) % outline.length]!;
        return p.x > share === q.x > share ? [] : [p.y + ((q.y - p.y) * (share - p.x)) / (q.x - p.x)];
      });
      return ys.length === 0 ? 0 : upper ? Math.max(...ys) : Math.min(...ys);
    };
    const n = Math.max(8, Math.round(long / 1.6));
    for (let i = 0; i < n; i++) {
      const [s, t] = [Math.max(0.001, i / n), Math.min(0.999, (i + 1) / n)];
      const p = (share: number, y: number): V3 => at(middle + facing * (share - 0.5) * long, up + (y + Math.sin(share * Math.PI) * 0.05) * long, 0.35);
      const [u0, u1, l0, l1] = [edge(s, true), edge(t, true), edge(s, false), edge(t, false)];
      const [m0, m1] = [l0 + (u0 - l0) * 0.24, l1 + (u1 - l1) * 0.24];
      faces.quad(p(s, m0), p(t, m1), p(t, u1), p(s, u0), colour);
      faces.quad(p(s, l0), p(t, l1), p(t, m1), p(s, m0), belly);
    }
  };
  // Blue and grey whales go round, orcas and dolphins above them.
  for (let k = 0; k < 8; k++) {
    const middle = ((k + 0.5) / 8) * round;
    const grey = k % 3 === 1;
    paint(middle, 8 + hash2(k, 3) * 6, grey ? 24 : 32, k % 4 === 3 ? -1 : 1, grey ? '#8fa9b6' : '#5f9cc4', grey ? '#cbd8dc' : '#bfe0ee');
    paint(middle + 15, 21 + hash2(k, 4) * 3, 11, k % 2 ? 1 : -1, '#1b2a36', '#eef3f3');
    for (const d of [0, 6]) paint(middle - 9 + d, 25 - d * 0.4, 5, k % 2 ? 1 : -1, '#4b7288', '#e3eef1');
  }
  // The stair towers that stand out from the wall.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.24;
    const [tx, , tz] = at(a * R, 0, 6);
    faces.box([tx, base - 2, tz], -a, [12, 9, 8], '#d8d4c8', CONCRETE);
  }
  turned(faces, x, z, base + HIGH, [[R + 0.8, -0.6], [R + 0.8, 0.9], [R - 1, 0.9]], SIDES, WHITE);
  // The earth on the roof, seen from the helicopter.
  const EARTH: [number, number, number, number][] = [[-14, -20, 17, 13], [-3, -5, 6, 8], [6, 15, 11, 16], [30, -22, 9, 10], [-34, 12, 7, 6]];
  const roof = (r: number) => base + HIGH + 0.8 + 4.5 * (1 - (r / R) ** 2);
  for (let ring = 0; ring < 14; ring++)
    for (let i = 0; i < 48; i++) {
      const p = (k: number, j: number): V3 => {
        const [r, a] = [(k / 14) * (R - 1), (j / 48) * Math.PI * 2];
        return [x + Math.cos(a) * r, roof(r), z + Math.sin(a) * r];
      };
      const [r, a] = [((ring + 0.5) / 14) * (R - 1), ((i + 0.5) / 48) * Math.PI * 2];
      const [px, pz] = [Math.cos(a) * r, Math.sin(a) * r];
      const land = EARTH.some(([ex, ez, w, h]) => ((px - ex) / w) ** 2 + ((pz - ez) / h) ** 2 < 0.8 + hash2(i, ring) * 0.4);
      const colour = land ? '#7f9a5b' : r > R - 7 ? '#dfeaf0' : '#2f73ab';
      if (ring === 0) faces.tri(p(0, 0), p(1, i + 1), p(1, i), colour);
      else faces.quad(p(ring, i), p(ring, i + 1), p(ring + 1, i + 1), p(ring + 1, i), colour);
    }
}

/** The Lions Lighthouse for Sight, 20 m high on its hill: white, with a dark gallery and a red lantern. */
function lighthouse(faces: FlatBuilder, heightAt: HeightAt): void {
  const { x, z } = LIGHTHOUSE;
  const y = heightAt(x, z);
  turned(faces, x, z, y, [[2.6, -1.5], [2.6, 0.5], [2.4, 0.5], [2.4, 2.2]], 12, '#5c6a70');
  turned(faces, x, z, y, [[2.5, 2.2], [1.5, 15.2], [0, 15.2]], 12, '#fbfaf6');
  turned(faces, x, z, y, [[1.5, 14.6], [2.7, 15.4], [2.7, 15.6], [1.2, 15.6]], 12, '#2f363b');
  for (const h of [16.1, 16.6]) turned(faces, x, z, y, [[2.7, h], [2.7, h + 0.1]], 12, '#2f363b');
  turned(faces, x, z, y, [[1.3, 15.6], [1.3, 16.2]], 8, LANTERN);
  turned(faces, x, z, y, [[1.25, 16.2], [1.25, 18]], 8, '#d9ecf0');
  turned(faces, x, z, y, [[1.6, 18], [1.4, 18.5], [0.5, 19.4], [0.15, 19.5], [0, 20]], 8, LANTERN);
}

/** Shoreline Village: painted wooden houses along the quay, and Parkers' Lighthouse at its end. */
function village(faces: FlatBuilder, heightAt: HeightAt): void {
  const PAINTS = ['#7fa8b8', '#e6d3a8', '#c96f56', '#a9b98f', '#f1ece0', '#8a9fbf', '#d9b15f'];
  const ROOFS = ['#7a4a3a', '#6b6f73', '#8c5a44'];
  const QUAY: [number, number][][] = [
    [[-200, 40], [-200, 82]],
    [[-201, 90], [-203, 128]],
    [[-214, 129], [-285, 152]],
    [[-290, 155], [-338, 166]],
    [[-352, 172], [-354, 207]],
  ];
  let k = 0;
  for (const [a, b] of QUAY) {
    const long = Math.hypot(b![0] - a![0], b![1] - a![1]);
    const n = Math.max(1, Math.round(long / 12));
    const [dirX, dirZ] = [(b![0] - a![0]) / long, (b![1] - a![1]) / long];
    const site = new Site({ x: a![0], z: a![1], dirX, dirZ }, faces, heightAt);
    for (let i = 0; i < n; i++, k++) {
      const [u0, u1] = [(i * long) / n + 0.3, ((i + 1) * long) / n - 0.3];
      const [mid, deep] = [(u0 + u1) / 2, 6 + hash2(k, 2) * 2];
      const ground = site.ground(u0, u1, -deep, deep);
      const [y, high] = [ground.hi, 4.2 + Math.floor(hash2(k, 5) * 2) * 2.8];
      const paint = PAINTS[k % PAINTS.length]!;
      site.box(mid, 0, ground.lo - 2, [u1 - u0, deep * 2, y - ground.lo + 2 + high], paint);
      site.hipRoof([u0 - 0.6, u1 + 0.6], [-deep - 0.8, deep + 0.8], y + high, 3.4 + hash2(k, 6), (u1 - u0) * 0.25, ROOFS[k % 3]!);
      for (const v of [-deep - 0.08, deep + 0.08]) {
        for (let w = u0 + 2; w < u1 - 1; w += 3.2) {
          site.box(w, v, y + 0.9, [2, 0.16, 1.8], DARK_GLASS);
          if (high > 5) site.box(w, v, y + 4.4, [1.4, 0.16, 1.4], DARK_GLASS);
        }
        site.box(mid, v + Math.sign(v) * 0.9, y + 3, [u1 - u0, 2, 0.2], WHITE);
      }
      // A cupola on every fourth house.
      if (k % 4 === 2) {
        site.box(mid, 0, y + high + 2.4, [2.2, 2.2, 2.6], WHITE);
        site.hipRoof([mid - 1.5, mid + 1.5], [-1.5, 1.5], y + high + 5, 1.8, 0, LANTERN);
      }
    }
  }
  // Parkers' Lighthouse: three floors of an octagon under red roofs, 19 m to the top.
  const { x, z } = PARKERS;
  const y = heightAt(x, z);
  const tier = (r: number, from: number, to: number, eaves: number, inner: number, roof: number) => {
    turned(faces, x, z, y, [[r, from], [r, to]], 8, '#fbf7ee');
    turned(faces, x, z, y, [[r + 0.08, from + 1], [r + 0.08, to - 0.7]], 8, DARK_GLASS);
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      faces.box([x + Math.cos(a) * r, y + from, z + Math.sin(a) * r], -a, [0.9, to - from, 0.9], WHITE);
    }
    turned(faces, x, z, y, [[eaves, to - 0.2], [eaves, to], [inner, roof]], 8, TERRACOTTA);
  };
  turned(faces, x, z, y, [[14, -4], [14, 0.4], [0, 0.4]], 8, '#a98f73');
  tier(11.5, 0.4, 4.6, 13, 8.2, 6.6);
  tier(8, 6.2, 9.4, 9.2, 3.2, 12);
  tier(2.6, 11.6, 14.6, 3.4, 1.6, 15.8);
  tier(1.4, 15.6, 17.4, 2, 0, 19.2);
}

/** The Villa Riviera, 84 m: sixteen floors of pale stone under a steep roof of green copper. */
function villaRiviera(faces: FlatBuilder, outline: readonly number[], heightAt: HeightAt): void {
  const ring = ringOf(outline);
  const middle = middleOf(ring);
  const base = heightAt(middle.x, middle.y);
  const [EAVES, RIDGE] = [54, 66];
  block(faces, ring, base - 3, base + EAVES, CREAM, null);
  for (let floor = 1; floor < 16; floor++) block(faces, shrunk(ring, -0.004), base + floor * 3.35, base + floor * 3.35 + 1.5, '#a39c8c', null);
  block(faces, shrunk(ring, -0.03), base + EAVES, base + EAVES + 1.2, WHITE, null);
  const upper = shrunk(ring, 0.38);
  const lower = shrunk(ring, -0.02);
  lower.forEach((p, i) => {
    const j = (i + 1) % ring.length;
    const [q, r, s] = [lower[j]!, upper[j]!, upper[i]!];
    faces.quad([p.x, base + EAVES + 1.2, p.y], [q.x, base + EAVES + 1.2, q.y], [r.x, base + RIDGE, r.y], [s.x, base + RIDGE, s.y], COPPER);
  });
  block(faces, upper, base + RIDGE - 0.1, base + RIDGE, COPPER, '#6d9385');
  // The turret, with its own steep roof.
  turned(faces, middle.x, middle.y, base, [[5.2, EAVES], [5.2, RIDGE + 4], [5.8, RIDGE + 4.4], [3.2, RIDGE + 9.5], [1, RIDGE + 14], [0, 84]], 8, COPPER);
  turned(faces, middle.x, middle.y, base, [[5.3, RIDGE - 1], [5.3, RIDGE + 3.6]], 8, CREAM);
}

/** The Queen Mary across the harbour, 311 m long, her bow to the west: black hull, white decks, three red funnels. */
function queenMary(faces: FlatBuilder, sea: number): void {
  // The middle of her outline on the map, and the way she lies.
  const [mx, mz, wayX, wayZ] = [-154.5, 1008, -0.9196, -0.3929];
  const at = (along: number, side: number, up: number): V3 => [mx + wayX * along - wayZ * side, sea + up, mz + wayZ * along + wayX * side];
  // Metres from the middle, half the width at the water and on deck, height of the deck.
  const RIBS = [
    [-155, 0.5, 5, 21], [-146, 5, 11, 20], [-120, 13, 15.5, 18.6], [-70, 17.6, 18, 18], [20, 18, 18, 18], [70, 15.5, 17, 18.4],
    [110, 8.5, 13, 20], [138, 2.6, 7, 22.4], [156, 0, 0.6, 24.5],
  ];
  for (let i = 0; i + 1 < RIBS.length; i++) {
    const [a, b] = [RIBS[i]!, RIBS[i + 1]!];
    for (const side of [-1, 1]) {
      const rake = (r: number[], share: number) => r[0]! - (1 - share) * (r[0]! > 130 ? 9 : r[0]! < -150 ? -8 : 0);
      const p = (r: number[], share: number): V3 => at(rake(r, share), side * THREE.MathUtils.lerp(r[1]!, r[2]!, share), r[3]! * share);
      const strip = (from: number, to: number, colour: string) => faces.quad(p(a, from), p(b, from), p(b, to), p(a, to), colour);
      strip(0, 0.08, '#8f2f2a');
      strip(0.08, 0.8, '#1d2024');
      strip(0.8, 1, WHITE);
    }
    faces.quad(at(a[0]!, -a[2]!, a[3]!), at(b[0]!, -b[2]!, b[3]!), at(b[0]!, b[2]!, b[3]!), at(a[0]!, a[2]!, a[3]!), '#b99a72');
  }
  // Decks, each shorter than the one under it: from, to, half its width, bottom, top.
  const DECKS = [[-112, 92, 16, 18, 21.4], [-96, 86, 15, 21.4, 24.6], [-84, 80, 13.5, 24.6, 27.8], [66, 78, 14, 27.8, 33], [-70, 60, 7, 27.8, 30.4]];
  for (const [a, b, w, y0, y1] of DECKS as [number, number, number, number, number][]) {
    const corners = [[a, -w], [b, -w * 0.8], [b + 4, 0], [b, w * 0.8], [a, w]] as const;
    corners.forEach(([u, v], i) => {
      const [s, t] = corners[(i + 1) % corners.length]!;
      faces.quad(at(u, v, y0), at(s, t, y0), at(s, t, y1), at(u, v, y1), WHITE);
      const glass = (share: number) => y0 + (y1 - y0) * share;
      faces.quad(at(u, v * 1.01, glass(0.35)), at(s, t * 1.01, glass(0.35)), at(s, t * 1.01, glass(0.7)), at(u, v * 1.01, glass(0.7)), '#6d7d86');
    });
    const roof = corners.map(([u, v]) => at(u, v, y1));
    for (let i = 1; i < 4; i++) faces.tri(roof[0]!, roof[i]!, roof[i + 1]!, '#d8cfbd');
  }
  // Lifeboats.
  for (let u = -72; u <= 56; u += 11) for (const side of [-1, 1]) faces.box(at(u, side * 15.4, 26), Math.atan2(wayX, wayZ), [2.8, 2.2, 8.6], '#f0a24a', WHITE);
  // The funnels lean back, the first the tallest.
  for (const [u, high] of [[42, 24], [2, 22.5], [-38, 21]] as const) {
    const y = 28;
    const [LONG, WIDE, SIDES] = [6, 4.2, 12];
    const p = (i: number, h: number): V3 => at(u - h * 0.16 + Math.cos((i / SIDES) * Math.PI * 2) * LONG, Math.sin((i / SIDES) * Math.PI * 2) * WIDE, y + h);
    for (let i = 0; i < SIDES; i++) {
      faces.quad(p(i, 0), p(i + 1, 0), p(i + 1, high - 4.5), p(i, high - 4.5), '#c4452f');
      faces.quad(p(i, high - 4.5), p(i + 1, high - 4.5), p(i + 1, high), p(i, high), '#1d2024');
      faces.tri(p(i, high), p(i + 1, high), at(u - high * 0.16, 0, y + high - 0.5), '#1d2024');
    }
  }
  for (const [u, high] of [[98, 44], [-92, 42]] as const) {
    const [x, y, z] = at(u, 0, 19);
    turned(faces, x, z, y, [[0.7, 0], [0.25, high]], 6, '#c9a56a');
  }
}

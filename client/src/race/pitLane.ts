/**
 * What makes a pit lane look like one: the garages, a painted box for every team and the speed limit
 * lines. The wall between it and the lap is one of the barriers in scenery.ts. Places come from the track file (docs/tracks.md).
 */
import { roadLift, type Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';

/** Metres. */
const BOX = { length: 6.4, width: 3.2, line: 0.16 };
const GARAGE = { depth: 11, height: 5.2, door: 3.4, apron: 3, canopy: 2.4 };
/** The garages keep this far from the lap's road. */
const CLEAR = 3;
const SUITE = { floor: 3.4 };
const STEP = 3;
/** Paint lies this far above the road, so that it doesn't flicker from high up. */
const PAINT_LIFT = 0.04;

const PAINT = '#f4f3ee';
const LIMIT = '#d8a21f';
const APRON = '#6d7075';
const CONCRETE = '#c9c8c2';
const ROOF = '#e6e5df';
const DOOR = '#2b3038';
const WHITE = '#efefeb';
const GLASS = '#4a6070';
const SHIRTS = ['#d33b32', '#2e5aa8', '#f2c230', '#f4f4f0', '#2d2f33', '#3c8d4a'];
/** Plain floors on top of the garages: how high each is, and the slab over it (m). */
const FLOOR = { height: 3.3, slab: 0.35, back: 0.7 };

interface PitData {
  pitBoxes?: { from: number; spacing: number; side: number; count: number };
  pitLimit?: { from: number; to: number };
}

type Point = [x: number, y: number, z: number];

/**
 * @param colours of the teams' stands on the pit wall, and of the suites over the garages with race control. Null leaves them out.
 * @param floors plain ones to put over the garages instead of the suites
 * @param garages false for a circuit with pit buildings of its own
 */
export function buildPitLane(track: Track, colours: readonly string[] | null = null, floors = 0, garages = true): { group: THREE.Group; solids: Solid[] } {
  const group = new THREE.Group();
  group.name = 'PitLane';
  const lane = track.paths.pit;
  const { pitBoxes: boxes, pitLimit: limit } = (track.def.data ?? {}) as PitData;
  if (!lane || !boxes) return { group, solids: [] };

  const { main } = track.paths;
  /** Metres from the edge of the lap's road. */
  const besideLap = (x: number, z: number) => {
    const { s, dist } = main.project(x, z);
    return dist - main.halfAt(s);
  };
  const side = Math.sign(boxes.side);
  const half = lane.width / 2;
  const lift = roadLift('pit');
  /** `across` is metres from the middle of the lane, towards the garages. */
  const at = (s: number, across: number, up: number): Point => {
    const [x, z] = lane.pointAt(s, across * side);
    return [x, track.heightOn('pit', s, x, z) + lift + up, z];
  };

  const paint = new Faces();
  const patch = (s0: number, s1: number, a: number, b: number, colour: string, up = PAINT_LIFT) =>
    paint.quad(at(s0, a, up), at(s1, a, up), at(s1, b, up), at(s0, b, up), colour);
  /** The same along a stretch, in steps that follow the lane. */
  const band = (s0: number, s1: number, a: number, b: number, colour: string, up?: number) => {
    const steps = Math.ceil((s1 - s0) / STEP);
    for (let i = 0; i < steps; i++)
      patch(s0 + ((s1 - s0) * i) / steps, s0 + ((s1 - s0) * (i + 1)) / steps, a, b, colour, up);
  };

  const middle = Math.abs(boxes.side);
  for (let i = 0; i < boxes.count; i++) {
    const s = boxes.from + i * boxes.spacing;
    const [s0, s1] = [s - BOX.length / 2, s + BOX.length / 2];
    const [a, b] = [middle - BOX.width / 2, middle + BOX.width / 2];
    patch(s0, s1, a, a + BOX.line, PAINT);
    patch(s0, s1, b - BOX.line, b, PAINT);
    patch(s0, s0 + BOX.line, a, b, PAINT);
    // Where the nose stops.
    patch(s1 - 3 * BOX.line, s1, a, b, LIMIT);
  }
  if (limit) for (const s of [limit.from, limit.to]) patch(s - 0.4, s + 0.4, -half + 0.5, half - 0.5, LIMIT);

  const buildings = new Faces();
  const [front, back] = [half + GARAGE.apron, half + GARAGE.apron + GARAGE.depth];
  for (let i = 0; garages && i < boxes.count; i++) {
    const s = boxes.from + i * boxes.spacing;
    const [s0, s1] = [s - boxes.spacing / 2, s + boxes.spacing / 2];
    band(s0, s1, half, front, APRON, -0.02);
    const corners = [at(s0, front, 0), at(s1, front, 0), at(s1, back, 0), at(s0, back, 0)];
    if (corners.some(([x, , z]) => besideLap(x, z) < CLEAR)) continue;
    const floor = Math.min(...corners.map((c) => c[1])) - 0.6;
    const roof = Math.max(...corners.map((c) => c[1])) + GARAGE.height;
    buildings.block(corners, floor, roof, CONCRETE, ROOF);
    // Two doors a team, one for each car.
    const width = (boxes.spacing - 3) / 2;
    for (const d0 of [s0 + 1, s1 - 1 - width]) {
      const [p, q] = [at(d0, front - 0.06, 0), at(d0 + width, front - 0.06, 0)];
      buildings.quad(p, q, raise(q, GARAGE.door), raise(p, GARAGE.door), DOOR);
    }
    const eaves = [at(s0, front - GARAGE.canopy, 0), at(s1, front - GARAGE.canopy, 0), corners[1]!, corners[0]!];
    buildings.block(eaves, roof - 0.5, roof - 0.1, ROOF, ROOF);
    // Glass all round, a little back from the edge of the slabs.
    const rooms = [at(s0, front + FLOOR.back, 0), at(s1, front + FLOOR.back, 0), at(s1, back - FLOOR.back, 0), at(s0, back - FLOOR.back, 0)];
    const slab = [eaves[0]!, eaves[1]!, corners[2]!, corners[3]!];
    for (let floor = 0; floor < floors; floor++) {
      const y = roof + floor * FLOOR.height;
      buildings.block(rooms, y - 0.1, y + FLOOR.height - FLOOR.slab, GLASS, GLASS);
      buildings.block(slab, y + FLOOR.height - FLOOR.slab, y + FLOOR.height, ROOF, ROOF);
      for (const post of [corners[0]!, corners[3]!]) buildings.block(square(post, 0.45), y, y + FLOOR.height - FLOOR.slab, ROOF, ROOF);
    }
    if (colours && !floors) suite(s0, s1, roof, i);
  }

  /** One floor over a team's garages: a balcony with people on it, a glass front and a thin roof. */
  function suite(s0: number, s1: number, roof: number, i: number): void {
    const box = (a: number, b: number, u0: number, u1: number, low: number, high: number, colour: string) =>
      buildings.block([at(u0, a, 0), at(u1, a, 0), at(u1, b, 0), at(u0, b, 0)], roof + low, roof + high, colour, colour);
    const glass = front + 1.6;
    // Race control is two floors higher, at the end the cars leave by.
    const floors = i === boxes!.count - 1 ? 3 : 1;
    for (let f = 0; f < floors; f++) {
      const y = f * SUITE.floor;
      box(glass + 0.2, back, s0, s1, y, y + SUITE.floor, WHITE);
      box(glass, glass + 0.2, s0 + 0.3, s1 - 0.3, y + 0.5, y + SUITE.floor - 0.5, GLASS);
    }
    const top = floors * SUITE.floor;
    box(front - GARAGE.canopy, back + 0.4, s0, s1, top, top + 0.3, WHITE);
    // A strip in the circuit's colours along the front.
    box(front - GARAGE.canopy - 0.1, front - GARAGE.canopy, s0, s1, -0.6, 0.5, colours![i % colours!.length]!);
    for (let u = s0 + 1; u < s1 - 0.5; u += 1.1) {
      const luck = Math.abs(Math.sin(u * 12.9898)) * 43758.5453;
      if (luck % 1 > 0.6) continue;
      box(front - 1.5, front - 1.1, u, u + 0.5, 0, 1.65, SHIRTS[Math.floor(luck) % SHIRTS.length]!);
    }
  }

  /** The team's stand at the pit wall: a desk with screens under a small roof, and three people on stools. */
  function perch(s: number, i: number): void {
    const wall = -half - 0.4;
    const y = at(s, wall, 0)[1];
    const box = (a: number, b: number, u0: number, u1: number, low: number, high: number, colour: string) =>
      buildings.block([at(u0, wall + a, 0), at(u1, wall + a, 0), at(u1, wall + b, 0), at(u0, wall + b, 0)], y + low, y + high, colour, colour);
    const colour = colours![i % colours!.length]!;
    box(0, 1.4, s - 2.3, s + 2.3, -0.3, 0.35, '#3a3e43');
    box(0, 0.35, s - 2.2, s + 2.2, 0.35, 1.3, colour);
    box(0.1, 0.2, s - 2, s + 2, 1.35, 1.85, DOOR);
    for (const u of [-2.2, 2.1]) box(0.1, 0.2, s + u, s + u + 0.1, 1.3, 2.7, '#8d9297');
    box(-0.1, 1.5, s - 2.5, s + 2.5, 2.7, 2.85, colour);
    for (const u of [-1.4, 0, 1.4]) box(0.7, 1.05, s + u - 0.22, s + u + 0.22, 0.35, 1.7, SHIRTS[(i * 3 + Math.round(u)) % SHIRTS.length] ?? WHITE);
  }
  if (colours) for (let i = 0; i < boxes.count; i++) perch(boxes.from + i * boxes.spacing, i);

  const solids: Solid[] = [];
  for (const faces of [paint, buildings]) {
    const mesh = faces.mesh();
    mesh.castShadow = faces !== paint;
    group.add(mesh);
  }
  // Cameras look over the wall, but not through the garages.
  if (buildings.positions.length > 0) solids.push({ positions: new Float32Array(buildings.positions), index: null });
  return { group, solids };
}

/** The corners of a post. */
const square = ([x, y, z]: Point, half: number): Point[] =>
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + a! * half, y, z + b! * half]);

const raise = ([x, y, z]: Point, up: number): Point => [x, y + up, z];

/** Flat-coloured faces that end up as one mesh. */
class Faces {
  readonly positions: number[] = [];
  private readonly colours: number[] = [];

  quad(a: Point, b: Point, c: Point, d: Point, colour: string): void {
    this.positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    const { r, g, b: blue } = new THREE.Color(colour);
    for (let i = 0; i < 6; i++) this.colours.push(r, g, blue);
  }

  /** Walls and a top over four corners. */
  block(corners: Point[], floor: number, top: number, walls: string, cover: string): void {
    const low = corners.map(([x, , z]): Point => [x, floor, z]);
    const high = corners.map(([x, , z]): Point => [x, top, z]);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(low[i]!, low[j]!, high[j]!, high[i]!, walls);
    }
    this.quad(high[0]!, high[1]!, high[2]!, high[3]!, cover);
    this.quad(low[0]!, low[1]!, low[2]!, low[3]!, walls);
  }

  mesh(): THREE.Mesh {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 3));
    geometry.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    return mesh;
  }
}

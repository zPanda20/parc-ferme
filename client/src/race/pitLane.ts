/**
 * What makes a pit lane look like one: the wall between it and the lap, the garages, a painted box
 * for every team and the speed limit lines. Places come from the track file (docs/tracks.md).
 */
import { roadLift, type Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';

/** Metres. */
const BOX = { length: 6.4, width: 3.2, line: 0.16 };
const GARAGE = { depth: 11, height: 5.2, door: 3.4, apron: 3, canopy: 2.4 };
const WALL = { height: 1.1, thick: 0.24, past: 30 };
/** The least grass between the lane and the lap that leaves room for a wall. */
const ROOM_FOR_WALL = 0.3;
/** The garages keep this far from the lap's road. */
const CLEAR = 3;
const STEP = 3;
/** Paint lies this far above the road, so that it doesn't flicker from high up. */
const PAINT_LIFT = 0.04;

const PAINT = '#f4f3ee';
const LIMIT = '#d8a21f';
const APRON = '#6d7075';
const CONCRETE = '#c9c8c2';
const WALL_TOP = '#b8433a';
const ROOF = '#e6e5df';
const DOOR = '#2b3038';

interface PitData {
  pitBoxes?: { from: number; spacing: number; side: number; count: number };
  pitLimit?: { from: number; to: number };
}

type Point = [x: number, y: number, z: number];

export function buildPitLane(track: Track): { group: THREE.Group; solids: Solid[] } {
  const group = new THREE.Group();
  group.name = 'PitLane';
  const lane = track.paths.pit;
  const { pitBoxes: boxes, pitLimit: limit } = (track.def.data ?? {}) as PitData;
  if (!lane || !boxes) return { group, solids: [] };

  const { main } = track.paths;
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

  const last = boxes.from + boxes.spacing * (boxes.count - 1);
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
  for (let i = 0; i < boxes.count; i++) {
    const s = boxes.from + i * boxes.spacing;
    const [s0, s1] = [s - boxes.spacing / 2, s + boxes.spacing / 2];
    band(s0, s1, half, front, APRON, -0.02);
    const corners = [at(s0, front, 0), at(s1, front, 0), at(s1, back, 0), at(s0, back, 0)];
    if (corners.some(([x, , z]) => main.project(x, z).dist < main.width / 2 + CLEAR)) continue;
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
  }

  const wall = new Faces();
  const from = Math.max(STEP, boxes.from - WALL.past);
  const to = Math.min(lane.length - STEP, last + WALL.past);
  /** The middle of the strip between the lane and the lap, or null where they are too close. */
  const between = (s: number) => {
    const [x, z] = lane.pointAt(s, -half * side);
    const grass = main.project(x, z).dist - main.width / 2;
    return grass < ROOM_FOR_WALL ? null : -half - Math.min(grass / 2, 2);
  };
  for (let s = from; s + STEP <= to; s += STEP) {
    const [a, b] = [between(s), between(s + STEP)];
    if (a === null || b === null) continue;
    const t = WALL.thick / 2;
    const feet = [at(s, a - t, 0), at(s + STEP, b - t, 0), at(s + STEP, b + t, 0), at(s, a + t, 0)];
    wall.block(feet, null, null, CONCRETE, WALL_TOP);
  }

  const solids: Solid[] = [];
  for (const faces of [paint, buildings, wall]) {
    const mesh = faces.mesh();
    mesh.castShadow = faces !== paint;
    group.add(mesh);
  }
  // Cameras look over the wall, but not through the garages.
  if (buildings.positions.length > 0) solids.push({ positions: new Float32Array(buildings.positions), index: null });
  return { group, solids };
}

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

  /** Walls and a top over four corners. With no `floor` and `top` it follows the ground, as high as a pit wall. */
  block(corners: Point[], floor: number | null, top: number | null, walls: string, cover: string): void {
    const low = corners.map(([x, y, z]): Point => [x, floor ?? y - 0.5, z]);
    const high = corners.map(([x, y, z]): Point => [x, top ?? y + WALL.height, z]);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(low[i]!, low[j]!, high[j]!, high[i]!, walls);
    }
    this.quad(high[0]!, high[1]!, high[2]!, high[3]!, cover);
    if (floor !== null) this.quad(low[0]!, low[1]!, low[2]!, low[3]!, walls);
  }

  mesh(): THREE.Mesh {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 3));
    geometry.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    return mesh;
  }
}

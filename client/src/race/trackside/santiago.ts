/**
 * The Movistar Arena inside Santiago's long curve, and the building that joins it to the other side of the road, which the
 * lap runs through just after turn 10. Outlines are OpenStreetMap's. The arena follows photos: a dome of silver panels on a
 * dark green rim, and a wall of green glass that hangs in front of concrete piers. Heights are estimates, and no photo of the
 * building over the road was found: its look is ours.
 */
import type { Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { FlatBuilder, hash2, type V3 } from './build';
import type { Overpass } from './overpass';
import type { Room } from './room';

/** The middle of the arena (m). */
export const ARENA = { x: -119.2, z: -14.4 };
/** Metres from its middle to the north and south, and above the forecourt. Outside the dome it is an oval, NARROW times as deep to the east and west. */
const NARROW = 0.25;
const PIERS = { count: 40, from: 57, to: 62.5, high: 4.2, thick: 1.1 };
const GLASS = { low: 62.6, high: 65, from: 3.6, to: 11.6, panes: 80, rows: 3 };
const RIM = { inner: 52.5, foot: 53.5, top: 56, from: 13.4, to: 17 };
const DOME = { wide: 51.6, from: 16.6, rise: 22, rings: 8 };
const NEAR = 82;
/** The paved ground around it on the map of the race, from the long curve to the start straight: x, z of the corners. */
const FORECOURT = [[-168, -176], [-12, -143], [-1, 119], [-60, 122], [-160, 138], [-260, 60], [-260, -90]] as const;

/** Over the road: from west to east along x, and across it along z, all from the middle of the road there. */
export const OVER_ROAD = { x: -201.6, z: -13.9, west: -26.5, east: 26.4, half: 8.1, way: [0.99879, -0.0491] as const };
/** The cars have this much room to each side of the middle of the road, and above it (m). */
const GATE = { half: 9.2, high: 5.6 };
const HALL = { roof: 11, sill: 6.6, head: 10, pane: 2.6 };

const SILVER = ['#c3c8cc', '#cdd2d5', '#b8bec3', '#d6dadc'];
const RIB = '#eceae4';
const GREEN = '#43664a';
const GREENS = ['#7f9a5a', '#76914f'];
const PANES = ['#74918a', '#7d9a92', '#6b8880', '#88a49b'];
const MULLION = '#a9bab2';
const CONCRETE = '#cfc1b0';
const JOINT = '#c0b1a0';
const DARK = '#3c3d3c';
const PAVING = ['#cdbfae', '#cabbaa'];
const ROOF = '#a7a59e';

/** Low buildings of the arena around it: x, z of the corners. */
const ANNEXES: { corners: number[]; high: number }[] = [
  { corners: [-138.8, 62.3, -139.3, 49.1, -97.9, 47.6, -97.4, 60.8], high: 4 },
  { corners: [-145.4, -82.2, -146.2, -96.1, -104.9, -98, -104.1, -84.2], high: 4 },
  { corners: [-63.1, -12.9, -55.1, -13.2, -52.9, 33.5, -60.9, 33.7], high: 5 },
  { corners: [-63.6, -29.1, -64.9, -59.3, -57.4, -59.6, -56.1, -29.6], high: 5 },
  // The wing towards the parade ground.
  { corners: [-67, -29.5, -43.8, -30, -43, -13.9, -66.5, -12.7], high: 6 },
];

/** The arena and the building over the road. The part over the cars is on its own, so that they show through it from above. */
export function movistarArena(track: Track, room: Room): Overpass {
  const faces = new FlatBuilder();
  const span = new FlatBuilder();
  const base = track.heightAt(ARENA.x, ARENA.z) + 0.3;
  /** `turn` in shares of a full circle. */
  const at = (turn: number, radius: number, up: number): V3 => {
    const a = turn * 2 * Math.PI;
    const across = Math.min(radius, DOME.wide) + Math.max(0, radius - DOME.wide) * NARROW;
    return [ARENA.x + Math.cos(a) * across, base + up, ARENA.z - Math.sin(a) * radius];
  };
  /** A band all round, from one circle to another. */
  const band = (count: number, [r0, y0]: [number, number], [r1, y1]: [number, number], colour: (i: number) => string) => {
    for (let i = 0; i < count; i++) faces.quad(at(i / count, r0, y0), at((i + 1) / count, r0, y0), at((i + 1) / count, r1, y1), at(i / count, r1, y1), colour(i));
  };

  // The forecourt, as far as the walls of the track let it.
  const paving = new FlatBuilder();
  const spokes = 144;
  const inside = (x: number, z: number) =>
    FORECOURT.every(([ax, az], i) => {
      const [bx, bz] = FORECOURT[(i + 1) % FORECOURT.length]!;
      return (bx - ax) * (z - az) - (bz - az) * (x - ax) > 0;
    });
  const reach = Array.from({ length: spokes }, (_, i) => {
    let r = PIERS.from;
    for (; ; r += 0.25) {
      const [x, , z] = at(i / spokes, r + 0.25, 0);
      if (!inside(x, z) || !room.free(x, z, 0.5)) return r;
    }
  });
  const floor = (i: number, r: number): V3 => {
    const [x, , z] = at(i / spokes, r, 0);
    return [x, track.heightAt(x, z) + 0.15, z];
  };
  for (let i = 0; i < spokes; i++) {
    const j = (i + 1) % spokes;
    paving.quad(floor(i, PIERS.from - 1), floor(i, reach[i]!), floor(j, reach[j]!), floor(j, PIERS.from - 1), PAVING[(i >> 1) % 2]!);
  }

  // The doors, in the shade behind the piers.
  band(PIERS.count, [PIERS.from, -1.5], [PIERS.from, PIERS.high], (i) => (i % 2 ? DARK : JOINT));
  for (let i = 0; i < PIERS.count; i++) {
    const turn = (i + 0.5) / PIERS.count;
    const [x, y, z] = at(turn, (PIERS.from + PIERS.to) / 2, -1.5);
    faces.box([x, y, z], turn * 2 * Math.PI, [PIERS.to - PIERS.from, PIERS.high + 1.5, PIERS.thick], CONCRETE);
  }
  band(spokes, [PIERS.from, PIERS.high], [GLASS.low + 0.1, PIERS.high], () => JOINT);

  // The glass leans outwards, in panes with a thin frame.
  for (let row = 0; row < GLASS.rows; row++) {
    const edge = (share: number): [number, number] => [GLASS.low + (GLASS.high - GLASS.low) * share, GLASS.from + (GLASS.to - GLASS.from) * share];
    const [low, high] = [edge(row / GLASS.rows), edge((row + 0.965) / GLASS.rows)];
    band(GLASS.panes, low, high, (i) => PANES[Math.floor(hash2(i, row) * PANES.length)]!);
    band(GLASS.panes, high, edge((row + 1) / GLASS.rows), () => MULLION);
  }
  for (let i = 0; i < GLASS.panes; i++) {
    const [a, b] = [(i - 0.02) / GLASS.panes, (i + 0.02) / GLASS.panes];
    faces.quad(at(a, GLASS.low + 0.06, GLASS.from), at(b, GLASS.low + 0.06, GLASS.from), at(b, GLASS.high + 0.06, GLASS.to), at(a, GLASS.high + 0.06, GLASS.to), MULLION);
  }

  // The low roof behind it, then the rim that the dome sits in.
  band(spokes, [GLASS.high, GLASS.to], [RIM.foot, RIM.from], (i) => GREENS[i % 2]!);
  band(spokes, [RIM.foot, RIM.from], [RIM.top, RIM.to], () => GREEN);
  band(spokes, [RIM.top, RIM.to], [RIM.inner - 1.5, RIM.to - 0.2], () => GREEN);

  // The dome: rings of triangles, six more in each than in the one above it, with ribs along their edges.
  const round = (DOME.wide ** 2 + DOME.rise ** 2) / (2 * DOME.rise);
  const steepest = Math.asin(DOME.wide / round);
  const joint = (ring: number, k: number, out = 0): V3 => {
    const tilt = (ring / DOME.rings) * steepest;
    return at(ring ? k / (6 * ring) : 0, Math.sin(tilt) * (round + out), DOME.from + DOME.rise - round + Math.cos(tilt) * (round + out));
  };
  const rib = (r0: number, k0: number, r1: number, k1: number) => {
    const [a, b] = [new THREE.Vector3(...joint(r0, k0, 0.14)), new THREE.Vector3(...joint(r1, k1, 0.14))];
    const up = new THREE.Vector3((a.x + b.x) / 2 - ARENA.x, (a.y + b.y) / 2 - (base + DOME.from + DOME.rise - round), (a.z + b.z) / 2 - ARENA.z);
    const side = b.clone().sub(a).cross(up).setLength(0.17);
    const v = (p: THREE.Vector3, sign: number): V3 => [p.x + side.x * sign, p.y + side.y * sign, p.z + side.z * sign];
    faces.quad(v(a, 1), v(b, 1), v(b, -1), v(a, -1), RIB);
  };
  for (let ring = 1; ring <= DOME.rings; ring++)
    for (let sector = 0; sector < 6; sector++)
      for (let i = 0; i < ring; i++) {
        const [k, above] = [sector * ring + i, sector * (ring - 1) + i];
        const tint = (which: number) => SILVER[Math.floor(hash2(ring * 100 + k, which) * SILVER.length)]!;
        faces.tri(joint(ring, k), joint(ring, k + 1), joint(ring - 1, above), tint(1));
        if (i < ring - 1) faces.tri(joint(ring, k + 1), joint(ring - 1, above + 1), joint(ring - 1, above), tint(2));
        rib(ring, k, ring, k + 1);
        rib(ring, k, ring - 1, above);
        if (i < ring - 1) rib(ring, k + 1, ring - 1, above);
        else rib(ring, k + 1, ring - 1, above);
      }
  const cap = 2.6;
  for (let i = 0; i < 12; i++) faces.tri(at(i / 12, cap, DOME.from + DOME.rise + 0.5), at((i + 1) / 12, cap, DOME.from + DOME.rise + 0.5), at(0, 0, DOME.from + DOME.rise + 1), ROOF);

  // The low buildings around it.
  const block = (corners: number[], high: number) => {
    const points = Array.from({ length: corners.length / 2 }, (_, i) => [corners[2 * i]!, corners[2 * i + 1]!] as const);
    const grounds = points.map(([x, z]) => track.heightAt(x, z));
    const [low, top] = [Math.min(...grounds) - 1, Math.max(...grounds) + high];
    const up = (i: number, y: number): V3 => [points[i % 4]![0], y, points[i % 4]![1]];
    for (let i = 0; i < 4; i++) faces.quad(up(i, low), up(i + 1, low), up(i + 1, top), up(i, top), i % 2 ? CONCRETE : JOINT);
    faces.quad(up(0, top), up(1, top), up(2, top), up(3, top), ROOF);
  };
  for (const { corners, high } of ANNEXES) block(corners, high);

  // The building over the road: a block on each side of it, and the hall that spans it.
  const { x: mx, z: mz, west, east, half, way } = OVER_ROAD;
  const ground = track.heightAt(mx, mz);
  const place = (u: number, v: number, y: number): V3 => [mx + u * way[0] - v * way[1], ground + y, mz + u * way[1] + v * way[0]];
  const hall = (into: FlatBuilder, u0: number, u1: number, low: number) => {
    for (const side of [-1, 1]) {
      const face = (a: number, b: number, y0: number, y1: number, out: number, colour: string) =>
        into.quad(place(a, side * (half + out), y0), place(b, side * (half + out), y0), place(b, side * (half + out), y1), place(a, side * (half + out), y1), colour);
      face(u0, u1, low, HALL.roof, 0, CONCRETE);
      const count = Math.max(1, Math.round((u1 - u0) / HALL.pane));
      for (let i = 0; i < count; i++) {
        const [a, b] = [u0 + ((u1 - u0) * (i + 0.06)) / count, u0 + ((u1 - u0) * (i + 0.94)) / count];
        face(a, b, HALL.sill, HALL.head, 0.08, PANES[Math.floor(hash2(i, side + 7) * PANES.length)]!);
      }
      into.wall(place(u0, side * half, HALL.roof), place(u1, side * half, HALL.roof), 0.7, 0.5, JOINT);
    }
    into.quad(place(u0, -half, HALL.roof), place(u0, half, HALL.roof), place(u1, half, HALL.roof), place(u1, -half, HALL.roof), ROOF);
  };
  hall(span, -GATE.half, GATE.half, GATE.high);
  span.quad(place(-GATE.half, -half, GATE.high), place(GATE.half, -half, GATE.high), place(GATE.half, half, GATE.high), place(-GATE.half, half, GATE.high), JOINT);
  for (const [u0, u1] of [[west, -GATE.half], [GATE.half, east]] as const) {
    hall(faces, u0, u1, -1.5);
    for (const u of [u0, u1]) faces.quad(place(u, -half, -1.5), place(u, half, -1.5), place(u, half, HALL.roof), place(u, -half, HALL.roof), JOINT);
  }

  for (let r = 0; r < NEAR; r += 12) for (let i = 0; i < 24; i++) room.take(at(i / 24, r, 0)[0], at(i / 24, r, 0)[2], 12);
  for (let u = west; u <= east; u += 6) room.take(place(u, 0, 0)[0], place(u, 0, 0)[2], half + 3);

  const mesh = (from: FlatBuilder, name: string) => {
    const made = new THREE.Mesh(from.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }));
    made.name = name;
    made.castShadow = made.receiveShadow = true;
    return made;
  };
  const over = mesh(span, 'Hall over the road');
  const arena = mesh(faces, 'Movistar Arena');
  const forecourt = mesh(paving, 'Arena forecourt');
  forecourt.castShadow = false; // Flat on the ground, it would only shade itself in ripples.
  return {
    over: [over],
    covers: (x, z) => {
      const [dx, dz] = [x - mx, z - mz];
      return Math.abs(dx * way[0] + dz * way[1]) < GATE.half && Math.abs(dz * way[0] - dx * way[1]) < half + 4;
    },
    meshes: [arena, forecourt],
    solids: [over, arena].map(({ geometry }) => ({ positions: geometry.attributes.position!.array, index: null })),
  };
}

/**
 * The terminal of Berlin Tempelhof, 1.2 km long on an arc around the apron, and the radar tower beside it. Outlines are
 * OpenStreetMap's, heights from the city's height model of 2022 (docs/tracks.md), looks from photos.
 */
import * as THREE from 'three';
import { FlatBuilder, hash2, type V3 } from './build';

/** Metres east and north on the map of tracks/source to the track's own metres. Both ways round start on the same line. */
export const place = (east: number, north: number): [x: number, z: number] => [east + 476.8, 230.7 - north];

const LIMESTONE = '#ddd2bd';
const SHADED = '#cabfa9';
const COPING = '#b3a995';
const ROOF = ['#5f6467', '#666b6e'];
const SKYLIGHT = '#8fa3a6';
const DOORS = ['#dbe5e1', '#c9d7d3'];
const FRAME = '#8d9b9a';
const SOFFIT = '#93a19b';
const GLASS = '#3d4a50';
const HEAD_ROOF = '#a8a294';

/** The middle of the arc, and the angles between which the hangars stand, counterclockwise from east. */
const MIDDLE = [-30.6, -59.7] as const;
const HANGARS = [75.7, 182.3] as const;
/** Between these the roof is open below, for the planes that stood at the gates. */
const GATES = [113.8, 150.5] as const;
/** How far from the middle the parts of the hangars are, and how high (m). */
const LIP = { r: 593.5, low: 13, high: 15.4 };
const WINDOWS = { r: 598, foot: 15.4, back: 602, top: 21 };
const RIDGE = { r: 640, y: 24.6 };
const OFFICES = { r: 655, y: 28.6 };
const DOOR_R = 600;
const GATE_R = 634;
const STAIRS = [81.0, 87.6, 94.2, 101.0, 107.9, 115.0, 121.9, 141.3, 148.2, 155.3, 162.1, 169.0, 175.5];
/** Two degrees are 21 m of roof. */
const STEP = 2;

const at = (r: number, degrees: number, y: number): V3 => {
  const a = (degrees * Math.PI) / 180;
  const [x, z] = place(MIDDLE[0] + r * Math.cos(a), MIDDLE[1] + r * Math.sin(a));
  return [x, y, z];
};

export function terminal(faces: FlatBuilder): void {
  /** A strip along the arc, from one height and distance to another. */
  const strip = (from: number, to: number, [r0, y0]: readonly [number, number], [r1, y1]: readonly [number, number], colour: (k: number) => string, step = STEP) => {
    const count = Math.round((to - from) / step);
    for (let k = 0; k < count; k++) {
      const [a, b] = [from + ((to - from) * k) / count, from + ((to - from) * (k + 1)) / count];
      faces.quad(at(r0, a, y0), at(r0, b, y0), at(r1, b, y1), at(r1, a, y1), colour(k));
    }
  };
  /** A block between two angles, straight from one to the other. */
  const block = (r0: number, r1: number, a: number, b: number, low: number, high: number, wall: string, top = COPING) => {
    const ring = [[r0, a], [r0, b], [r1, b], [r1, a]] as const;
    ring.forEach(([r, d], i) => {
      const [q, e] = ring[(i + 1) % 4]!;
      faces.quad(at(r, d, low), at(q, e, low), at(q, e, high), at(r, d, high), wall);
    });
    const [p, q, s, t] = ring.map(([r, d]) => at(r, d, high)) as [V3, V3, V3, V3];
    faces.quad(p, q, s, t, top);
  };
  /** Rows of tall windows on a wall between two points, a little proud of it. */
  const windows = ([r0, a0]: readonly [number, number], [r1, a1]: readonly [number, number], out: readonly [r: number, degrees: number], pitch: number, rows: readonly (readonly [low: number, high: number])[], wide = 1.5) => {
    const [p, q] = [at(r0 + out[0], a0 + out[1], 0), at(r1 + out[0], a1 + out[1], 0)];
    const long = Math.hypot(q[0] - p[0], q[2] - p[2]);
    const [dx, dz] = [(q[0] - p[0]) / long, (q[2] - p[2]) / long];
    const count = Math.floor((long - 2) / pitch);
    for (let i = 0; i < count; i++) {
      const u = long / 2 + (i - (count - 1) / 2) * pitch;
      const [x0, x1] = [u - wide / 2, u + wide / 2];
      for (const [low, high] of rows)
        faces.quad([p[0] + dx * x0, low, p[2] + dz * x0], [p[0] + dx * x1, low, p[2] + dz * x1], [p[0] + dx * x1, high, p[2] + dz * x1], [p[0] + dx * x0, high, p[2] + dz * x0], GLASS);
    }
  };
  const [from, to] = HANGARS;
  const plain = (colour: string) => () => colour;
  strip(from, to, [LIP.r, LIP.low], [LIP.r, LIP.high], plain(LIMESTONE));
  strip(from, to, [LIP.r, LIP.high], [WINDOWS.r, WINDOWS.foot], plain(COPING));
  // A band of skylights over the doors, then the long roof, a shade for each bay.
  strip(from, to, [WINDOWS.r, WINDOWS.foot], [WINDOWS.back, WINDOWS.top], (k) => (k % 2 ? SKYLIGHT : '#7f9498'));
  strip(from, to, [WINDOWS.back, WINDOWS.top], [RIDGE.r, RIDGE.y], (k) => ROOF[k % 2]!);
  strip(from, to, [LIP.r, LIP.low], [GATE_R, LIP.low + 0.6], plain(SOFFIT));
  strip(from, to, [RIDGE.r, RIDGE.y], [RIDGE.r, OFFICES.y], plain(LIMESTONE));
  strip(from, to, [RIDGE.r, OFFICES.y], [OFFICES.r, OFFICES.y], plain(COPING));
  strip(from, to, [OFFICES.r, -1.2], [OFFICES.r, OFFICES.y], plain(LIMESTONE));
  strip(from, to, [OFFICES.r, 6], [OFFICES.r + 8, 6], plain(COPING));
  strip(from, to, [OFFICES.r + 8, -1.2], [OFFICES.r + 8, 6], plain(SHADED));
  for (let a = from; a < to - 1; a += STEP) windows([OFFICES.r, a], [OFFICES.r, a + STEP], [0.12, 0], 5.4, [[8, 15], [17.5, 21], [23, 26]], 2);

  // The hangars' doors are tall panels of pale glass between posts. At the gates the wall stands far back in the shade.
  for (const [a, b] of [[from, GATES[0]], [GATES[1], to]] as const) {
    strip(a, b, [DOOR_R, -0.5], [DOOR_R, LIP.low + 0.4], (k) => DOORS[k % 2]!, 0.5);
    strip(a, b, [DOOR_R - 0.15, 8.6], [DOOR_R - 0.15, 9.1], plain(FRAME));
    for (let d = a; d < b; d += 4) block(DOOR_R - 1.2, DOOR_R + 0.6, d - 0.06, d + 0.06, -0.5, LIP.low + 0.3, LIMESTONE);
  }
  strip(...GATES, [GATE_R, -0.5], [GATE_R, LIP.low + 0.6], (k) => (k % 4 ? GLASS : LIMESTONE), 0.5);
  for (const d of GATES) block(LIP.r + 2, GATE_R, d - 0.05, d + 0.05, -0.5, LIP.low + 0.2, LIMESTONE);

  for (const d of STAIRS) {
    block(641, 664, d - 0.62, d + 0.62, -1.2, 31, LIMESTONE);
    windows([664, d - 0.62], [664, d + 0.62], [0.15, 0], 3.4, [[6, 26]], 1);
    windows([641, d - 0.62], [641, d + 0.62], [-0.15, 0], 3.4, [[27, 29.4]], 1);
  }
  // A block at each end closes the row. Its long side is full of windows.
  for (const [a, b, out] of [[74.3, 75.75, -0.02], [182.25, 183.6, 0.02]] as const) {
    block(591, 664, a, b, -1.2, 31, LIMESTONE);
    const side = out < 0 ? a : b;
    windows([592, side], [663, side], [0, out], 4.3, [[2.5, 7], [9, 13.5], [15.5, 20], [22, 26]], 1.7);
    windows([591, a], [591, b], [-0.15, 0], 4.3, [[2.5, 7], [9, 13.5], [15.5, 20], [22, 26]], 1.7);
  }

  // The head building over the main hall, its cross wing, and the low wings of the courtyards.
  block(632, 751, 128.4, 135.9, -3, 37, LIMESTONE, HEAD_ROOF);
  block(664, 746, 130.6, 133.7, 37, 39.5, SHADED, ROOF[0]);
  block(750, 776, 125.3, 139, -3, 36.5, LIMESTONE, HEAD_ROOF);
  for (const [a, b] of [[124.3, 126.5], [137.8, 140]] as const) block(655, 759, a, b, -3, 15, LIMESTONE, HEAD_ROOF);
  const floors = [[4, 9], [12, 18], [21, 24], [27, 30]] as const;
  windows([632, 128.4], [632, 135.9], [-0.15, 0], 5, [[27, 34]], 2.2);
  windows([776, 125.3], [776, 139], [0.15, 0], 5, floors, 2);
  windows([750, 125.3], [750, 139], [-0.15, 0], 5, floors, 2);
  for (const [d, out] of [[128.4, -0.02], [135.9, 0.02]] as const) windows([664, d], [750, d], [0, out], 5, floors, 2);
}

const SLABS = ['#a19a8d', '#a59e91', '#9c9588', '#a39b8c', '#999286'];
const TAXI = '#b9a05a';

/** The concrete of the apron, laid in fields along the arc, with yellow lines for the planes. `inside` is where it lies. */
export function slabs(floor: FlatBuilder, lines: FlatBuilder, inside: (x: number, z: number) => boolean): void {
  const [DEEP, WIDE] = [22, 3];
  for (let i = 0; i < 24; i++)
    for (let a = 74; a < 186; a += WIDE) {
      const [r0, r1] = [590 - (i + 1) * DEEP, 590 - i * DEEP];
      const corners = [at(r0, a, -0.02), at(r1, a, -0.02), at(r1, a + WIDE, -0.02), at(r0, a + WIDE, -0.02)] as const;
      if (corners.every(([x, , z]) => inside(x, z))) floor.quad(...corners, SLABS[Math.floor(hash2(i, a) * SLABS.length)]!);
    }
  for (const r of [566, 470])
    for (let a = 77; a < 181; a += 1.5) {
      const corners = [at(r, a, -0.01), at(r + 0.3, a, -0.01), at(r + 0.3, a + 1.5, -0.01), at(r, a + 1.5, -0.01)] as const;
      if (corners.every(([x, , z]) => inside(x, z))) lines.quad(...corners, TAXI);
    }
}

/** Round, from [distance from its middle, height] to the next. */
function round(faces: FlatBuilder, [cx, cz]: readonly [number, number], profile: readonly (readonly [r: number, y: number, colour: string])[], sides = 16): void {
  const point = (k: number, r: number, y: number): V3 => [cx + Math.cos((k / sides) * 2 * Math.PI) * r, y, cz + Math.sin((k / sides) * 2 * Math.PI) * r];
  profile.slice(1).forEach(([r1, y1, colour], i) => {
    const [r0, y0] = profile[i]!;
    for (let k = 0; k < sides; k++) {
      const shade = new THREE.Color(colour).offsetHSL(0, 0, (hash2(k, i) - 0.5) * 0.015);
      faces.quad(point(k + 1, r0, y0), point(k, r0, y0), point(k, r1, y1), point(k + 1, r1, y1), shade);
    }
  });
}

/** 72 m high: a ring of tall white slabs, a round deck on top of them, and the white ball of the radar. */
export function radarTower(faces: FlatBuilder): void {
  const middle = place(154.6, 516);
  const [cx, cz] = middle;
  const [white, pale, dark] = ['#eeeeea', '#d9dad6', '#56626a'];
  round(faces, middle, [[2.6, -1.2, dark], [2.6, 49, '#8c9598']], 8);
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * 2 * Math.PI;
    faces.box([cx + Math.cos(a) * 4.7, -1.2, cz + Math.sin(a) * 4.7], -a, [2.6, 50.2, 1.5], white);
  }
  for (const y of [12, 24, 36]) round(faces, middle, [[5.4, y, pale], [5.4, y + 0.8, pale]], 8);
  round(faces, middle, [[5.6, 48, white], [8.6, 50.4, pale], [8.6, 52, white], [8, 52, white], [8, 54.2, dark], [8.6, 54.2, white], [8.6, 55.4, white], [5.4, 55.6, pale], [5.4, 57.8, white]]);
  // The ball.
  const [R, y] = [7.2, 64.4];
  const ball = Array.from({ length: 9 }, (_, i) => {
    const a = -1.12 + ((Math.PI / 2 + 1.12) * i) / 8;
    return [Math.cos(a) * R, y + Math.sin(a) * R, i % 2 ? white : '#f6f6f3'] as const;
  });
  round(faces, middle, ball);
}

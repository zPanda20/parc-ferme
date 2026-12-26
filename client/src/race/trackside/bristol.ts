/**
 * Bristol: a bowl of seats that closes the track in all the way round, suites on top of it, and a ring of screens that
 * hangs over the infield from four towers. The seats, roofs, towers and ring have their places, slopes and heights from
 * the laser survey of 2016. The infield follows the aerial photo of 2025, and colours are after Luke's pictures.
 * Places along the bowl are metres from the start line and metres out from the middle of the road.
 */
import type { Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import bristol from '../../../../tracks/grounds/bristol-oval.json';
import type { GroundShape } from '../ground';
import { inside } from './apron';
import { NAMES } from './boardNames';
import { hash2, Site, type V3 } from './build';
import type { Kit, Speedway, Stand } from './speedways';
import { GLASS } from './stands';

const LAP = 842;
/** From the middle of the road to the front row, and from there back per metre up. */
const FIRST_ROW = 8.3;
const RAKE = 0.565;
/** The front row is this high above the foot of the wall (m). */
const FRONT = 1.3;
const WHITE = '#eceeee';
const PANEL = '#d5d8d9';
const DARK = '#2b2d31';
const RED = '#c0262d';
const STEEL = '#7d8287';
const TARMAC = '#8b8d8e';
const ASPHALT = '#5b5e62';
const CONCRETE = '#aaa69b';

const seats = { rake: RAKE, builtIn: true };
/** The lower rows and the red ones above them, on the back straight. */
const [LOWER, UPPER] = [39, 21];

const STANDS: readonly Stand[] = [
  { ...seats, from: 752 - LAP, to: 83.5, depth: 53 },
  { ...seats, from: 83.7, to: 139.5, depth: 49 },
  { ...seats, from: 139.7, to: 270, depth: 57 },
  { from: 143, to: 267, depth: 14, rake: 0.5, back: [60.5, 44.8], builtIn: true },
  { ...seats, from: 270.2, to: 499.5, depth: LOWER },
  { ...seats, from: 270.2, to: 499.5, depth: UPPER, back: [LOWER, FRONT + LOWER * RAKE], seats: '#b8483f' },
  { ...seats, from: 499.7, to: 751.8, depth: [[502, 47], [530, 43], [565, 40], [690, 40.5], [730, 43], [748, 48]] },
];

/** A height in metres over the start line, or the `row` at the top of the seats, or the `ground` there. */
type Height = number | 'row' | 'ground';
/** An outline of what stands on top of the seats, from the last row up and over to the ground behind: how far behind that row, how high, and the colour of the wall or roof from the point before. */
type Outline = readonly (readonly [back: number, y: Height, colour: string | null])[];

/** The walk behind the last row, and rows of suites over it whose fronts hang forward. */
function suites(roof: number, floors: number, deep: number): Outline {
  const FLOOR = 4.4;
  const foot = roof - 2 - floors * FLOOR;
  const glass = Array.from({ length: floors }, (_, k): Outline => {
    const y = foot + k * FLOOR;
    const front = 3.4 - k * 0.7;
    return [[front, y, WHITE], [front, y + 1.1, WHITE], [front, y + 3.9, GLASS], [front, y + FLOOR, WHITE]];
  }).flat();
  return [
    [0, 'row', null],
    [6, 'row', '#9a9da0'],
    [6, foot, '#4a3537'],
    ...glass,
    [1, roof - 2, WHITE],
    [1, roof - 1, RED],
    [1, roof, WHITE],
    [deep, roof, '#f3f4f4'],
    ...behind(deep, roof),
  ];
}

/** The outside: white panels with a strip of glass, the walks behind the stands, and the open steel at the foot. */
function behind(deep: number, roof: number): Outline {
  return [
    [deep, roof - 4, WHITE],
    [deep, roof - 7, GLASS],
    [deep, roof - 13, PANEL],
    [deep, roof - 17, DARK],
    [deep, roof - 20, PANEL],
    [deep, roof - 24, DARK],
    [deep, roof - 27, PANEL],
    [deep, 'ground', '#8f9497'],
  ];
}

const TOPS: readonly { from: number; to: number; outline: Outline }[] = [
  { from: 752 - LAP, to: 83.6, outline: suites(52, 2, 19) },
  { from: 83.6, to: 139.6, outline: suites(47, 2, 20) },
  // The second deck of seats stands on one row of suites.
  {
    from: 139.6,
    to: 270,
    outline: [
      [0, 'row', null],
      [4, 'row', '#9a9da0'],
      [4, 45, RED],
      [1.8, 45, WHITE],
      [1.8, 49.6, GLASS],
      [1.8, 51.4, RED],
      [3.4, 51.4, WHITE],
      [18, 58, null],
      [18, 59.4, RED],
      ...behind(18, 58),
    ],
  },
  { from: 270, to: 499.6, outline: suites(61, 3, 17) },
  { from: 499.6, to: 752, outline: suites(42, 1, 14) },
];

export const BRISTOL: Speedway = {
  grounds: bristol,
  stands: STANDS,
  seats: '#aeb3b6',
  front: '#e8eaeb',
  towers: [],
  lots: [
    // Paved outside, and full of cars.
    { from: 0, to: LAP, side: 1, near: 62, far: 118, ground: TARMAC, piece: 24 },
    { from: 300, to: 540, side: 1, near: 110, far: 230, what: 'cars', full: 0.75, ground: TARMAC, piece: 24 },
    { from: 175, to: 265, side: 1, near: 95, far: 160, what: 'cars', full: 0.6, ground: TARMAC, piece: 24 },
    { from: 700 - LAP, to: 100, side: 1, near: 126, far: 260, what: 'cars', full: 0.7, ground: TARMAC, piece: 24 },
    { from: 540, to: 690, side: 1, near: 130, far: 230, what: 'campers', full: 0.7 },
    // The teams' lorries side by side on the infield, and their cars and vans.
    { from: 775 - LAP, to: 70, side: -1, near: 24, far: 48, what: 'trucks', full: 0.95 },
    { from: 345, to: 485, side: -1, near: 24, far: 48, what: 'trucks', full: 0.95 },
    { from: 775 - LAP, to: 70, side: -1, near: 50, far: 76, what: 'cars', full: 0.4 },
  ],
  lane: TARMAC,
  along: 0.4,
  // The bowl hides it from every camera beside the track.
  plainOutside: true,
  landmarks,
  ground,
};

/** The middle of the infield, where the ring hangs, and the way the straights run. `u` is along them and `v` away from the start line. */
const MIDDLE = { x: -70.8, z: 47.1, dirX: 0.497, dirZ: 0.868 };
/** The part of the infield where people park (m from the middle). */
const PARKED = { u: 84, v: 45 };
/** The infield is level, and this high (m). The track's own heights only hold near the road. */
const LEVEL = -1.6;

/** The infield is asphalt with concrete around it, and there is grass only outside. */
function ground(track: Track, grass: THREE.Color): GroundShape {
  const { main } = track.paths;
  const ring = Array.from({ length: 120 }, (_, i) => main.pointAt((i * main.length) / 120, -8));
  const [x0, z0, x1, z1] = track.bounds();
  const MARGIN = 280;
  const [asphalt, concrete] = [new THREE.Color(ASPHALT), new THREE.Color(CONCRETE)];
  return {
    bounds: [x0 - MARGIN, z0 - MARGIN, x1 + MARGIN, z1 + MARGIN],
    heightAt: (x, z) => {
      const y = track.heightAt(x, z);
      return inside(ring, x, z) ? THREE.MathUtils.lerp(y, LEVEL, THREE.MathUtils.smoothstep(main.project(x, z).dist, 18, 36)) : y;
    },
    // Under the lowest of what lies around.
    plain: -5,
    fineAt: (x, z) => inside(ring, x, z),
    colourAt: (x, z, grain, out) => {
      const { dist: away, lateral } = main.project(x, z);
      // Paved under the stands, too.
      if (lateral > 0) return out.copy(away < 80 ? concrete : grass).multiplyScalar(0.95 + grain * 0.1);
      const [dx, dz] = [x - MIDDLE.x, z - MIDDLE.z];
      const u = dx * MIDDLE.dirX + dz * MIDDLE.dirZ;
      const v = dz * MIDDLE.dirX - dx * MIDDLE.dirZ;
      const parked = Math.abs(u) < PARKED.u && Math.abs(v) < PARKED.v;
      // On the back straight there is asphalt all the way in to the white line.
      return out.copy(parked || away < (v > 0 ? 18 : 14) ? asphalt : concrete).multiplyScalar(0.96 + grain * 0.08);
    },
  };
}

function landmarks(kit: Kit): void {
  for (const top of TOPS) crown(kit, top);
  sponsors(kit);
  const site = new Site(MIDDLE, kit.steel, kit.heightAt);
  infield(kit, site);
  screens(kit, site);
  hills(kit);
}

/** How far the last row is from the middle of the road at `s`, and how high. */
function lastRow({ track, heightAt }: Kit, s: number): { out: number; y: number } {
  const { main } = track.paths;
  const at = s > 752 ? s - LAP : s;
  const near = STANDS.filter((stand) => !stand.back || stand.seats);
  const far = ({ from, to }: Stand) => Math.max(from - at, at - to, 0);
  // Between two stands, the one that is nearest. On the back straight the red rows are the last.
  const stand = near.reduce((best, each) => (far(each) < far(best) || (far(each) === far(best) && each.back) ? each : best));
  const depth = (stand.back?.[0] ?? 0) + depthOf(stand, at);
  return { out: FIRST_ROW + depth, y: heightAt(...main.pointAt(main.wrap(s), 6.6)) + FRONT + depth * RAKE };
}

function depthOf({ depth }: Stand, s: number): number {
  if (typeof depth === 'number') return depth;
  const next = depth.findIndex(([at]) => at >= s);
  if (next <= 0) return depth.at(next < 0 ? -1 : 0)![1];
  const [[s0, d0], [s1, d1]] = [depth[next - 1]!, depth[next]!];
  return THREE.MathUtils.mapLinear(s, s0, s1, d0, d1);
}

/** What stands on top of the seats, as one outline drawn along the bowl. */
function crown(kit: Kit, { from, to, outline }: (typeof TOPS)[number]): void {
  const { track, steel, room, heightAt } = kit;
  const { main } = track.paths;
  const count = Math.round((to - from) / 9);
  const slices = Array.from({ length: count + 1 }, (_, i) => {
    const s = from + ((to - from) * i) / count;
    const { out, y: row } = lastRow(kit, s);
    return outline.map(([back, height]): V3 => {
      const [x, z] = main.pointAt(main.wrap(s), out + back);
      return [x, height === 'row' ? row : height === 'ground' ? heightAt(x, z) - 1 : height, z];
    });
  });
  slices.forEach((a, i) => {
    const deep = outline.at(-1)![0];
    for (let back = 4; back < deep + 4; back += 6) room.take(...main.pointAt(main.wrap(from + ((to - from) * i) / count), lastRow(kit, from).out + back), 6);
    const b = slices[i + 1];
    if (!b) return;
    outline.forEach(([, , colour], k) => {
      if (colour) steel.quad(b[k - 1]!, a[k - 1]!, a[k]!, b[k]!, colour);
    });
    // Red posts along the walk behind the last row, and lamps on the roof.
    const [walk, soffit] = [a[0]!, a[3]!];
    const post = a[1]!.map((v, axis) => v + (walk[axis]! - v) * 0.5) as V3;
    if (soffit[1] - walk[1] > 2) steel.wall(post, [post[0] + 0.4, post[1], post[2]], soffit[1] - walk[1], 0.4, RED);
    if (i % 3 === 1) {
      const edge = a.reduce((high, p) => (p[1] > high[1] + 0.01 ? p : high));
      steel.wall(edge, [edge[0] + 0.25, edge[1], edge[2]], 7, 0.25, '#c9cdd0');
      steel.wall([edge[0] - 1.1, edge[1] + 6.6, edge[2]], [edge[0] + 1.1, edge[1] + 6.6, edge[2]], 1.1, 0.6, '#f1f4f6');
    }
  });
  // Closed at both ends, where the next part is lower.
  const { steel: faces } = kit;
  for (const end of [slices[0]!, slices.at(-1)!]) {
    const foot: V3 = [end[0]![0], end.at(-1)![1], end[0]![2]];
    const ring = [...end, foot];
    const flat = ring.map(([x, y, z]) => new THREE.Vector2(Math.hypot(x - foot[0], z - foot[2]), y));
    for (const [p, q, r] of THREE.ShapeUtils.triangulateShape(flat, []) as V3[]) faces.tri(ring[p]!, ring[q]!, ring[r]!, PANEL);
  }
  // Stairs and lifts up the outside.
  for (let s = from + 24; s < to - 10; s += 52) {
    const at = main.wrap(s);
    const back = lastRow(kit, s).out + outline.at(-1)![0];
    const [x, z] = main.pointAt(at, back + 3);
    const { tx, tz } = main.sample(at);
    const y = heightAt(x, z) - 1;
    const roof = Math.max(...outline.map(([, h]) => (typeof h === 'number' ? h : 0)));
    steel.box([x, y, z], Math.atan2(tx, tz), [7, roof + 2 - y, 9], WHITE);
    room.take(x, z, 7);
  }
}

/** Black boards that lie on the lowest rows all the way round, and a name on each side of the bowl's roof. */
function sponsors(kit: Kit): void {
  const { track, sign, heightAt } = kit;
  const { main } = track.paths;
  const board = (from: number, to: number, name: number, at: (s: number, top: boolean) => V3) => {
    const PIECES = 3;
    for (let k = 0; k < PIECES; k++) {
      const [a, b] = [k, k + 1].map((n) => to + ((from - to) * n) / PIECES) as [number, number];
      sign([at(a, false), at(b, false), at(b, true), at(a, true)], name, [k / PIECES, (k + 1) / PIECES]);
    }
  };
  const count = 32;
  for (let i = 0; i < count; i++) {
    const from = (i * main.length) / count;
    board(from + 0.6, from + main.length / count - 0.6, i % NAMES.length, (s, top) => {
      const v = top ? 4.6 : 0.4;
      const [x, z] = main.pointAt(main.wrap(s), FIRST_ROW + v);
      return [x, heightAt(...main.pointAt(main.wrap(s), 6.6)) + 1.9 + v * RAKE, z];
    });
  }
  for (const [middle, roof] of [[385, 61], [0, 52]] as const)
    board(middle - 28, middle + 28, 0, (s, top) => {
      const [x, z] = main.pointAt(main.wrap(s), lastRow(kit, s).out + 1.4);
      return [x, roof + (top ? 7 : 0), z];
    });
}

/** The three buildings, the yellow lines people park between, and names painted on the asphalt. */
function infield({ track, ground: floor, room, lap, heightAt, sign }: Kit, site: Site): void {
  const buildings: [u: number, v: number, long: number, deep: number, high: number, walls: string, roof: string][] = [
    [-120, -1.5, 23, 34, 4.8, WHITE, '#33363b'],
    [105, 18, 27, 20, 4.2, WHITE, '#e4e6e6'],
    [106.5, -21, 32, 22, 4.6, RED, '#eceeee'],
  ];
  for (const [u, v, long, deep, high, walls, roof] of buildings) {
    const { lo } = site.ground(u - long / 2, u + long / 2, v - deep / 2, v + deep / 2);
    site.box(u, v, lo - 0.5, [long, deep, high + 0.5], walls, roof);
    site.box(u, v, lo + 1, [long + 0.1, deep * 0.8, 1.7], GLASS);
    room.take(...site.at(u, v), 21);
  }
  /** A line on the ground, in pieces that follow it. */
  const line = (u0: number, v0: number, u1: number, v1: number, wide: number, colour: string) => {
    const long = Math.hypot(u1 - u0, v1 - v0);
    const [du, dv] = [(u1 - u0) / long, (v1 - v0) / long];
    const pieces = Math.ceil(long / 6);
    const p = (d: number, side: number): V3 => {
      const [x, z] = site.at(u0 + du * d - dv * side, v0 + dv * d + du * side);
      return [x, heightAt(x, z) + 0.1, z];
    };
    for (let k = 0; k < pieces; k++) {
      const [a, b] = [(k * long) / pieces, ((k + 1) * long) / pieces];
      floor.quad(p(a, -wide / 2), p(b, -wide / 2), p(b, wide / 2), p(a, wide / 2), colour);
    }
  };
  for (const v of [-41, -22, 0, 22, 41]) line(-80, v, 80, v, 0.35, '#d9b13b');
  for (let u = -80; u <= 80; u += 8) for (const v of [-41, 0]) line(u, v + 1, u, v + 40, 0.22, '#c9c8c0');
  // The second pit road, along the back straight. The races use only the one along the front.
  const { main } = track.paths;
  for (let s = 330; s < 520; s += 5) {
    const p = (at: number, out: number, up = 0.09): V3 => {
      const [x, z] = main.pointAt(at, -out);
      return [x, heightAt(x, z) + up, z];
    };
    const free = ([x, , z]: V3) => lap.free(x, z, 0);
    for (let out = 9; out < 19; out += 2) {
      const corners = [p(s, out + 2), p(s, out), p(s + 5, out), p(s + 5, out + 2)] as const;
      if (corners.every(free)) floor.quad(...corners, ASPHALT);
    }
    const edge = [p(s, 19, 0.12), p(s, 18.7, 0.12), p(s + 5, 18.7, 0.12), p(s + 5, 19, 0.12)] as const;
    if (edge.every(free)) floor.quad(...edge, WHITE);
  }
  /** A name on the ground, to be read from the straight on that side. */
  const word = (u: number, v: number, long: number, name: number) => {
    const way = Math.sign(v);
    const high = long / 8;
    const p = (a: number, b: number): V3 => {
      const [x, z] = site.at(u + a * way, v + b * -way);
      return [x, heightAt(x, z) + 0.14, z];
    };
    const PIECES = 6;
    for (let k = 0; k < PIECES; k++) {
      const [a, b] = [k, k + 1].map((n) => long * (n / PIECES - 0.5)) as [number, number];
      const corners = [p(a, -high / 2), p(b, -high / 2), p(b, high / 2), p(a, high / 2)] as const;
      if (corners.every(([x, , z]) => lap.free(x, z, 0))) sign(corners, name, [k / PIECES, (k + 1) / PIECES]);
    }
  };
  for (const v of [-54, 54]) for (const [u, name] of [[-60, 7], [0, 0], [60, 7]] as const) word(u, v, 44, name);
}

/** Four screens in a ring over the middle of the infield, on cables from four lattice towers behind the stands. */
function screens({ steel, sign, room, heightAt }: Kit, site: Site): void {
  const RING = { y: 44, radius: 15.5 };
  const TOWERS: readonly (readonly [x: number, z: number])[] = [[117, 45], [-279, 51], [-160, 231], [15, -133]];
  const TOP = 79.5;
  const [x0, z0] = [MIDDLE.x, MIDDLE.z];
  // Longways, crossways, and what hangs between them at the corners.
  const [half, out] = [9.5, 11.5];
  const [low, high] = [31, 41];
  for (let k = 0; k < 4; k++) {
    const a = site.yaw + (k * Math.PI) / 2;
    const [ox, oz] = [Math.sin(a), Math.cos(a)];
    /** `u` to the right as people in the stands see it. */
    const p = (u: number, y: number, back = 0): V3 => [x0 + ox * (out - back) + oz * u, y, z0 + oz * (out - back) - ox * u];
    steel.quad(p(-half, low), p(half, low), p(half, high), p(-half, high), '#17191c');
    steel.quad(p(-half + 0.5, low + 0.5, -0.1), p(half - 0.5, low + 0.5, -0.1), p(half - 0.5, high - 2.9, -0.1), p(-half + 0.5, high - 2.9, -0.1), '#2f86e6');
    // A picture of the race: the road and a car on it.
    steel.quad(p(-half + 0.5, low + 0.5, -0.15), p(half - 0.5, low + 0.5, -0.15), p(half - 0.5, low + 4.6, -0.15), p(-half + 0.5, low + 2.6, -0.15), '#b9b6ab');
    steel.quad(p(-3.4, low + 1.6, -0.2), p(3.6, low + 1.8, -0.2), p(2, low + 3, -0.2), p(-2.6, low + 3.4, -0.2), RED);
    sign([p(-half + 0.5, high - 2.7, -0.1), p(half - 0.5, high - 2.7, -0.1), p(half - 0.5, high - 0.4, -0.1), p(-half + 0.5, high - 0.4, -0.1)], 0);
    // The slanted corner to the next screen.
    const [nx, nz] = [Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2)];
    const next = (y: number): V3 => [x0 + nx * out + nz * -half, y, z0 + nz * out - nx * -half];
    steel.quad(p(half, low), next(low), next(high), p(half, high), RED);
  }
  // The ring above, its spokes and the cables.
  const SIDES = 20;
  const rim = (k: number): V3 => [x0 + Math.cos((k / SIDES) * Math.PI * 2) * RING.radius, RING.y, z0 + Math.sin((k / SIDES) * Math.PI * 2) * RING.radius];
  for (let k = 0; k < SIDES; k++) {
    steel.wall(rim(k), rim(k + 1), 1.3, 0.9, '#c9cdd0');
    if (k % 5 === 2) steel.wall(rim(k), [x0 + (rim(k)[0] - x0) * 0.72, high, z0 + (rim(k)[2] - z0) * 0.72], 0.4, 0.4, STEEL);
  }
  for (const [x, z] of TOWERS) {
    const away = Math.hypot(x - x0, z - z0);
    const from: V3 = [x0 + ((x - x0) / away) * RING.radius, RING.y + 1, z0 + ((z - z0) / away) * RING.radius];
    // It sags a little.
    const at = (t: number): V3 => [from[0] + (x - from[0]) * t, from[1] + (TOP - 1 - from[1]) * t - 22 * t * (1 - t) * 0.5, from[2] + (z - from[2]) * t];
    for (let k = 0; k < 6; k++) steel.wall(at(k / 6), at((k + 1) / 6), 0.22, 0.22, '#4a4e52');
    lattice(x, z);
  }

  function lattice(x: number, z: number): void {
    const HALF = 2.6;
    const LEVELS = 9;
    const foot = heightAt(x, z) - 1;
    const leg = (k: number, y: number): V3 => [x + (k % 4 === 0 || k % 4 === 3 ? -HALF : HALF), y, z + (k % 4 < 2 ? -HALF : HALF)];
    const level = (n: number) => foot + ((TOP - foot) * n) / LEVELS;
    for (let k = 0; k < 4; k++) {
      const [lx, , lz] = leg(k, 0);
      steel.wall([lx, foot, lz], [lx + 0.5, foot, lz], TOP - foot, 0.5, STEEL);
      for (let n = 0; n < LEVELS; n++) {
        steel.wall(leg(k + (n % 2), level(n)), leg(k + 1 - (n % 2), level(n + 1)), 0.35, 0.3, STEEL);
      }
      steel.wall(leg(k, TOP), leg(k + 1, TOP), 0.5, 0.4, STEEL);
    }
    room.take(x, z, 6);
  }
}

/** The wooded hills behind the stands. Their places are after the map, their shapes are our own. */
function hills({ steel }: Kit): void {
  const HILLS: readonly (readonly [x: number, z: number, wide: number, high: number])[] = [
    [560, -420, 260, 95], [760, -120, 300, 120], [420, -760, 280, 85], [-120, -980, 340, 90], [-760, -640, 300, 75], [-1000, 60, 330, 95], [-640, 760, 320, 80], [240, 900, 360, 105], [800, 480, 300, 110],
  ];
  const SHADES = ['#55733f', '#4b6a3b', '#5f7a41', '#466338'];
  const SIDES = 12;
  // From the foot to the top: how far out, and how high.
  const STEPS = [[1, -0.08], [0.72, 0.4], [0.42, 0.78], [0.14, 0.97]] as const;
  HILLS.forEach(([x, z, wide, high], i) => {
    const p = (k: number, step: number): V3 => {
      const [out, up] = STEPS[step]!;
      const a = ((k % SIDES) / SIDES) * Math.PI * 2;
      const r = wide * out * (0.82 + hash2(i * 9 + step, k % SIDES) * 0.36);
      return [x + Math.cos(a) * r * 1.25, high * (up + (step ? (hash2(k % SIDES, i * 7 + step) - 0.5) * 0.12 : 0)), z + Math.sin(a) * r];
    };
    for (let k = 0; k < SIDES; k++) {
      for (let step = 0; step + 1 < STEPS.length; step++) {
        const shade = SHADES[Math.floor(hash2(k + step * 20, i) * SHADES.length)]!;
        steel.quad(p(k + 1, step), p(k, step), p(k, step + 1), p(k + 1, step + 1), shade);
      }
      steel.tri(p(k + 1, 3), p(k, 3), [x, high, z], SHADES[k % 2]!);
    }
  });
}

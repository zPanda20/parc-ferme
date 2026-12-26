/**
 * What makes the streets around the circuit Montreal's: Radio-Canada's six-sided tower, the grey church of
 * Saint-Pierre-Apôtre, the old Viger station with its château roofs, the dome of the Bonsecours market, the clock tower and
 * the big wheel of the old port, the Jacques-Cartier bridge, the motorway in its cutting under turn 3, and Mount Royal.
 *
 * Outlines are from the map and heights from Canada's laser survey (tracks/source/city.py). Windows, colours, the shape of the
 * steel and all other details are by eye.
 */
import * as THREE from 'three';
import { createRng } from '../../../../shared/rng';
import * as around from './around';
import { FlatBuilder, hash2, Site, type Frame, type V3 } from './build';
import { drawBuildings, type Paints } from './city';
import { block, ringOf, turned, type HeightAt } from './landmarks';
import type { Room } from './room';

export type MontrealOutlines = Record<'radio-canada' | 'saint-pierre' | 'viger' | 'bonsecours', number[]>;

/** Ground beyond the part that is drawn finely: heights (m) on a grid, row by row. */
export interface Beyond {
  x: number;
  z: number;
  step: number;
  columns: number;
  heights: number[];
}

type Bounds = readonly [x0: number, z0: number, x1: number, z1: number];

const LIMESTONE = '#c4c1b7';
const LIMESTONE_DARK = '#a9a79e';
const SLATE = '#5d6468';
const COPPER = '#7fa694';
const BRICK = '#cba287';
const CREAM = '#d9cfb8';
const GLASS = '#3f4c55';
const WHITE = '#eceae3';
const SILVER = '#b9c0c2';
const STEEL = '#6d827c';
const STEEL_DARK = '#5c706b';
const CONCRETE = '#b4b1a8';
const CONCRETE_DARK = '#9b988f';
const COPING = '#a9a69b';
const ASPHALT = '#6b6e72';
const LINE = '#dcdcd6';

/** Red and brown brick, grey limestone and pale concrete, with flat roofs of tar and gravel. */
export const FAUBOURG: Paints = {
  walls: ['#b98872', '#a97a68', '#c4a089', '#c2bfb6', '#d0bfa8', '#a58376', '#d8d1c2'],
  tall: ['#dedbd2', '#c0c9ce', '#a9b5bd', '#d0c8ba', '#9facb5', '#e6e3da', '#b9b1a6'],
  roofs: ['#a5a39d', '#b3b1aa', '#8f8d88'],
  tiles: ['#8f8d88', '#a5a39d', '#7b7a78', '#99958c'],
  houses: 14,
  shops: ['#83919a', '#94786c', '#a5a7a6'],
  windows: [3.6, 2.1],
};

/** Radio-Canada's tower: brown concrete with narrow dark windows. */
const TOWER: Paints = { walls: ['#b5a593'], tall: ['#b5a593'], roofs: ['#77706a'], tiles: ['#a39b8e'], houses: 0, windows: [2.4, 0.9] };

const between = (x0: number, z0: number, x1: number, z1: number): { frame: Frame; long: number } => {
  const long = Math.hypot(x1 - x0, z1 - z0);
  return { frame: { x: x0, z: z0, dirX: (x1 - x0) / long, dirZ: (z1 - z0) / long }, long };
};

/** A roof with two slopes over a rectangle, its ridge along the front, closed at both ends. */
function gable(s: Site, [u0, u1]: [number, number], [v0, v1]: [number, number], y: number, high: number, roof: string, wall: string): void {
  const vm = (v0 + v1) / 2;
  s.faces.quad(s.p(u0, v0, y), s.p(u0, vm, y + high), s.p(u1, vm, y + high), s.p(u1, v0, y), roof);
  s.faces.quad(s.p(u0, v1, y), s.p(u1, v1, y), s.p(u1, vm, y + high), s.p(u0, vm, y + high), roof);
  for (const u of [u0, u1]) s.faces.tri(s.p(u, v0, y), s.p(u, vm, y + high), s.p(u, v1, y), wall);
}

/** Upright panes on the front (`v` just before it) or a side of a building. */
function panes(s: Site, along: (t: number, y: number) => V3, from: number, to: number, count: number, wide: number, y: number, high: number, pointed: boolean): void {
  for (let k = 0; k < count; k++) {
    const t = from + ((k + 0.5) * (to - from)) / count;
    const [a, b, c, d] = [along(t - wide / 2, y), along(t - wide / 2, y + high), along(t + wide / 2, y + high), along(t + wide / 2, y)];
    s.faces.quad(a, b, c, d, GLASS);
    if (pointed) s.faces.tri(b, along(t, y + high + wide), c, GLASS);
  }
}

/** Saint-Pierre-Apôtre, beside the start straight: a grey Gothic church, its one spire over the front. */
function church(faces: FlatBuilder, heightAt: HeightAt): void {
  // Its length runs from the apse to the front. The nave is higher than the aisles.
  const { frame, long } = between(-31, 30, -64, 79);
  const s = new Site(frame, faces, heightAt);
  const { lo, hi } = s.ground(0, long, 0, 28);
  const [WIDE, AISLE, NAVE, RIDGE] = [27, 9, 14.5, 9.5];
  const [n0, n1] = [7, WIDE - 7];
  s.box(long / 2, WIDE / 2, lo - 0.5, [long, WIDE, hi - lo + 0.5 + AISLE], LIMESTONE, SLATE);
  s.box(long / 2, WIDE / 2, hi + AISLE, [long, n1 - n0, NAVE - AISLE], LIMESTONE, SLATE);
  gable(s, [0, long], [n0 - 0.4, n1 + 0.4], hi + NAVE, RIDGE, SLATE, LIMESTONE);
  const bays = 9;
  for (const [v, out] of [[0, -1], [WIDE, 1]] as const) {
    panes(s, (t, y) => s.p(t, v + out * 0.06, y), 3, long - 9, bays, 1.7, hi + 2, 4.2, true);
    panes(s, (t, y) => s.p(t, (out < 0 ? n0 : n1) + out * 0.06, y), 3, long - 9, bays, 1.5, hi + AISLE + 1.2, 2.2, true);
    for (let k = 0; k <= bays; k++) {
      const u = 3 + (k * (long - 12)) / bays;
      s.box(u, v + out * 0.7, lo - 0.5, [1.1, 1.6, hi - lo + AISLE + 0.4], LIMESTONE_DARK);
      // Flying buttresses, from the aisle's wall up to the nave's.
      faces.wall(s.p(u, v, hi + AISLE - 0.2), s.p(u, out < 0 ? n0 : n1, hi + AISLE + 3.4), 0.6, 0.6, LIMESTONE_DARK);
    }
  }
  // The front: a gable with the tower standing out of it.
  const [mid, half] = [WIDE / 2, 4.3];
  s.box(long, mid, lo - 0.5, [8.6, 8.6, hi - lo + 0.5 + 27], LIMESTONE, SLATE);
  panes(s, (t, y) => s.p(long + 4.36, t, y), mid - half, mid + half, 1, 3, hi, 4, true);
  for (const y of [9, 18])
    for (const side of [0, 1, 2]) {
      const face = (t: number, h: number) => (side === 0 ? s.p(long + 4.36, mid + t, h) : s.p(long + t, mid + (side === 1 ? -4.36 : 4.36), h));
      panes(s, face, -3.2, 3.2, 2, 1.3, hi + y, 5, true);
    }
  for (const [du, dv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    const [x, z] = s.at(long + du * 3.7, mid + dv * 3.7);
    turned(faces, x, z, hi + 27, [[0.8, 0], [0.8, 2.6], [0, 7]], 4, LIMESTONE_DARK);
  }
  const [x, z] = s.at(long, mid);
  turned(faces, x, z, hi + 27, [[3.9, 0], [3.6, 3], [0.25, 25]], 8, SLATE);
  faces.box([x, hi + 52, z], s.yaw, [0.25, 3, 0.25], SILVER);
  faces.box([x, hi + 53.6, z], s.yaw, [1.7, 0.25, 0.25], SILVER);
}

/** The Viger station and hotel of 1898, inside turns 6 to 9: a château of pale brick with steep roofs, round towers and rows of dormers. */
function viger(faces: FlatBuilder, outline: readonly number[], heightAt: HeightAt): void {
  const ring = ringOf(outline);
  const grounds = ring.map((p) => heightAt(p.x, p.y));
  const [low, base] = [Math.min(...grounds) - 1, Math.max(...grounds)];
  const EAVES = 14.5;
  block(faces, ring, low, base + 4, LIMESTONE, null);
  block(faces, ring, base + 4, base + EAVES, BRICK, SLATE);
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]!;
    const long = p.distanceTo(q);
    if (long < 7) return;
    const s = new Site(between(p.x, p.y, q.x, q.y).frame, faces, heightAt);
    const count = Math.floor(long / 3.6);
    for (const y of [0.8, 5, 8.2, 11.4]) panes(s, (t, h) => s.p(t, -0.07, h), 1, long - 1, count, 1.5, base + y, y < 1 ? 2.6 : 2, false);
  });
  /** A steep roof with a flat top over a wing: the ends of its front, how deep it is, and how high. */
  const wing = (x0: number, z0: number, x1: number, z1: number, deep: number, high: number) => {
    const { frame, long } = between(x0, z0, x1, z1);
    const s = new Site(frame, faces, heightAt);
    const [y, top] = [base + EAVES, base + EAVES + high];
    const inset = Math.min(deep * 0.3, high * 0.55);
    const foot = [s.p(-0.5, -0.5, y), s.p(long + 0.5, -0.5, y), s.p(long + 0.5, deep + 0.5, y), s.p(-0.5, deep + 0.5, y)];
    const crown = [s.p(inset, inset, top), s.p(long - inset, inset, top), s.p(long - inset, deep - inset, top), s.p(inset, deep - inset, top)];
    for (let i = 0; i < 4; i++) faces.quad(foot[(i + 1) % 4]!, foot[i]!, crown[i]!, crown[(i + 1) % 4]!, i % 2 ? COPPER : '#76998a');
    faces.quad(crown[0]!, crown[3]!, crown[2]!, crown[1]!, '#6b8b7e');
    for (let u = 4; u < long - 3; u += 6.5)
      for (const v of [0.4, deep - 0.4]) {
        s.box(u, v, y, [2, 1.6, 2.6], BRICK);
        const [x, z] = s.at(u, v);
        turned(faces, x, z, y + 2.6, [[1.6, 0], [0, 2.4]], 4, COPPER);
      }
  };
  wing(-79.5, 690.5, -108, 760, 24.5, 8);
  wing(-79, 758, -20, 782.5, 17, 6.5);
  // The big square tower in the middle, and the round ones at the corners.
  faces.box([-83.5, base, 733], Math.atan2(-0.38, 0.92), [13, 25, 13], BRICK);
  turned(faces, -83.5, 733, base + 25, [[9.6, 0], [3.4, 12], [2.6, 12.6], [0, 15]], 4, COPPER);
  for (const [x, z, high] of [[-80, 690, 19], [-56, 699, 18], [-109.5, 762, 19], [-81, 783, 18], [-1.5, 810, 17]] as const) {
    turned(faces, x, z, low, [[3.8, 0], [3.8, base - low + high]], 10, BRICK);
    turned(faces, x, z, base + high, [[4.4, 0], [0, 9]], 10, COPPER);
  }
}

/** The Bonsecours market: a long grey hall with a silver dome. */
function market(faces: FlatBuilder, outline: readonly number[], heightAt: HeightAt): void {
  const ring = ringOf(outline);
  const grounds = ring.map((p) => heightAt(p.x, p.y));
  const [low, base] = [Math.min(...grounds) - 1, Math.max(...grounds)];
  block(faces, ring, low, base + 15, LIMESTONE, SILVER);
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]!;
    const long = p.distanceTo(q);
    if (long < 5) return;
    const s = new Site(between(p.x, p.y, q.x, q.y).frame, faces, heightAt);
    for (const y of [1, 5.8, 10.6]) panes(s, (t, h) => s.p(t, -0.07, h), 1, long - 1, Math.floor(long / 4), 1.6, base + y, 2.8, false);
  });
  const [x, z] = [49.5, 1127.5];
  turned(faces, x, z, base + 15, [[10.6, 0], [10.6, 11]], 12, LIMESTONE);
  turned(faces, x, z, base + 26, [[11.2, 0], [11.2, 1.2], [10, 1.2], [9.4, 5.4], [7.4, 9.6], [4.2, 12.4], [1.6, 13.4], [1.6, 16.4], [0, 19]], 12, SILVER);
}

/** The clock tower on its quay, 45 m high, with the lower screen beside it. */
function clockTower(faces: FlatBuilder, sea: number): void {
  const [x, z, yaw] = [503.5, 761.2, Math.atan2(0.97, 0.24)];
  const foot = sea + 5;
  faces.box([493, foot, 758.5], yaw, [5, 13, 24], WHITE, CREAM);
  faces.box([481, foot, 755.5], yaw, [6.4, 18, 6.4], WHITE, CREAM);
  faces.box([x, foot, z], yaw, [8.4, 4, 8.4], CREAM);
  faces.box([x, foot + 4, z], yaw, [7, 30, 7], WHITE);
  faces.box([x, foot + 34, z], yaw, [8, 1, 8], CREAM);
  faces.box([x, foot + 35, z], yaw, [5.6, 6, 5.6], WHITE);
  turned(faces, x, z, foot + 41, [[3.4, 0], [2.6, 2.2], [0.5, 3], [0, 6]], 8, COPPER);
  for (let k = 0; k < 4; k++) {
    const a = yaw + (k * Math.PI) / 2;
    const [nx, nz, tx, tz] = [Math.sin(a), Math.cos(a), Math.cos(a), -Math.sin(a)];
    const at = (u: number, y: number, out: number): V3 => [x + nx * out + tx * u, y, z + nz * out + tz * u];
    const N = 12;
    for (let i = 0; i < N; i++) {
      const [p, q] = [(i / N) * Math.PI * 2, ((i + 1) / N) * Math.PI * 2];
      const y = foot + 29.5;
      faces.tri(at(0, y, 3.58), at(Math.cos(p) * 2.3, y + Math.sin(p) * 2.3, 3.58), at(Math.cos(q) * 2.3, y + Math.sin(q) * 2.3, 3.58), i % 2 ? '#f7f6f1' : '#ffffff');
    }
    faces.quad(at(-0.15, foot + 29.5, 3.64), at(0.15, foot + 29.5, 3.64), at(0.15, foot + 31.4, 3.64), at(-0.15, foot + 31.4, 3.64), '#23272d');
    for (let y = foot + 7; y < foot + 25; y += 4.5) faces.quad(at(-0.7, y, 3.56), at(0.7, y, 3.56), at(0.7, y + 2.8, 3.56), at(-0.7, y + 2.8, 3.56), GLASS);
  }
}

/** The middle of the Jacques-Cartier bridge from Montreal to the island: x, height of the road above the start line, z. From the laser survey. */
const BRIDGE: readonly V3[] = [
  [-190, 7.4, -729], [-125, 10.5, -693], [-57, 14, -668], [60, 18.6, -632], [160, 23, -575], [258, 28, -511], [360, 33, -442], [410, 34.6, -406], [470, 36.6, -385],
  [594, 38, -353], [742, 38.6, -315], [890, 38, -278], [1000, 36.5, -256], [1090, 34, -234], [1240, 30.5, -198], [1330, 26, -181], [1450, 24, -188], [1600, 22, -212],
];
/** Along it, the top of the steel at the ends and on the two main piers, and where it is lowest between them (m above the road). */
const SPANS = { from: [470, -385], towers: [[594, -353], [890, -278]], to: [1000, -256], high: 41, middle: 13, wide: 12.5 } as const;

/** Its steel: three lanes each way high over the port, with the two peaks of its main span over the river. */
function bridge(faces: FlatBuilder, heightAt: HeightAt, sea: number): void {
  const half = SPANS.wide;
  const long = [0];
  BRIDGE.slice(1).forEach(([x, , z], i) => long.push(long[i]! + Math.hypot(x - BRIDGE[i]![0], z - BRIDGE[i]![2])));
  const total = long.at(-1)!;
  const place = (s: number, v: number, up: number): V3 => {
    const next = long.findIndex((l) => l > s);
    const i = next < 0 ? BRIDGE.length - 2 : Math.max(0, next - 1);
    const [a, b] = [BRIDGE[i]!, BRIDGE[i + 1]!];
    const t = (s - long[i]!) / (long[i + 1]! - long[i]!);
    const d = long[i + 1]! - long[i]!;
    const [nx, nz] = [-(b[2] - a[2]) / d, (b[0] - a[0]) / d];
    return [a[0] + (b[0] - a[0]) * t + nx * v, a[1] + (b[1] - a[1]) * t + up, a[2] + (b[2] - a[2]) * t + nz * v];
  };
  const along = ([x, z]: readonly [number, number]) => long[BRIDGE.findIndex((p) => p[0] === x && p[2] === z)]!;
  const [from, first, second, to] = [along(SPANS.from), along(SPANS.towers[0]), along(SPANS.towers[1]), along(SPANS.to)];
  /** How far the top of the steel is above the road. */
  const crown = (s: number): number => {
    if (s <= from || s >= to) return 0;
    if (s < first) return SPANS.high * ((s - from) / (first - from)) ** 1.3;
    if (s > second) return SPANS.high * ((to - s) / (to - second)) ** 1.3;
    const t = Math.abs((2 * (s - first)) / (second - first) - 1);
    return SPANS.middle + (SPANS.high - SPANS.middle) * t ** 1.9;
  };
  const STEP = 15.5;
  const pieces = Math.round(total / STEP);
  /** Steel hangs under the road where it is high enough above the ground. */
  const under = (s: number) => (s > 250 && s < total - 260 ? 6 : 0);
  /** Only its two sides: from the lap, 240 m off and below it, the rest is too thin to see. */
  const beam = ([ax, ay, az]: V3, [bx, by, bz]: V3, thick: number, colour: string) => {
    const long = Math.hypot(bx - ax, bz - az) || 1;
    const [nx, nz] = [((az - bz) / long) * (thick / 2), ((bx - ax) / long) * (thick / 2)];
    for (const side of [1, -1]) {
      const at = (x: number, y: number, z: number): V3 => [x + nx * side, y, z + nz * side];
      faces.quad(at(ax, ay, az), at(bx, by, bz), at(bx, by + thick, bz), at(ax, ay + thick, az), colour);
    }
  };
  for (let i = 0; i < pieces; i++) {
    const [s, t] = [(i * total) / pieces, ((i + 1) * total) / pieces];
    faces.quad(place(s, -half, 0), place(s, half, 0), place(t, half, 0), place(t, -half, 0), ASPHALT);
    faces.quad(place(s, half, -1.4), place(s, -half, -1.4), place(t, -half, -1.4), place(t, half, -1.4), STEEL_DARK);
    if (i % 2) faces.quad(place(s, -0.2, 0.05), place(s, 0.2, 0.05), place(t, 0.2, 0.05), place(t, -0.2, 0.05), LINE);
    for (const v of [-half, half]) {
      faces.wall(place(s, v, -1.4), place(t, v, -1.4), 2.5, 0.4, STEEL);
      const [a, b] = [crown(s), crown(t)];
      if (a + b > 0) {
        beam(place(s, v, a), place(t, v, b), 1.3, STEEL);
        if (b > 2) {
          const [foot, head] = [place(t, v, 0), place(t, v, b)];
          faces.box([foot[0], foot[1], foot[2]], 0.25, [0.8, head[1] - foot[1], 0.8], STEEL);
          if (i % 2) beam(place(s, v, 0), place(t, v, b), 0.7, STEEL_DARK);
          else beam(place(s, v, a), place(t, v, 0), 0.7, STEEL_DARK);
        }
      }
      if (under(s) && under(t)) {
        beam(place(s, v, -7), place(t, v, -7), 0.9, STEEL);
        beam(place(s, v, i % 2 ? -7 : -1.4), place(t, v, i % 2 ? -1.4 : -7), 0.6, STEEL_DARK);
      }
    }
    // Portals over the road between the two sides.
    if (crown(t) > 9) beam(place(t, -half, crown(t)), place(t, half, crown(t)), 0.9, STEEL_DARK);
  }
  // Piers: pairs of columns under the approaches, and two big ones of stone in the river.
  const main = [first, second];
  for (const s of [from, to, ...main]) {
    const big = main.includes(s);
    const [x, y, z] = place(s, 0, 0);
    const foot = Math.min(sea, heightAt(x, z)) - 2;
    const yaw = Math.atan2(148, 37);
    faces.box([x, foot, z], yaw, big ? [38, 17, 13] : [30, 12, 7], CONCRETE_DARK);
    for (const v of [-half, half]) {
      const [px, , pz] = place(s, v, 0);
      faces.box([px, foot + 10, pz], yaw, big ? [3, y - foot - 11, 5] : [2, y - foot - 11, 3], big ? STEEL : STEEL_DARK);
    }
  }
  for (let s = 70; s < total; s += 47) {
    if (s > from - 20 && s < to + 20) continue;
    const drop = under(s) ? 7 : 1.4;
    for (const v of [-half + 2, half - 2]) {
      const [x, y, z] = place(s, v, -drop);
      const foot = Math.min(heightAt(x, z), y) - 1;
      if (y - foot > 2) faces.box([x, foot, z], 0.6, [1.8, y - foot, 1.8], s < 260 ? CONCRETE : STEEL_DARK);
    }
    if (under(s)) beam(place(s, -half + 2, -drop), place(s, half - 2, -drop), 1.2, STEEL_DARK);
  }
}

/** The motorway's cutting: the middle of its road as x, z, half its width, and its height. */
export class Cutting {
  /** The ground beside its walls drops within this far of them, and is covered by paving (m). */
  private static readonly EDGE = 4.3;
  private static readonly STEP = 4;
  private readonly sections: { x: number; z: number; wx: number; wz: number; left: number; right: number; y: number; open: boolean }[] = [];

  constructor(line: readonly number[][], private readonly room: Room) {
    line.slice(1).forEach(([x1, z1, half1, y1], i) => {
      const [x0, z0, half0, y0] = line[i] as [number, number, number, number];
      const long = Math.hypot(x1! - x0, z1! - z0);
      const count = Math.max(1, Math.round(long / Cutting.STEP));
      for (let k = i ? 1 : 0; k <= count; k++) {
        const t = k / count;
        const [x, z] = [x0 + (x1! - x0) * t, z0 + (z1! - z0) * t];
        const [wx, wz] = [(x1! - x0) / long, (z1! - z0) / long];
        const half = half0 + (half1! - half0) * t;
        // Where the lap comes close, the wall stands further in, and under the lap there is a tunnel.
        const reach = (side: number) => {
          let v = 0;
          while (v <= half + Cutting.EDGE && room.clearOfLap(x - wz * side * v, z + wx * side * v, 1.4)) v += 0.5;
          return Math.min(half, v - 0.5 - Cutting.EDGE);
        };
        const [left, right] = [reach(-1), reach(1)];
        this.sections.push({ x, z, wx, wz, left, right, y: y0 + (y1! - y0) * t, open: left > 3 && right > 3 });
      }
    });
  }

  /** The ground there, given what it would be without the cutting. */
  dig(x: number, z: number, ground: number): number {
    const at = this.near(x, z, Cutting.EDGE);
    return at && this.room.clearOfLap(x, z, 1.2) ? Math.min(ground, at.y - 0.4) : ground;
  }

  /** Is the ground around here to be drawn finely? */
  beside(x: number, z: number): boolean {
    return this.sections.some((s) => Math.hypot(x - s.x, z - s.z) < 44);
  }

  /** Outlines of it, wider than it is: nothing stands there. */
  rings(): number[][] {
    return this.sections.slice(1).map((b, i) => {
      const a = this.sections[i]!;
      const at = (s: typeof a, v: number) => [s.x - s.wz * v, s.z + s.wx * v];
      return [...at(a, -a.left - 5), ...at(b, -b.left - 5), ...at(b, b.right + 5), ...at(a, a.right + 5)];
    });
  }

  private near(x: number, z: number, more: number) {
    for (const s of this.sections) {
      const [dx, dz] = [x - s.x, z - s.z];
      const [u, v] = [dx * s.wx + dz * s.wz, dz * s.wx - dx * s.wz];
      if (s.open && Math.abs(u) <= Cutting.STEP * 0.75 && v > -s.left - more && v < s.right + more) return s;
    }
    return null;
  }

  /** @param ground its height without the cutting */
  build(ground: HeightAt): THREE.Mesh {
    const faces = new FlatBuilder();
    type Section = (typeof this.sections)[number];
    const at = (s: Section, v: number, y: number): V3 => [s.x - s.wz * v, y, s.z + s.wx * v];
    const level = (s: Section, v: number) => {
      const [x, , z] = at(s, v, 0);
      return Math.max(ground(x, z), s.y);
    };
    this.sections.slice(1).forEach((b, i) => {
      const a = this.sections[i]!;
      // The road runs on through the tunnels.
      const [la, lb, ra, rb] = [Math.max(a.left, 8), Math.max(b.left, 8), Math.max(a.right, 8), Math.max(b.right, 8)];
      faces.quad(at(a, -la, a.y), at(b, -lb, b.y), at(b, rb, b.y), at(a, ra, a.y), i % 2 ? ASPHALT : '#686b6f');
      if (i % 2) for (const v of [-6.5, 6.5]) if (Math.abs(v) < Math.min(la, lb, ra, rb) - 1) faces.quad(at(a, v - 0.12, a.y + 0.05), at(b, v - 0.12, b.y + 0.05), at(b, v + 0.12, b.y + 0.05), at(a, v + 0.12, a.y + 0.05), LINE);
      faces.wall(at(a, 0, a.y), at(b, 0, b.y), 0.9, 0.5, CONCRETE);
      if (!a.open || !b.open) return;
      for (const side of [-1, 1]) {
        const [va, vb] = side < 0 ? [-a.left, -b.left] : [a.right, b.right];
        const [ya, yb] = [level(a, va + side * 0.6) + 0.1, level(b, vb + side * 0.6) + 0.1];
        faces.quad(at(a, va, a.y - 0.5), at(b, vb, b.y - 0.5), at(b, vb, yb), at(a, va, ya), i % 3 ? CONCRETE : CONCRETE_DARK);
        faces.wall(at(a, va + side * 0.2, ya - 0.1), at(b, vb + side * 0.2, yb - 0.1), 1, 0.4, COPING);
        // Paving over the edge of the ground that was dug away, up to the barriers of the lap.
        const strip = 1.5;
        for (let out = 0; out < 9; out += strip) {
          const far = at(a, va + side * (out + strip), 0);
          if (!this.room.clearOfLap(far[0], far[2], 0.4)) break;
          const y = (s: Section, v: number) => level(s, v) + 0.08;
          const [o, p] = [side * out, side * (out + strip)];
          faces.quad(at(a, va + o, y(a, va + o)), at(b, vb + o, y(b, vb + o)), at(b, vb + p, y(b, vb + p)), at(a, va + p, y(a, va + p)), COPING);
        }
      }
    });
    // The mouths of the tunnels, with a slab over the ground that slopes away behind them.
    this.sections.forEach((s, i) => {
      if (!s.open) return;
      for (const [other, way] of [[this.sections[i - 1], -1], [this.sections[i + 1], 1]] as const) {
        if (other?.open || (!other && way > 0)) continue;
        const [from, to] = [-s.left - 0.5, s.right + 0.5];
        const top = (v: number) => level(s, v) + 0.1;
        const lintel = Math.min(s.y + 5, top(0) - 0.8);
        faces.quad(at(s, from, lintel), at(s, to, lintel), at(s, to, top(to)), at(s, from, top(from)), CONCRETE);
        faces.wall(at(s, from, top(0) - 0.1), at(s, to, top(0) - 0.1), 1, 0.4, COPING);
        const back = (v: number, y: number): V3 => {
          const [x, , z] = at(s, v, 0);
          return [x + s.wx * way * 8.5, y, z + s.wz * way * 8.5];
        };
        const clear = [from, 0, to].every((v) => {
          const [x, , z] = back(v, 0);
          return this.room.clearOfLap(x, z, 0.4);
        });
        if (clear) faces.quad(at(s, from, top(from) - 0.02), at(s, to, top(to) - 0.02), back(to, top(to) - 0.02), back(from, top(from) - 0.02), COPING);
        // Dark inside.
        faces.quad(back(from, s.y), back(to, s.y), back(to, lintel), back(from, lintel), '#1d1f22');
        for (const v of [from, to]) faces.quad(at(s, v, s.y), at(s, v, lintel), back(v, lintel), back(v, s.y), '#3b3d3f');
      }
    });
    const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }));
    mesh.name = 'Motorway';
    mesh.receiveShadow = true;
    return mesh;
  }
}

/** Mount Royal with its cross, and the ground of downtown in front of it. Nothing within `bounds`. */
export function mountRoyal({ x, z, step, columns, heights }: Beyond, [x0, z0, x1, z1]: Bounds): THREE.Mesh {
  const faces = new FlatBuilder();
  const at = (i: number, j: number): V3 => {
    const [px, pz] = [x + i * step, z + j * step];
    // It passes under the edge of the fine ground.
    const within = px > x0 && px < x1 && pz > z0 && pz < z1;
    return [px, heights[j * columns + i]! - (within ? 7 : 0.6), pz];
  };
  const [town, wood] = [['#8f918a', '#99988f'], ['#4f6b41', '#587548', '#48633c']];
  for (let j = 0; j + 1 < heights.length / columns; j++)
    for (let i = 0; i + 1 < columns; i++) {
      const [a, b, c, d] = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)];
      if (a[0] > x0 && d[0] < x1 && a[2] > z0 && b[2] < z1) continue;
      const shade = (p: V3, q: V3, r: V3, k: number) => {
        const paints = Math.min(p[1], q[1], r[1]) > 48 ? wood : town;
        faces.tri(p, q, r, paints[Math.floor(hash2(i * 2 + k, j) * paints.length)]!);
      };
      shade(a, b, c, 0);
      shade(a, c, d, 1);
    }
  // The steel cross, 31 m high, on the shoulder that looks over the city.
  const [cx, cz] = [-2740, 1156];
  const [i, j] = [Math.round((cx - x) / step), Math.round((cz - z) / step)];
  const foot = heights[Math.min(heights.length - 1, j * columns + i)]! - 2;
  faces.box([cx, foot, cz], 0.6, [3, 33, 3], WHITE);
  faces.box([cx, foot + 23, cz], 0.6, [3, 3, 11], WHITE);
  const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
  mesh.name = 'Mount Royal';
  return mesh;
}

/** All that stands: the landmarks in one mesh, and Radio-Canada's tower with its windows. */
export function montreal(outlines: MontrealOutlines, heightAt: HeightAt, sea: number): THREE.Mesh[] {
  const faces = new FlatBuilder();
  church(faces, heightAt);
  viger(faces, outlines.viger, heightAt);
  market(faces, outlines.bonsecours, heightAt);
  clockTower(faces, sea);
  bridge(faces, heightAt, sea);
  // La Grande Roue, 60 m high. It stands 590 m from the lap, so half its cabins will do.
  around.ferrisWheel(new Site(between(258, 1152, 286, 1206).frame, faces, heightAt), 56, 21);
  const solid = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, shadowSide: THREE.BackSide }));
  solid.name = 'Landmarks';
  solid.castShadow = solid.receiveShadow = true;
  // The tower on its low studios. What was left of those has been pulled down since: their outline is by eye.
  const studios = [30, 118, 62, 68, 142, 118, 108, 172];
  const tower = drawBuildings({ buildings: [[0, 9, 2, ...studios], [0, 97, 2, ...outlines['radio-canada']]] }, heightAt, TOWER);
  return [solid, ...tower];
}

/** Car parks around Radio-Canada, as rows of cars: where the first row starts, the way it runs, how long the rows are, and how many. */
const LOTS: readonly { from: readonly [number, number]; to: readonly [number, number]; rows: number }[] = [
  { from: [70, -20], to: [28, 45], rows: 7 },
  { from: [176, 8], to: [140, 86], rows: 3 },
  { from: [196, -72], to: [128, 26], rows: 5 },
  { from: [262, -128], to: [214, -28], rows: 3 },
  { from: [6, 84], to: [-38, 154], rows: 4 },
  { from: [52, 178], to: [22, 224], rows: 6 },
  { from: [310, -60], to: [268, 28], rows: 1 },
];

/** Parked cars where there is still room for them, and an outline of the asphalt under them. */
export function carParks(room: Room, heightAt: HeightAt): THREE.Mesh {
  const faces = new FlatBuilder();
  const rng = createRng(77);
  const APART = 11;
  const PIECE = 16;
  for (const { from, to, rows } of LOTS) {
    const { frame, long } = between(...from, ...to);
    for (let row = 0; row < rows; row++)
      for (let u = 0; u + PIECE <= long; u += PIECE) {
        const [x, z] = new Site(frame, faces, heightAt).at(u, -row * APART);
        const place = { ...frame, x, z };
        if (!room.fits(place, PIECE, 5, 1)) continue;
        const s = new Site(place, faces, heightAt);
        const y = (a: number, b: number) => s.g(a, b) + 0.09;
        faces.quad(s.p(0, -5.5, y(0, -5.5)), s.p(0, 5.5, y(0, 5.5)), s.p(PIECE, 5.5, y(PIECE, 5.5)), s.p(PIECE, -5.5, y(PIECE, -5.5)), '#83868a');
        around.parked(s, PIECE, rng);
      }
  }
  const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
  mesh.name = 'Car parks';
  mesh.receiveShadow = true;
  return mesh;
}

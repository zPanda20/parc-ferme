/**
 * What the race brings to Marrakesh: the pit building under its long curved roof, the flower bed with the country's flag
 * and the row of flagpoles before it, the blue gantry, the tall boards along the start straight, white tents and the
 * painted run-off. Outlines of the buildings are the map's; the rest is placed by photos of race weekends, and heights
 * are by eye. No sponsors, only names of places.
 */
import { barriersOf, roadLift, type Side, type Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import { apronBeside, runoff } from '../../../../rules/openwheel/runoff';
import { layer } from './airfield';
import { FlatBuilder, hash2, Site, type Frame, type V3 } from './build';
import { strokes } from './burke';
import { finished, frameOf, type OwnPits } from './imolaPits';
import { turned } from './landmarks';
import { Room } from './room';

type Point = [x: number, z: number];
type Lot = { frame: Frame; long: number; deep: number };

const WHITE = '#f1f2ef';
const TENT = '#f6f6f3';
const FOLD = '#e3e5e4';
const STEEL = '#8d9297';
const DARK = '#23272d';
const GLASS = '#40525f';
const RED = '#c4272f';
const GREEN = '#1f6b3f';
const BLUE = '#2a8fc4';
const ORANGE = '#e0622a';
const MAROON = '#7d2a3c';
const LAWN = '#6f8f45';
const BRICK = '#c9a18a';
const GREY = '#8f979c';

/** A rectangle by the ends of its front. It lies to the right of whoever walks from the first to the second. */
const lot = (from: Point, to: Point, deep: number): Lot => ({ ...frameOf({ from, to }), deep });

const PITS = lot([47.8, 97.2], [12.4, -61.4], 17.5);
const CONTROL = lot([15, -68], [12.2, -79.2], 15.5);
/** The game has more boxes than the building has room for. The rest get tents, as in the photo from over turn 1. */
const ANNEXE = lot([60.5, 152], [49.3, 102], 13);
/** The big white hall inside turns 3 and 4. */
const HALL = lot([138.5, -162.3], [128.3, -198.5], 100);
/** Low white houses with grey roofs on the lawn inside turn 1. */
const HOUSES = [lot([81.9, 228.9], [80.7, 216.5], 24), lot([67.2, 177.2], [66.2, 167.1], 13.5), lot([90.6, 73.1], [88.1, 61], 6)];
const row = (x: number, z: number, long: number) => {
  // Beside the pit building, the way it runs.
  const [dx, dz] = [PITS.frame.dirX, PITS.frame.dirZ];
  return { frame: { x, z, dirX: dx, dirZ: dz }, long };
};

/** On the open ground between turns 7 and 12, square to the avenue. */
const field = (x: number, z: number, long: number) => ({ frame: { x, z, dirX: 0.912, dirZ: -0.41 }, long });

export const MARRAKESH: OwnPits = {
  taken: [PITS, CONTROL, ANNEXE, HALL, ...HOUSES],
  trucks: [row(72, 90, 44), row(61, 40, 44), row(50, -9, 44)],
  tents: [row(91, 88, 33), row(80, 38, 40), row(69, -10, 40), row(104, 45, 33), row(88, 158, 40), row(104, 156, 34), row(94, -40, 33), lot([250, -196], [217, -188], 0)],
  cars: [row(110, 118, 40), row(103, 122, 40), ...[0, 1, 2, 3].map((k) => field(-250 + k * 5, -330 + k * 11, 62)), ...[0, 1, 2, 3].map((k) => field(-215 + k * 5, -255 + k * 11, 62))],
};

/** Garages under a floor of suites with a balcony, all under one roof that bends down to the back (m). */
const BUILDING = { bays: 24, door: 3.4, floor: 4.2, recess: 2.4, glass: 1.8, eaves: 8.4, crown: 10.6 };
/** Paving from the edge of the pit lane to the garages, along this stretch of it (m). */
const PAVED = { from: 128, to: 362, across: 8.4, step: 6 };
/** Along the start straight (m): the tall boards, and the lamps. */
const BOARDS = [-128, -96, -64, -32];
const GANTRY = 176;

export function marrakeshRace(track: Track): { group: THREE.Group; solids: Solid[] } {
  const faces = new FlatBuilder();
  const heightAt = (x: number, z: number) => track.heightAt(x, z);
  const site = ({ frame }: { frame: Frame }) => new Site(frame, faces, heightAt);
  garages(site(PITS), PITS);
  control(site(CONTROL), CONTROL);
  annexe(site(ANNEXE), ANNEXE);
  hall(site(HALL), HALL);
  HOUSES.forEach((h) => house(site(h), h));
  const paint = new FlatBuilder();
  const words = new FlatBuilder();
  strip(track, faces, paint);
  gantry(track, faces);
  besideStraight(track, faces);
  runOff(track, paint, words);
  const built = finished(track, faces, PAVED, 'Marrakesh');
  built.group.add(layer(paint, 'Paint', 2), layer(words, 'Markings', 5));
  return built;
}

function garages(s: Site, { long, deep }: Lot): void {
  const { bays, door, floor, recess, glass, eaves, crown } = BUILDING;
  const bay = long / bays;
  // The ground falls 2 m from end to end: the building steps down with it, every four garages.
  const levels = Array.from({ length: bays / 4 }, (_, k) => s.ground(k * 4 * bay, (k + 1) * 4 * bay, -1, 2).hi);
  const colours = [ORANGE, BLUE, RED, GREEN, WHITE, MAROON];
  levels.forEach((y, k) => {
    const [u0, u1] = [k * 4 * bay, (k + 1) * 4 * bay];
    const [um, wide] = [(u0 + u1) / 2, u1 - u0];
    s.box(um, (recess + deep) / 2, y - 2.5, [wide, deep - recess, floor + 2.5], WHITE);
    // The balcony, and the floor of glass behind it.
    s.box(um, deep / 2, y + floor, [wide, deep, 0.4], '#c9ccca');
    s.box(um, (glass + deep) / 2, y + floor + 0.4, [wide, deep - glass, eaves - floor - 0.4], GLASS);
    s.box(um, -0.02, y + floor - 0.75, [wide, 0.16, 0.95], DARK);
    s.box(um, 0.1, y + floor + 1.4, [wide, 0.08, 0.08], STEEL);
    s.box(um, 0.1, y + floor + 0.9, [wide, 0.05, 0.05], STEEL);
    for (let i = 0; i < 4; i++) {
      const u = u0 + (i + 0.5) * bay;
      const n = k * 4 + i;
      s.box(u, recess - 0.05, y, [bay - 0.7, 0.14, door], hash2(n, 5) > 0.35 ? DARK : '#d9dcda');
      s.box(u, -0.12, y + floor - 0.62, [bay * 0.62, 0.08, 0.66], colours[n % colours.length]!);
      s.box(u0 + i * bay, 0.15, y - 0.5, [0.22, 0.22, eaves + 0.5], WHITE);
      s.box(u, glass - 0.06, y + floor + 0.4, [0.16, 0.12, eaves - floor - 0.4], WHITE);
      s.box(u0 + i * bay, glass - 0.06, y + floor + 0.4, [0.3, 0.12, eaves - floor - 0.4], WHITE);
      s.box(u, deep + 0.05, y, [2.6, 0.1, 2.6], GLASS);
      s.box(u, deep + 0.05, y + floor + 1.2, [bay - 2, 0.1, 1.6], GLASS);
    }
    // The roof: a white shell from its lip over the balcony to the back.
    const N = 6;
    const rib = (i: number): [v: number, y: number] => {
      const t = i / N;
      return [-1.6 + (deep + 2.6) * t, y + eaves + (crown - eaves) * Math.sin(Math.PI * (0.12 + 0.88 * t)) - 0.6 * t];
    };
    for (let i = 0; i < N; i++) {
      const [[v0, h0], [v1, h1]] = [rib(i), rib(i + 1)];
      s.faces.quad(s.p(u1 - 0.12, v0, h0), s.p(u0 + 0.12, v0, h0), s.p(u0 + 0.12, v1, h1), s.p(u1 - 0.12, v1, h1), i % 2 ? '#e8eae8' : WHITE);
      for (const u of [u0 + 0.12, u1 - 0.12]) s.faces.quad(s.p(u, v0, y + eaves - 0.1), s.p(u, v1, y + eaves - 0.1), s.p(u, v1, h1), s.p(u, v0, h0), FOLD);
    }
    s.box(um, -1.6, rib(0)[1] - 0.4, [wide - 0.2, 0.16, 0.5], WHITE);
  });
}

/** Race control: two floors, and a round room under a white dome. */
function control(s: Site, { long, deep }: Lot): void {
  const y = s.ground(0, long, 0, deep).hi;
  s.box(long / 2, deep / 2, y - 2, [long, deep, 10.4], WHITE, FOLD);
  for (const from of [1.2, 5]) {
    for (const v of [-0.04, deep + 0.04]) s.box(long / 2, v, y + from, [long - 1.4, 0.12, 1.9], GLASS);
    for (const u of [-0.04, long + 0.04]) s.box(u, deep / 2, y + from, [0.12, deep - 1.6, 1.9], GLASS);
  }
  const [x, z] = s.at(long / 2, deep / 2 - 1);
  turned(s.faces, x, z, y + 8.4, [[4.6, 0], [4.6, 0.5]], 14, WHITE);
  turned(s.faces, x, z, y + 8.9, [[4.4, 0], [4.9, 1.9]], 14, GLASS);
  turned(s.faces, x, z, y + 10.8, [[5.6, 0], [5.4, 0.5], [3.4, 1.5], [0, 2]], 14, WHITE);
}

/** White marquees, one for each garage, open to the pit lane. */
function annexe(s: Site, { long, deep }: Lot): void {
  const count = Math.round(long / 8.5);
  const bay = long / count;
  for (let i = 0; i < count; i++) {
    const [u0, u1] = [i * bay + 0.3, (i + 1) * bay - 0.3];
    const y = s.ground(u0, u1, 0, deep).hi;
    s.box((u0 + u1) / 2, deep / 2 + 0.8, y - 1.5, [u1 - u0, deep - 1.6, 5.1], FOLD);
    s.box((u0 + u1) / 2, 0.7, y, [u1 - u0 - 0.8, 0.14, 3.1], DARK);
    s.hipRoof([u0 - 0.2, u1 + 0.2], [-0.2, deep + 0.2], y + 3.6, 2.4, 0, TENT);
  }
}

function hall(s: Site, { long, deep }: Lot): void {
  const { lo, hi } = s.ground(0, long, 0, deep);
  const [walls, ridge, half] = [hi + 6, hi + 10.5, long / 2];
  s.box(half, deep / 2, lo - 1, [long, deep, walls - lo + 1], WHITE);
  const N = 10;
  for (let i = 0; i < N; i++) {
    const [v0, v1] = [(deep * i) / N, (deep * (i + 1)) / N];
    const colour = i % 2 ? '#e6e9e8' : TENT;
    s.faces.quad(s.p(-0.6, v0, walls), s.p(half, v0, ridge), s.p(half, v1, ridge), s.p(-0.6, v1, walls), colour);
    s.faces.quad(s.p(half, v0, ridge), s.p(long + 0.6, v0, walls), s.p(long + 0.6, v1, walls), s.p(half, v1, ridge), colour);
    for (const u of [-0.05, long + 0.05]) {
      s.box(u, v0 + 0.3, lo - 1, [0.3, 0.4, walls - lo + 1], STEEL);
      s.box(u, (v0 + v1) / 2, hi + 0.2, [0.12, deep / N - 3, 3], i % 3 ? GLASS : BLUE);
    }
  }
  for (const v of [0, deep]) s.faces.tri(s.p(0, v, walls), s.p(long, v, walls), s.p(half, v, ridge), FOLD);
}

function house(s: Site, { long, deep }: Lot): void {
  const { lo, hi } = s.ground(0, long, 0, deep);
  s.box(long / 2, deep / 2, lo - 0.5, [long, deep, hi - lo + 3.7], WHITE);
  // The ridge runs along the longer side.
  const [y, m] = [hi + 3.2, long / 2];
  s.faces.quad(s.p(-0.4, -0.4, y), s.p(m, -0.4, y + 1.7), s.p(m, deep + 0.4, y + 1.7), s.p(-0.4, deep + 0.4, y), GREY);
  s.faces.quad(s.p(m, -0.4, y + 1.7), s.p(long + 0.4, -0.4, y), s.p(long + 0.4, deep + 0.4, y), s.p(m, deep + 0.4, y + 1.7), '#a3aaae');
  for (const v of [0, deep]) s.faces.tri(s.p(0, v, y), s.p(long, v, y), s.p(m, v, y + 1.6), WHITE);
  for (let v = 2; v < deep - 1; v += 3) for (const u of [-0.03, long + 0.03]) s.box(u, v, hi + 0.9, [0.1, 1.5, 1.3], GLASS);
}

/** Between the straight and the pit lane: a brick path, lawns, the flag as a bed of flowers, a blue round bed, and flagpoles. */
function strip(track: Track, faces: FlatBuilder, paint: FlatBuilder): void {
  const lane = track.paths.pit!;
  const { main } = track.paths;
  const barriers = barriersOf(track, runoff.width);
  const UP = 0.07;
  /** From the pit lane's edge to the back of the straight's wall, as metres from the middle of the lane towards the straight. */
  const NEAR = lane.width / 2 + 0.7;
  const far = (s: number) => {
    const { s: along, dist, lateral } = main.project(...lane.pointAt(s));
    return dist - (lateral > 0 ? barriers.right : barriers.left)[main.indexAt(along)]! - 0.7;
  };
  const at = (s: number, across: number, up = UP): V3 => {
    const [x, z] = lane.pointAt(s, across);
    return [x, track.heightAt(x, z) + up, z];
  };
  // Both halfway between two of the teams' places on the pit wall.
  const FLAG = 268.3;
  const ROUND = 286.8;
  for (let s = 132; s < 352; s += 4) {
    const [a, b] = [far(s), far(s + 4)];
    if (Math.min(a, b) < NEAR + 1.2) continue;
    const path = 1.3;
    paint.quad(at(s, a), at(s + 4, b), at(s + 4, b - path), at(s, a - path), BRICK);
    paint.quad(at(s, a - path), at(s + 4, b - path), at(s + 4, NEAR), at(s, NEAR), LAWN);
  }
  const [flagFar, half] = [far(FLAG) - 0.3, 5];
  const middle = (NEAR + flagFar) / 2;
  const corner = (s: number, across: number) => at(s, across, UP + 0.12);
  paint.quad(corner(FLAG - half, flagFar), corner(FLAG + half, flagFar), corner(FLAG + half, NEAR), corner(FLAG - half, NEAR), RED);
  const r = (flagFar - NEAR) * 0.45;
  const tip = (k: number): [number, number] => [FLAG + Math.sin((k * 4 * Math.PI) / 5) * r, middle + Math.cos((k * 4 * Math.PI) / 5) * r];
  for (let k = 0; k < 5; k++) stroke(paint, tip(k), tip(k + 1), r * 0.16, (s, across) => at(s, across, UP + 0.2), GREEN);
  for (let k = 0; k < 12; k++) {
    const p = (i: number, q: number): V3 => at(ROUND + Math.cos((i / 12) * 2 * Math.PI) * q * 1.5, middle + Math.sin((i / 12) * 2 * Math.PI) * q, UP + 0.12);
    paint.tri(p(k, r * 1.1), p(k + 1, r * 1.1), at(ROUND, middle, UP + 0.14), k % 2 ? BLUE : '#5cb8dc');
  }
  // Every other one flies the flag.
  for (let s = 141, k = 0; s < 345; s += 18.5, k++) {
    const [x, y, z] = at(s + 9, far(s + 9) - 1, 0);
    faces.box([x, y - 0.3, z], 0.22, [1, 0.9, 1], '#c98d68');
    faces.box([x, y, z], 0, [0.12, 11, 0.12], '#e2e4e4');
    const cloth = k % 2 ? [GREEN, WHITE, BLUE][k % 3]! : RED;
    faces.quad([x, y + 8.6, z], [x + 0.5, y + 8.4, z - 3], [x + 0.5, y + 10.4, z - 3], [x, y + 10.8, z], cloth);
    if (!(k % 2)) faces.box([x + 0.27, y + 9.2, z - 1.5], 0.16, [0.16, 0.8, 0.8], GREEN);
  }
}

/** A line painted between two places that `at` finds. */
function stroke(faces: FlatBuilder, [a0, b0]: readonly [number, number], [a1, b1]: readonly [number, number], half: number, at: (a: number, b: number) => V3, colour: string): void {
  const l = Math.hypot(a1 - a0, b1 - b0) || 1;
  const [na, nb] = [(-(b1 - b0) / l) * half, ((a1 - a0) / l) * half];
  faces.quad(at(a0 + na, b0 + nb), at(a1 + na, b1 + nb), at(a1 - na, b1 - nb), at(a0 - na, b0 - nb), colour);
}

/** Letters standing at (u, v) on a site, to be read from in front of it, or from behind. */
export function letters(s: Site, word: string, u: number, v: number, y: number, high: number, colour: string, upright = false): void {
  const way = v < 0 ? -1 : 1;
  strokes(word, high, (a, b) => {
    const place = (p: number, q: number): V3 => (upright ? s.p(u - way * q, v, y + p) : s.p(u + way * p, v, y + q));
    const off = high / 2;
    stroke(s.faces, [a[0], a[1] - off], [b[0], b[1] - off], high * 0.085, place, colour);
  });
}

/** Over the end of the straight, before turn 1. */
function gantry(track: Track, faces: FlatBuilder): void {
  const { main } = track.paths;
  const barriers = barriersOf(track, runoff.width);
  const i = main.indexAt(GANTRY);
  const [left, right] = [barriers.left[i]! + 1.1, barriers.right[i]! + 1.1];
  const { tx, tz } = main.sample(GANTRY);
  const [x, z] = main.pointAt(GANTRY, right);
  // From the right to the left, so that whoever drives up to it is in front of it.
  const s = new Site({ x, z, dirX: tz, dirZ: -tx }, faces, (px, pz) => track.heightAt(px, pz));
  const long = left + right;
  const road = track.heightAt(...main.pointAt(GANTRY));
  const [low, high, deep] = [road + 6.2, 2.6, 2.2];
  for (const u of [0, long]) s.box(u, 0, s.g(u, 0) - 0.5, [0.8, deep, low + high - s.g(u, 0) + 0.5], BLUE);
  s.box(long / 2, 0, low, [long + 0.8, deep, high], BLUE);
  s.faces.quad(s.p(0, -deep / 2, low), s.p(long, -deep / 2, low), s.p(long, deep / 2, low), s.p(0, deep / 2, low), DARK);
  for (const v of [-deep / 2 - 0.04, deep / 2 + 0.04]) letters(s, 'MARRAKECH', long / 2, v, low + high / 2, 1.25, WHITE);
}

/** Across from the pits: tall boards on scaffolding with the country's name, and street lamps all along. */
function besideStraight(track: Track, faces: FlatBuilder): void {
  const { main } = track.paths;
  const barriers = barriersOf(track, runoff.width);
  const pits = Math.sign(main.project(...track.paths.pit!.pointAt(250)).lateral);
  const out = (s: number, more: number) => -pits * ((pits > 0 ? barriers.left : barriers.right)[main.indexAt(main.wrap(s))]! + more);
  BOARDS.forEach((s, k) => {
    const at = main.wrap(s);
    const { tx, tz } = main.sample(at);
    const [x, z] = main.pointAt(at, out(s, 5.5));
    const board = new Site({ x: x - tx * 3.5 * -pits, z: z - tz * 3.5 * -pits, dirX: tx * -pits, dirZ: tz * -pits }, faces, (px, pz) => track.heightAt(px, pz));
    const y = board.g(3.5, 0);
    const [paint, ink] = k % 2 ? [WHITE, BLUE] : [MAROON, WHITE];
    board.box(3.5, 0.2, y + 0.8, [7, 0.3, 9.6], paint);
    for (const u of [0.4, 3.5, 6.6]) {
      board.box(u, 0.6, y - 0.5, [0.14, 0.14, 10.6], STEEL);
      board.beam([u, 3, y - 0.3], [u, 0.7, y + 7], 0.12, STEEL);
    }
    letters(board, k % 2 ? 'MAROC' : 'MOROCCO', 3.5, -0.02, y + 5.6, k % 2 ? 1.5 : 1.25, ink, true);
  });
  const free = new Room(track, barriers);
  for (const [from, to, side] of [[-140, 170, -pits], [1330, 1730, 1], [2150, 2590, 1]] as const)
    for (let s = from; s < to; s += 38) {
      const at = main.wrap(s);
      const wall = (side > 0 ? barriers.right : barriers.left)[main.indexAt(at)]!;
      const { tx, tz } = main.sample(at);
      const [x, z] = main.pointAt(at, side * (wall + 2.2));
      if (!free.free(x, z, 0.4)) continue;
      const y = track.heightAt(x, z);
      faces.box([x, y - 0.4, z], 0, [0.2, 9.4, 0.2], '#5b5148');
      const [ax, az] = main.pointAt(at, side * (wall - 0.2));
      faces.wall([x, y + 8.9, z], [ax, y + 9.3, az], 0.14, 0.14, '#5b5148');
      faces.box([ax, y + 9.2, az], Math.atan2(tx, tz), [0.9, 0.14, 0.35], '#d8d9d4');
    }
}

/** Paint on the tarmac beside the corners: a white band with red words at turn 1, blue with a green edge at the slow corners. */
function runOff(track: Track, paint: FlatBuilder, words: FlatBuilder): void {
  const { main } = track.paths;
  const barriers = barriersOf(track, runoff.width);
  const pit = track.paths.pit!;
  const lift = roadLift('main') + 0.015;
  const at = (s: number, lateral: number, up = 0): V3 => {
    const along = main.wrap(s);
    const [x, z] = main.pointAt(along, lateral);
    return [x, track.heightOn('main', along, x, z) + lift + up, z];
  };
  const depth = (s: number, side: Side) => {
    const along = main.wrap(s);
    const half = main.halfAt(along);
    return Math.min(apronBeside(track, along, side), (side > 0 ? barriers.right : barriers.left)[main.indexAt(along)]! - half);
  };
  /** Between two distances from the edge of the road, wherever there is that much tarmac and no pit lane. */
  const band = (from: number, to: number, side: Side, inner: number, outer: (s: number) => number, colour: string) => {
    for (let s = from; s < to; s += 3) {
      const [a, b] = [outer(s), outer(s + 3)];
      if (Math.min(a, b) <= inner + 0.2) continue;
      const [h0, h1] = [main.halfAt(main.wrap(s)), main.halfAt(main.wrap(s + 3))];
      const corners = [at(s, side * (h0 + inner)), at(s + 3, side * (h1 + inner)), at(s + 3, side * (h1 + b)), at(s, side * (h0 + a))] as const;
      if (corners.some(([x, , z]) => pit.project(x, z).dist < pit.width / 2 + 0.6)) continue;
      paint.quad(...corners, colour);
    }
  };
  const turns = (track.def.data as { turns: { number: number; s: number }[] }).turns;
  const where = (n: number) => turns.find(({ number }) => number === n)!.s;
  /** The outside of a corner. */
  const outside = (s: number): Side => {
    let bend = 0;
    for (let d = -20; d <= 20; d += 4) bend += main.ks[main.indexAt(main.wrap(s + d))]!;
    return bend > 0 ? -1 : 1;
  };
  const one = where(1);
  const side = outside(one);
  const wide = (s: number) => Math.min(6, depth(s, side) - 0.4);
  band(one - 90, one + 90, side, 1.7, wide, '#eceae4');
  for (const off of [-42, 0, 42]) {
    const s = one + off;
    const room = Math.min(wide(s - 12), wide(s), wide(s + 12));
    if (room < 4) continue;
    const half = main.halfAt(main.wrap(s));
    // Read from the road, looking out: to the right is the way the lap goes on the left of the road, and back on its right.
    strokes('MAROC', 2.6, (a, b) => stroke(words, a, b, 0.25, (right, up) => at(s - side * right, side * (half + 2.5 + up), 0.02), RED));
  }
  for (const n of [3, 7, 8, 10, 11]) {
    const s = where(n);
    const out = outside(s);
    band(s - 54, s + 54, out, 1.5, (q) => Math.min(3, depth(q, out) - 0.3), '#5fae4a');
    band(s - 54, s + 54, out, 3, (q) => depth(q, out) - 0.6, n % 2 ? RED : '#1f6fb0');
  }
}

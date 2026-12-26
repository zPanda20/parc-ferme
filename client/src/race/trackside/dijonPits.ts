/**
 * What people built around Dijon-Prenois: the pit building and its tower, the club house, the small buildings, tents
 * and gantries. Outlines are read off the French mapping agency's aerial photo and heights off its laser survey, both
 * to about half a metre; looks come from photos (docs/tracks.md). Without the real ones' sponsors and logos.
 */
import type { Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import { FlatBuilder, hash2, Site, type Frame } from './build';
import type { UnderpassPlan } from './underpass';

type Point = [x: number, z: number];

/** Which way the start straight runs. Everything here is in metres along it from the start line (a), and right of it (b). */
const WAY: Point = [0.70748, -0.70673];
const at = (a: number, b: number): Point => [a * WAY[0] - b * WAY[1], a * WAY[1] + b * WAY[0]];

/** A rectangle right of the straight, with its front to the track. */
const right = (a0: number, a1: number, b0: number, b1: number): { frame: Frame; long: number; deep: number } => {
  const [x, z] = at(a0, b0);
  return { frame: { x, z, dirX: WAY[0], dirZ: WAY[1] }, long: a1 - a0, deep: b1 - b0 };
};
/** The same left of it, where the front runs the other way. */
const left = (a0: number, a1: number, b0: number, b1: number): { frame: Frame; long: number; deep: number } => {
  const [x, z] = at(a1, b1);
  return { frame: { x, z, dirX: -WAY[0], dirZ: -WAY[1] }, long: a1 - a0, deep: b1 - b0 };
};
/** One that is turned, by its middle and in degrees. */
const turned = (a: number, b: number, long: number, deep: number, degrees: number): { frame: Frame; long: number; deep: number } => {
  const angle = Math.atan2(WAY[1], WAY[0]) + (degrees * Math.PI) / 180;
  const [dirX, dirZ] = [Math.cos(angle), Math.sin(angle)];
  const [x, z] = at(a, b);
  return { frame: { x: x - (dirX * long) / 2 + (dirZ * deep) / 2, z: z - (dirZ * long) / 2 - (dirX * deep) / 2, dirX, dirZ }, long, deep };
};

const CLADDING = '#c3c8cc';
const SLATS = '#8b96a1';
const ROOF = '#7f8a92';
const WHITE = '#e9ebea';
const BLUE = '#2a4f8f';
const GLASS = '#5d86ad';
const DARK = '#23272d';
const STEEL = '#6d7680';
const RAIL = '#b23a35';
const TENT = '#f6f6f2';
const APRON = '#85878a';

const BUILDINGS = {
  /** One floor, by the way into the pit lane. */
  low: right(-259, -209.5, 32, 43.2),
  /** Garages, and a floor over them. */
  long: right(-209, -24, 32, 51),
  tower: right(-24, -8.5, 29.5, 51),
  wing: right(-24, -8.5, 51, 59.5),
  club: right(5, 18.5, 28, 42),
  shop: turned(21.3, 22.6, 9.2, 8.8, 45),
  toilets: right(-152, -134, 78, 86.5),
  hut: right(99, 109.5, 21.5, 27.5),
  hall: right(101.5, 109.5, 27.5, 33),
  karts: left(229.5, 272, -58.5, -44.5),
  workshop: left(405, 432, -58, -46.5),
  gateLeft: left(-146, -131.5, -74, -71),
  gateRight: left(-119, -106.5, -74, -70),
  square: turned(-109, -114, 8, 9, -28),
  marquee: turned(-77.5, 117, 10.5, 10.5, 45),
};
/** Six-sided tents beside the kart track, by their middles, and how far their corners are from those. */
const HEXAGONS = { middles: [[120.5, -49], [131.5, -42.5], [120.5, -36]] as Point[], reach: 7 };
/** Over the road: from where to where, and what colour the board on it is. */
const GANTRIES = [
  { a: -369.5, from: -12.6, to: 18.6, colour: BLUE },
  { a: 226.5, from: -13, to: 13, colour: DARK },
];
/** From its stairs outside the lap to those on the mound, how far it is above the ground there, and how far the stairs reach (m). */
const FOOTBRIDGE = { from: [-316.8, 161.5] as Point, to: [-318.6, 191.5] as Point, high: 6.2, wide: 2.2, climb: 7.5, down: 9.5 };
/** Floors of the pit building (m). */
const PITS = { bay: 5.6, door: 3.5, floor: 4.7, top: 8.3, tower: 14.5 };

const line = (...points: Point[]): Point[] => points.map(([a, b]) => at(a, b));

/** The way in: a road under the start straight. Measured, like the buildings, but 2 m longer at the pit exit, which is a little wider here. */
export const DIJON_UNDERPASS: UnderpassPlan = { middle: at(44, 0), way: [-WAY[1], WAY[0]], ramps: [-58, 58], tunnel: [-12.6, 15.6], deep: 5.2 };

export const DIJON = {
  taken: Object.values(BUILDINGS),
  paved: [
    { line: line([-330, 76], [-4, 76]), wide: 48 },
    { line: line([-478, 57], [-333, 57]), wide: 42 },
    { line: line([-350, -39.5], [-157, -39.5]), wide: 36 },
    { line: line([-4, 47], [34, 47]), wide: 22 },
    { line: line([-140, -84], [-140, -28]), wide: 15 },
  ],
  trucks: [right(-318, -262, 84, 98), right(-248, -196, 84, 98), right(-128, -96, 84, 98)],
  tents: [right(-186, -160, 85, 98)],
  cars: [
    right(-400, -345, 72, 77), right(-94, -62, 78, 83), right(-54, -28, 84, 89), right(-54, -28, 92, 97), right(-112, -28, 53.5, 58.5),
    left(-345, -165, -57, -52), left(-345, -165, -49, -44), left(-345, -165, -38, -33), left(-345, -230, -29, -24),
    right(100, 200, 62, 67), right(100, 200, 74, 79), right(100, 204, 86, 91), right(112, 196, 98, 103),
  ],
  terraces: [
    // Above La Bretelle, and inside the way out of Villeroy.
    { line: line([-160, 146], [-140, 131], [-122, 127], [-105, 131], [-80, 146], [-58, 163]), rows: 5 },
    { line: line([-200, 150], [-172, 150]), rows: 5 },
    { line: line([260, 192], [320, 192]), rows: 4 },
  ],
  crowds: [
    line([-40, 190], [-15, 214], [15, 236], [50, 252], [90, 255]),
    line([330, 187], [380, 178], [415, 160], [436, 130], [440, 95], [432, 55]),
    line([75, -21], [215, -21]),
  ],
};

export function dijonPits(track: Track): { group: THREE.Group; solids: Solid[] } {
  const faces = new FlatBuilder();
  const lane = track.paths.pit!;
  /** The garages stand level with the pit lane beside them. */
  const levelAt = (x: number, z: number) => {
    const { s } = lane.project(x, z);
    return track.heightOn('pit', s, ...lane.pointAt(s, 0));
  };
  const groundAt = (x: number, z: number) => track.heightAt(x, z);
  const on = ({ frame, long, deep }: (typeof BUILDINGS)['low'], heightAt = groundAt) => ({ s: new Site(frame, faces, heightAt), long, deep });

  pitBuilding(on(BUILDINGS.low, levelAt).s, on(BUILDINGS.long, levelAt).s, on(BUILDINGS.tower, levelAt).s, on(BUILDINGS.wing, levelAt).s);
  clubHouse(on(BUILDINGS.club).s);

  const plain = (b: (typeof BUILDINGS)['low'], high: number, wall: string, roof: string, glazed = false) => {
    const { s, long, deep } = on(b);
    const { lo, hi } = s.ground(0, long, 0, deep);
    s.box(long / 2, deep / 2, lo - 0.5, [long, deep, hi - lo + 0.5 + high], wall, roof);
    s.box(long / 2, deep / 2, hi + high, [long + 0.5, deep + 0.5, 0.3], roof);
    if (glazed) s.box(long / 2, deep / 2, hi + 0.9, [long - 1.6, deep + 0.12, Math.min(1.7, high - 1.4)], GLASS);
  };
  plain(BUILDINGS.shop, 3.2, WHITE, STEEL, true);
  plain(BUILDINGS.toilets, 2.4, WHITE, ROOF);
  plain(BUILDINGS.hut, 2.4, WHITE, STEEL, true);
  plain(BUILDINGS.hall, 3.6, TENT, TENT);
  plain(BUILDINGS.square, 2.8, CLADDING, ROOF);
  plain(BUILDINGS.workshop, 4.6, '#d8cbb8', '#a4483c');
  // The kart track's club: two floors with windows all along.
  plain(BUILDINGS.karts, 6.8, CLADDING, ROOF);
  {
    const { s, long, deep } = on(BUILDINGS.karts);
    const { hi } = s.ground(0, long, 0, deep);
    for (const y of [hi + 0.8, hi + 4]) s.box(long / 2, deep / 2, y, [long - 2, deep + 0.12, 1.9], GLASS);
    s.box(long / 2, deep / 2, hi + 3.1, [long + 0.16, deep + 0.16, 0.5], BLUE);
  }
  // Roofs on posts over the way in.
  for (const b of [BUILDINGS.gateLeft, BUILDINGS.gateRight]) {
    const { s, long, deep } = on(b);
    const { lo, hi } = s.ground(0, long, 0, deep);
    s.box(long / 2, deep / 2, hi + 3.4, [long, deep, 0.45], BLUE, WHITE);
    for (const u of [0.4, long / 2, long - 0.4]) s.box(u, deep / 2, lo - 0.5, [0.25, 0.25, hi - lo + 4], STEEL);
    s.box(long / 4, deep / 2, lo, [2, 1.6, 2.6], WHITE);
  }
  // Tents.
  {
    const { s, long, deep } = on(BUILDINGS.marquee);
    const { lo, hi } = s.ground(0, long, 0, deep);
    s.box(long / 2, deep / 2, lo - 0.5, [long, deep, hi - lo + 3.2], TENT);
    s.hipRoof([-0.3, long + 0.3], [-0.3, deep + 0.3], hi + 2.7, 4.6, 0, '#fdfdfa');
  }
  for (const [a, b] of HEXAGONS.middles) {
    const [x, z] = at(a, b);
    const y = groundAt(x, z);
    const corner = (i: number, up: number): [number, number, number] => {
      const angle = ((i + 0.5) * Math.PI) / 3;
      const [cx, cz] = at(a + Math.sin(angle) * HEXAGONS.reach, b + Math.cos(angle) * HEXAGONS.reach);
      return [cx, y + up, cz];
    };
    for (let i = 0; i < 6; i++) {
      // The cloth hangs in a curve from its mast.
      const [p, q] = [corner(i, 2.6), corner(i + 1, 2.6)];
      const inner = ([px, , pz]: [number, number, number]): [number, number, number] => [x + (px - x) * 0.4, y + 3.9, z + (pz - z) * 0.4];
      faces.quad(q, p, inner(p), inner(q), i % 2 ? TENT : '#ececea');
      faces.tri(inner(q), inner(p), [x, y + 7.2, z], i % 2 ? '#fdfdfa' : TENT);
      faces.wall(corner(i, -0.5), [corner(i, 0)[0] + 0.12, y - 0.5, corner(i, 0)[2]], 3.1, 0.12, STEEL);
    }
  }
  for (const { a, from, to, colour } of GANTRIES) gantry(faces, track, a, from, to, colour);
  footbridge(faces, track);

  // Tarmac from the pit lane to the garages.
  const paving = new FlatBuilder();
  const { a0, a1, b1, step } = { a0: -258, a1: 2, b1: 32.2, step: 5 };
  const side = Math.sign((track.def.data as { pitBoxes: { side: number } }).pitBoxes.side);
  for (let a = a0; a < a1; a += step) {
    const edge = (u: number, far: boolean): [number, number, number] => {
      const { s } = lane.project(...at(u, 18));
      const [x, z] = far ? at(u, b1) : lane.pointAt(s, side * lane.halfAt(s));
      return [x, track.heightOn('pit', s, ...lane.pointAt(s, 0)) + 0.03, z];
    };
    paving.quad(edge(a, false), edge(a + step, false), edge(a + step, true), edge(a, true), APRON);
  }

  const group = new THREE.Group();
  group.name = 'DijonPits';
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  for (const builder of [faces, paving]) {
    const mesh = new THREE.Mesh(builder.build(), material);
    mesh.castShadow = builder === faces;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return { group, solids: [{ positions: new Float32Array(faces.positions), index: null }] };
}

/** A row of garages. Some of their doors are open, and some half down. */
function garages(s: Site, long: number, deep: number, high: number): void {
  const bays = Math.round(long / PITS.bay);
  const bay = long / bays;
  for (let i = 0; i < bays; i++) {
    const [u, um] = [i * bay, (i + 0.5) * bay];
    const { lo, hi } = s.ground(u, u + bay, 0, 4);
    s.box(um, (deep + 0.5) / 2, lo - 2, [bay, deep - 0.5, hi - lo + 2 + high], WHITE);
    s.box(um, 0.42, hi, [bay - 0.8, 0.12, PITS.door], DARK);
    const shut = hash2(i, Math.round(long));
    if (shut > 0.5) s.box(um, 0.34, hi + (shut > 0.75 ? 0 : PITS.door / 2), [bay - 0.9, 0.1, shut > 0.75 ? PITS.door : PITS.door / 2], CLADDING);
    s.box(u, 0.25, lo - 0.5, [0.5, 0.5, hi - lo + 0.5 + high], BLUE);
    s.box(um, deep + 0.03, hi, [bay - 1.4, 0.12, 3.2], i % 3 ? CLADDING : DARK);
  }
}

function pitBuilding(low: Site, long: Site, tower: Site, wing: Site): void {
  const { floor, top } = PITS;
  const [lowLong, longLong, towerLong] = [49.5, 185, 15.5];
  garages(low, lowLong, 11.2, floor);
  low.box(lowLong / 2, 5, low.ground(0, lowLong, 0, 4).hi + floor, [lowLong, 12.6, 0.35], DARK, '#4b5157');

  garages(long, longLong, 19, floor);
  // The ground slopes, so the floor above goes up in three steps.
  const parts = 3;
  for (let i = 0; i < parts; i++) {
    const [u0, u1] = [(i * longLong) / parts, ((i + 1) * longLong) / parts];
    const um = (u0 + u1) / 2;
    const y = long.ground(u0, u1, 0, 4).hi + floor;
    const [size, up] = [u1 - u0, top - floor];
    long.box(um, 9.5, y - 0.3, [size, 19, up + 0.3], CLADDING, ROOF);
    long.box(um, 9.5, y - 0.35, [size, 19.3, 0.7], BLUE);
    // The roof stands out over the pit lane.
    long.box(um, 8.6, y + up, [size + 0.2, 21.4, 0.35], SLATS, ROOF);
    for (let u = u0 + 1.4; u < u1 - 2; u += 4.1) {
      long.box(u + 1.4, 0, y + 1, [3.2, 0.14, 1.7], GLASS);
      if (hash2(Math.round(u), 4) > 0.35) long.box(u + 1.4, 19, y + 1.5, [1.1, 0.14, 1.1], GLASS);
    }
    for (let u = u0 + 5; u < u1 - 4; u += 12) long.box(u, 8 + hash2(Math.round(u), 9) * 6, y + up + 0.3, [1.6, 1.6, 0.8], CLADDING);
  }
  // Stairs down to the paddock.
  for (const u of [45, 112]) {
    const y = long.ground(u, u + 1, 18, 26).lo;
    for (let k = 0; k < 6; k++) long.box(u, 19.8 + k * 1.3, y - 0.5, [3, 1.3, 0.5 + (floor * (6 - k)) / 6], STEEL);
  }

  // The tower: white below, grey on top, with rows of windows on all sides.
  const ground = tower.ground(0, towerLong, 0, 4).hi;
  const lo = tower.ground(0, towerLong, 0, 21).lo - 1;
  tower.box(towerLong / 2, 10.75, lo, [towerLong, 21.5, ground + top - lo], WHITE, ROOF);
  tower.box(5, 10.75, ground + top, [10, 21.5, 3.1], WHITE);
  tower.box(5, 10.75, ground + top + 3.1, [10.3, 21.8, PITS.tower - top - 3.1], SLATS, ROOF);
  for (const [y, u, wide] of [[1, towerLong / 2, towerLong], [5.5, towerLong / 2, towerLong], [9.2, 5, 10], [12, 5, 10.3]] as const) {
    tower.box(u, 10.75, ground + y, [wide - 1.4, 21.94, 1.7], GLASS);
    tower.box(u, 10.75, ground + y, [wide + 0.16, 18, 1.7], GLASS);
  }
  tower.box(towerLong / 2, 10.75, ground + 4.3, [towerLong + 0.2, 21.8, 0.6], BLUE);
  // A round-ish white stairwell on the side of the paddock, and aerials.
  tower.box(11.7, 17.5, ground + top, [3, 5.6, 5], WHITE, CLADDING);
  for (const [u, v, h] of [[2, 3, 5], [7.5, 18, 7], [8.5, 5, 3.5]] as const) tower.box(u, v, ground + PITS.tower, [0.12, 0.12, h], STEEL);
  tower.box(5, 1.2, ground + PITS.tower, [9.6, 0.1, 1], STEEL);

  const w = wing.ground(0, towerLong, 0, 8.5);
  wing.box(towerLong / 2, 4.25, w.lo - 0.5, [towerLong, 8.5, w.hi - w.lo + 0.5 + 7.7], CLADDING, ROOF);
  wing.box(towerLong / 2, 4.25, w.hi + 4.8, [towerLong - 3, 8.64, 1.9], GLASS);
  wing.box(towerLong / 2, 4.3, w.hi + 3.9, [towerLong + 0.2, 8.7, 0.55], BLUE);
}

/** The club house beside the pits: grey slats, two rows of blue windows, and a tall stairwell at one corner. */
function clubHouse(s: Site): void {
  const [long, deep] = [13.5, 14];
  const { lo, hi } = s.ground(0, long, 0, deep);
  s.box(long / 2, deep / 2, lo - 0.5, [long, deep, hi - lo + 3.5], WHITE);
  s.box(5.6, 7.2, hi + 3, [11, 11, 6], SLATS, ROOF);
  for (const y of [hi + 3.6, hi + 6.2]) {
    s.box(5.6, 7.2, y, [9.8, 11.16, 1.7], GLASS);
    s.box(5.6, 7.2, y, [11.16, 9.8, 1.7], GLASS);
    for (const u of [0.7, 4, 7.2, 10.5]) s.box(u, 7.2, y, [0.2, 11.24, 1.7], BLUE);
  }
  s.box(long / 2, deep / 2, hi + 2.7, [long + 0.3, deep + 0.3, 0.4], BLUE, ROOF);
  s.box(11.4, 11, lo, [4, 4, hi - lo + 11.7], '#97a2ad', ROOF);
  for (let u = 9.6; u < 13.4; u += 0.75) for (const v of [8.98, 13.02]) s.box(u, v, hi + 3, [0.12, 0.08, 8.5], '#76818c');
}

/**
 * The footbridge over the road that cuts the lap short, from the bank outside it to the mound inside. Where it stands is
 * measured, and so is its height at the mound; that it is steel, on a post at each end, is what its shadow looks like.
 */
function footbridge(faces: FlatBuilder, track: Track): void {
  const { from, to, high, wide, climb, down } = FOOTBRIDGE;
  const [x, z] = at(...from);
  const [x1, z1] = at(...to);
  const long = Math.hypot(x1 - x, z1 - z);
  const s = new Site({ x, z, dirX: (x1 - x) / long, dirZ: (z1 - z) / long }, faces, (px, pz) => track.heightAt(px, pz));
  const deck = Math.max(s.g(0, 0), s.g(long, 0)) + high;
  const half = wide / 2;
  s.box(long / 2, 0, deck - 0.5, [long, wide, 0.5], STEEL, '#a9aba8');
  for (const v of [-half, half]) {
    s.box(long / 2, v, deck, [long, 0.08, 0.16], RAIL);
    s.box(long / 2, v, deck + 1.05, [long, 0.1, 0.1], RAIL);
    for (let u = 0; u <= long + 0.01; u += long / 14) s.box(u, v, deck, [0.1, 0.1, 1.1], RAIL);
    for (const u of [0.6, long - 0.6]) s.box(u, v, s.g(u, v) - 0.5, [0.35, 0.35, deck - s.g(u, v)], STEEL);
  }
  /** Stairs from the deck at (u, v) to the ground, `run` metres along either axis. */
  const stairs = (u: number, v: number, du: number, dv: number) => {
    const run = Math.hypot(du, dv);
    const foot = s.g(u + du, v + dv);
    const count = Math.round((deck - foot) / 0.36);
    const [a, b] = [du / run, dv / run];
    for (let i = 0; i < count; i++) {
      const [t, y] = [(i + 0.5) / count, deck - ((i + 1) * (deck - foot)) / count];
      s.box(u + du * t, v + dv * t, y, [Math.abs(a) * (run / count + 0.05) + Math.abs(b) * wide, Math.abs(b) * (run / count + 0.05) + Math.abs(a) * wide, 0.14], '#a9aba8');
    }
    for (const side of [-half, half]) {
      const at0 = (t: number, up: number): [number, number, number] => [u + du * t - b * side, v + dv * t + a * side, deck + (foot - deck) * t + up];
      s.beam(at0(0, 1), at0(1, 1), 0.1, RAIL);
      s.beam(at0(0, -0.3), at0(1, -0.3), 0.26, STEEL);
      s.beam(at0(0.5, -0.3), at0(0.5, 1), 0.1, RAIL);
    }
  };
  stairs(half, half, 0, climb);
  stairs(long, 0, down, 0);
}

/** A gantry over the road with a board on both sides. `from` and `to` are metres right of the straight. */
function gantry(faces: FlatBuilder, track: Track, a: number, from: number, to: number, colour: string): void {
  const heightAt = (x: number, z: number) => track.heightAt(x, z);
  const [x, z] = at(a, from);
  // Across the road, `u` runs to the right of the straight.
  const s = new Site({ x, z, dirX: -WAY[1], dirZ: WAY[0] }, faces, heightAt);
  const long = to - from;
  const road = track.heightAt(...at(a, 0));
  const under = road + 6.2;
  for (const u of [0, long]) {
    const foot = s.g(u, 0) - 0.5;
    for (const v of [-0.5, 0.5]) s.box(u, v, foot, [0.3, 0.3, under + 1.6 - foot], STEEL);
  }
  for (const v of [-0.5, 0.5]) {
    for (const y of [under, under + 1.5]) s.box(long / 2, v, y, [long + 0.3, 0.16, 0.16], STEEL);
    const bays = Math.round(long / 2.2);
    for (let k = 0; k < bays; k++) {
      const [u0, u1] = [(k * long) / bays, ((k + 1) * long) / bays];
      s.beam([u0, v, under + (k % 2 ? 1.5 : 0.1)], [u1, v, under + (k % 2 ? 0.1 : 1.5)], 0.1, STEEL);
    }
  }
  s.box(12.6 - 0.3, 0, under - 0.1, [13, 1.3, 1.8], colour, WHITE);
}

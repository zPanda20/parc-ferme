/**
 * Burke Lakefront Airport in Cleveland: the terminal with its control tower, the hangars, parked planes, the aprons,
 * the paint on the runways, and on the lake the breakwater and the submarine USS Cod. Places, outlines and heights are
 * from the USGS laser survey of 2019, a few metres off at most. No photo was at hand: colours and details are our own.
 *
 * Everything is given as metres along the main runway from its western end, and metres to the south of its middle.
 */
import type { Track } from 'race-manager-3d-engine';
import { roadLift } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { FlatBuilder, hash2, Site, type V3 } from './build';
import type { Room } from './room';

const WAY = (32.119 / 180) * Math.PI;
/** Where the western end of the main runway is on the track. */
export const FRAME = { x: -733.2, z: 280.2, dirX: Math.cos(WAY), dirZ: -Math.sin(WAY) };

const WHITE = '#eceae4';
const CREAM = '#ded6c6';
const CONCRETE = '#c6c5bf';
const ROOF = '#b9bab7';
const BLUE = '#2b5c94';
const GLASS = '#3f5b6b';
const DOORS = '#a9b3ba';
const DARK = '#24282c';
const APRON = '#66696d';
const PARKING = '#5b5e62';
const PAINT = '#d9d9d2';
const YELLOW = '#d8ab2e';
const STONE = ['#9c9a93', '#8c8a83', '#a7a59d'];

type Rect = [from: number, to: number, north: number, south: number];

/** The terminal's main hall, with the wing and the hangar beside it, and what else stands along the apron. */
const HALL: Rect = [-73, -4, 322, 353];
const TOWER: Rect = [93, 102.5, 325, 338];
const BIG_HANGAR: Rect = [5, 57, 322, 355];
const ROUND_HANGAR: Rect = [356, 408, 339, 384];
const BUILDINGS: readonly Rect[] = [
  HALL, TOWER, BIG_HANGAR, ROUND_HANGAR,
  [-116, -83, 328, 350], [-83, -73, 330, 346], [-4, 5, 330, 353], [57, 93, 325, 340], [-156, -120, 304, 325],
  [242, 289, 388, 427], [194, 234, 387, 418], [356, 406, 326, 339], [624, 674, 307, 352], [2126, 2220, 236, 297],
];

/** Tarmac up to the edges of the runways, the taxiways and the apron of the track itself. The terminal and hangars stand at the back of it. */
const PAVED: readonly [rect: Rect, colour: string][] = [
  [[-165, 300, 312, 324], APRON],
  [[105, 345, 324, 384], APRON],
  [[300, 460, 230, 324], APRON],
  [[345, 460, 324, 340], APRON],
  [[610, 790, 230, 310], APRON],
  [[674, 740, 310, 345], APRON],
  [[2050, 2240, 208, 240], APRON],
  [[2060, 2126, 240, 300], APRON],
  [[-150, 105, 365, 470], PARKING],
  [[-83, 10, 354, 365], CONCRETE],
];

/** Jets, their noses to the west, and light planes: metres along and south, and which way the light ones point (degrees from east, clockwise). */
const JETS = [[289, 355], [712, 331], [703, 274], [232, 285], [179, 348], [230, 330], [231, 361], [182, 310]] as const;
const LIGHT = [[91, 299, 20], [113, 302, 200], [135, 334, 90], [310, 352, 180], [312, 328, 190], [183, 291, 170], [150, 411, 80], [440, 342, 100], [337, 263, 45]] as const;

const SUBMARINE = { from: [-249, 426], to: [-171, 374], wide: 8.3 } as const;
/** From the laser points: its two ends and how wide it is at the water. */
const BREAKWATER = { from: [-795, -455], to: [1812, -676], wide: 17, high: 3 } as const;
const WINDSOCK = { u: 1265, v: 80 } as const;

/** Is one of the airport's buildings within `margin` metres? */
export function besideBurke(x: number, z: number, margin: number): boolean {
  const [dx, dz] = [x - FRAME.x, z - FRAME.z];
  const [u, v] = [dx * FRAME.dirX + dz * FRAME.dirZ, dz * FRAME.dirX - dx * FRAME.dirZ];
  return BUILDINGS.some(([a, b, north, south]) => u > a - margin && u < b + margin && v > north - margin && v < south + margin);
}

export function burke(track: Track, room: Room, sea: number): THREE.Mesh[] {
  const flat = (faces: FlatBuilder) => new Site(FRAME, faces, () => 0);

  const near = new FlatBuilder();
  const site = flat(near);
  terminal(site);
  tower(site);
  hangars(site);
  windsock(site);
  const lake = new FlatBuilder();
  breakwater(flat(lake), sea);
  submarine(flat(lake), sea);

  const floor = new FlatBuilder();
  for (const [rect, colour] of PAVED) pave(flat(floor), rect, colour);
  const lines = new FlatBuilder();
  parkingLines(flat(floor));
  markings(flat(lines), track);

  const solid = [near, lake].map((faces) => {
    const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, shadowSide: THREE.BackSide }));
    mesh.name = 'Landmarks';
    mesh.castShadow = faces === near;
    mesh.receiveShadow = true;
    return mesh;
  });
  const ground = [floor, lines].map((faces, i) => {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 - i * 2, polygonOffsetUnits: -2 - i * 2 });
    const mesh = new THREE.Mesh(faces.build(), material);
    mesh.name = i === 0 ? 'Aprons' : 'Markings';
    mesh.receiveShadow = true;
    return mesh;
  });
  return [...solid, ...ground, ...planes(site, room)];
}

/** A box over a rectangle. */
export function block(s: Site, [a, b, north, south]: Rect, from: number, to: number, walls: string, top = ROOF): void {
  s.box((a + b) / 2, (north + south) / 2, from, [b - a, south - north, to - from], walls, top);
}

/** A band round a rectangle, a little proud of its walls. */
const band = (s: Site, [a, b, north, south]: Rect, from: number, to: number, colour: string, out = 0.06): void =>
  block(s, [a - out, b + out, north - out, south + out], from, to, colour, colour);

/** A low hall of glass under a wide flat roof, with two lanterns on it, and its wings. */
function terminal(s: Site): void {
  const roof = ([a, b, north, south]: Rect, y: number, out: number) => block(s, [a - out, b + out, north - out, south + out], y, y + 0.7, WHITE, '#d5d6d3');
  block(s, HALL, -0.4, 4.6, CREAM);
  band(s, HALL, 0.9, 3.7, GLASS);
  for (let u = HALL[0]; u <= HALL[1] + 0.1; u += 6.9) for (const v of [HALL[2], HALL[3]]) s.box(u, v, 0, [0.5, 0.7, 4.6], WHITE);
  roof(HALL, 4.6, 1.6);
  for (const [a, b] of [[-67, -48], [-31, -11]] as const) {
    const lantern: Rect = [a, b, 334, 341];
    block(s, lantern, 5.3, 7.3, WHITE);
    band(s, lantern, 5.8, 6.8, GLASS);
  }
  // The name, towards the race and towards the car park.
  text(s, 'BURKE LAKEFRONT AIRPORT', { u: -38.5, v: 320.3, y: 5.8, high: 1.7 }, false);
  text(s, 'BURKE LAKEFRONT AIRPORT', { u: -38.5, v: 354.7, y: 5.8, high: 1.7 }, true);

  const wings: readonly [Rect, number][] = [[[-116, -83, 328, 350], 5.7], [[-83, -73, 330, 346], 4.6], [[-4, 5, 330, 353], 5.4], [[57, 93, 325, 340], 4.6], [[-156, -120, 304, 325], 6.6]];
  for (const [rect, high] of wings) {
    block(s, rect, -0.4, high, CREAM);
    band(s, rect, 1.1, 3, GLASS);
    roof(rect, high, 0.4);
  }
}

/** Its shaft is a plain block. The cab on the northern part of it leans out, glass all round. */
function tower(s: Site): void {
  const [a, b, north, south] = TOWER;
  block(s, TOWER, -0.4, 13.2, WHITE);
  for (let y = 5.4; y < 12; y += 2.9) band(s, [a, b, north + 3, south - 3], y, y + 1.2, GLASS, 0.05);
  band(s, TOWER, 12.4, 13.3, BLUE, 0.12);
  const cab: Rect = [a + 0.6, b - 0.6, north + 0.5, 334];
  block(s, cab, 13.2, 14.6, CONCRETE);
  const at = (out: number, y: number): V3[] => [s.p(cab[0] - out, cab[2] - out, y), s.p(cab[1] + out, cab[2] - out, y), s.p(cab[1] + out, cab[3] + out, y), s.p(cab[0] - out, cab[3] + out, y)];
  const [foot, head] = [at(0, 14.6), at(0.7, 17)];
  foot.forEach((p, i) => {
    const j = (i + 1) % 4;
    s.faces.quad(foot[j]!, p, head[i]!, head[j]!, GLASS);
    s.faces.wall(p, [p[0] + 0.01, p[1], p[2]], 2.5, 0.25, WHITE);
  });
  block(s, [cab[0] - 1, cab[1] + 1, cab[2] - 1, cab[3] + 1], 17, 17.8, WHITE, '#d5d6d3');
  const middle = (cab[0] + cab[1]) / 2;
  for (const [u, high] of [[middle - 2, 3.6], [middle + 2.5, 2.4]] as const) s.box(u, 330, 17.8, [0.14, 0.14, high], DARK);
  s.box(middle, 328, 17.8, [1.1, 1.1, 0.9], '#3f8f5b');
}

function hangars(s: Site): void {
  /** Tall sliding doors along a front that looks north. */
  const doors = (a: number, b: number, v: number, high: number) => {
    const count = Math.round((b - a) / 7);
    for (let i = 0; i < count; i++) {
      const wide = (b - a) / count;
      s.box(a + (i + 0.5) * wide, v - 0.1 - (i % 2) * 0.12, 0, [wide - 0.25, 0.2, high], i % 2 ? DOORS : '#b7c0c6');
      s.box(a + (i + 0.5) * wide, v - 0.24 - (i % 2) * 0.12, high * 0.62, [wide * 0.7, 0.05, high * 0.14], GLASS);
    }
  };
  block(s, BIG_HANGAR, -0.4, 11.2, '#d3d8db');
  band(s, BIG_HANGAR, 9.6, 10.6, BLUE);
  doors(8, 54, 322, 8.4);

  block(s, [242, 289, 388, 427], -0.4, 11.5, '#dcd8cd');
  band(s, [242, 289, 388, 427], 10.2, 11, '#8a3a34');
  doors(245, 286, 388, 8.6);
  block(s, [194, 234, 393, 406], -0.4, 4.9, CREAM);
  band(s, [194, 234, 393, 406], 1.3, 3.2, GLASS);
  block(s, [213, 222, 387, 418], -0.4, 7.3, WHITE);

  // The one with the round roof. Its low workshop stands in front.
  const [a, b, north, south] = ROUND_HANGAR;
  const RIBS = 10;
  const rib = (i: number): [v: number, y: number] => {
    const share = i / RIBS;
    return [north + (south - north) * share, 4.4 + 9 * Math.sin(Math.PI * share) ** 0.8];
  };
  for (let i = 0; i < RIBS; i++) {
    const [[v0, y0], [v1, y1]] = [rib(i), rib(i + 1)];
    s.faces.quad(s.p(a, v1, y1), s.p(b, v1, y1), s.p(b, v0, y0), s.p(a, v0, y0), new THREE.Color('#b4bcbf').offsetHSL(0, 0, i % 2 ? 0.012 : -0.012));
    for (const u of [a, b]) s.faces.quad(s.p(u, v0, -0.4), s.p(u, v1, -0.4), s.p(u, v1, y1), s.p(u, v0, y0), CREAM);
    for (const [u, out] of [[a, -0.1], [b, 0.1]] as const)
      if (i > 1 && i < RIBS - 2) s.faces.quad(s.p(u + out, v0, 0), s.p(u + out, v1, 0), s.p(u + out, v1, 7.4), s.p(u + out, v0, 7.4), i % 2 ? DOORS : '#b7c0c6');
  }
  for (const v of [north, south]) s.faces.quad(s.p(a, v, -0.4), s.p(b, v, -0.4), s.p(b, v, 4.4), s.p(a, v, 4.4), CREAM);
  block(s, [356, 406, 326, 339], -0.4, 3.9, WHITE);
  band(s, [356, 406, 326, 338.8], 1.2, 2.8, GLASS);

  block(s, [634, 674, 314, 352], -0.4, 9, '#d3d8db');
  band(s, [634, 674, 314, 352], 7.6, 8.5, '#2f6f62');
  block(s, [624, 674, 307, 314], -0.4, 4.6, CREAM);
  block(s, [624, 634, 314, 352], -0.4, 4.6, CREAM);
  band(s, [624, 674, 307, 313.8], 1.3, 3.2, GLASS);

  // At the eastern end.
  block(s, [2126, 2220, 236, 297], -0.4, 6.6, '#dcd8cd');
  block(s, [2150, 2192, 236.2, 281], 6.6, 11.4, '#d3d8db');
  doors(2152, 2190, 236, 8.4);
}

function windsock(s: Site): void {
  const { u, v } = WINDSOCK;
  s.box(u, v, 0, [0.2, 0.2, 6.2], WHITE);
  // Four rings of cloth, thinner and lower towards the end.
  for (let k = 0; k < 5; k++) s.box(u + 0.5 + k * 0.8, v, 5.5 - k * 0.12 + k * 0.04, [0.8, 0.85 - k * 0.09, 0.85 - k * 0.09], k % 2 ? WHITE : '#e8622c');
}

/** Blocks of stone, in a line of 2.6 km. */
function breakwater(s: Site, sea: number): void {
  const { from, to, wide, high } = BREAKWATER;
  const COUNT = 74;
  const [du, dv] = [to[0] - from[0], to[1] - from[1]];
  const long = Math.hypot(du, dv);
  /** Along it, to the side, and above the lake. */
  const at = (i: number, side: number, up: number): V3 => s.p(from[0] + (du * i) / COUNT - (dv / long) * side, from[1] + (dv * i) / COUNT + (du / long) * side, sea + up);
  const crest = (i: number) => high * (0.82 + hash2(i, 3) * 0.36);
  for (let i = 0; i < COUNT; i++) {
    const [h0, h1] = [crest(i), crest(i + 1)];
    for (const side of [-1, 1]) {
      const [w0, w1] = [0, 1].map((k) => side * (wide / 2 + hash2(i + k, side) * 1.6)) as [number, number];
      s.faces.quad(at(i, w0, -0.8), at(i + 1, w1, -0.8), at(i + 1, side * 2.6, h1), at(i, side * 2.6, h0), STONE[(i + side + 1) % 3]!);
    }
    s.faces.quad(at(i, -2.6, h0), at(i + 1, -2.6, h1), at(i + 1, 2.6, h1), at(i, 2.6, h0), STONE[2]!);
  }
}

/** USS Cod, a museum since 1976: 95 m of grey hull low in the water, with its conning tower and a gun on deck. */
function submarine(s: Site, sea: number): void {
  const { from, to, wide } = SUBMARINE;
  const [du, dv] = [to[0] - from[0], to[1] - from[1]];
  const long = Math.hypot(du, dv);
  const at = (along: number, side: number, up: number): V3 => s.p(from[0] + (du * along - dv * side) / long, from[1] + (dv * along + du * side) / long, sea + up);
  // Share of the length, half the width at the water and on deck, height of the deck.
  const RIBS = [[0, 0.05, 0.1, 2.2], [0.08, 0.45, 0.35, 2.4], [0.25, 1, 0.55, 2.7], [0.7, 1, 0.55, 2.9], [0.9, 0.5, 0.35, 3.5], [1, 0.03, 0.08, 4.2]] as const;
  RIBS.slice(1).forEach((q, i) => {
    const p = RIBS[i]!;
    const point = (r: (typeof RIBS)[number], side: number, deck: boolean) => at(r[0] * long, (side * wide * (deck ? r[2] : r[1])) / 2, deck ? r[3] : -0.5);
    for (const side of [-1, 1]) s.faces.quad(point(p, side, false), point(q, side, false), point(q, side, true), point(p, side, true), '#5c6469');
    s.faces.quad(point(p, -1, true), point(q, -1, true), point(q, 1, true), point(p, 1, true), '#454b4f');
  });
  const box = (a: number, b: number, half: number, y0: number, y1: number, colour: string) => {
    const corners = [[a, -half], [b, -half * 0.7], [b, half * 0.7], [a, half]] as const;
    corners.forEach(([u, v], i) => {
      const [u1, v1] = corners[(i + 1) % 4]!;
      s.faces.quad(at(u, v, y0), at(u1, v1, y0), at(u1, v1, y1), at(u, v, y1), colour);
    });
    const [p, q, r, t] = corners.map(([u, v]) => at(u, v, y1)) as [V3, V3, V3, V3];
    s.faces.quad(p, q, r, t, colour);
  };
  box(46, 57, 1.6, 2.6, 5.8, '#646c71');
  box(49, 54, 1.1, 5.8, 7, '#5c6469');
  for (const [u, high] of [[50, 6], [52, 4.6]] as const) box(u, u + 0.4, 0.2, 7, 7 + high, '#4b5256');
  box(64, 66, 0.8, 2.8, 4.1, '#4b5256');
  box(66, 71, 0.18, 3.8, 4.15, '#4b5256');
}

/** Tarmac over a rectangle, in squares. */
function pave(s: Site, [a, b, north, south]: Rect, colour: string): void {
  const [nu, nv] = [Math.ceil((b - a) / 12), Math.ceil((south - north) / 12)];
  const Y = 0.05;
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const [u0, u1] = [a + ((b - a) * i) / nu, a + ((b - a) * (i + 1)) / nu];
      const [v0, v1] = [north + ((south - north) * j) / nv, north + ((south - north) * (j + 1)) / nv];
      const shade = new THREE.Color(colour).offsetHSL(0, 0, (hash2(i + Math.round(a), j) - 0.5) * 0.02);
      s.faces.quad(s.p(u0, v0, Y), s.p(u0, v1, Y), s.p(u1, v1, Y), s.p(u1, v0, Y), shade);
    }
}

/** Something painted on flat ground: from one place to another, that wide. */
export function stripe(s: Site, [u0, v0]: readonly [number, number], [u1, v1]: readonly [number, number], wide: number, y: number, colour: string): void {
  const long = Math.hypot(u1 - u0, v1 - v0);
  const [nu, nv] = [((v0 - v1) / long) * (wide / 2), ((u1 - u0) / long) * (wide / 2)];
  s.faces.quad(s.p(u0 + nu, v0 + nv, y), s.p(u1 + nu, v1 + nv, y), s.p(u1 - nu, v1 - nv, y), s.p(u0 - nu, v0 - nv, y), colour);
}

function parkingLines(s: Site): void {
  for (let v = 382; v < 462; v += 18) for (let u = -140; u < 98; u += 5.6) stripe(s, [u, v - 5], [u, v + 5], 0.2, 0.07, PAINT);
}

/** White on the runways and yellow on the taxiways. Where the lap runs over them they are still there. */
function markings(s: Site, track: Track): void {
  const y = roadLift('main') + 0.012;
  const { main } = track.paths;
  /** Not on the start straight, where the grid is painted. */
  const start = (u: number, v: number) => {
    const { s: at, dist } = main.project(...s.at(u, v));
    return dist < 20 && (at < 60 || at > main.length - 240);
  };
  const paint = (from: readonly [number, number], to: readonly [number, number], wide: number, colour = PAINT) => {
    if (!start(...from) && !start(...to)) stripe(s, from, to, wide, y, colour);
  };

  /** One end of a runway. `way` is 1 for those who land towards the east. */
  const end = (u: number, v: number, way: 1 | -1, name: readonly [string, string], precise: boolean) => {
    let at = 6;
    if (precise) {
      for (let k = 0; k < 12; k++) {
        const off = (k < 6 ? -1 : 1) * (2.6 + (k % 6) * 3.4);
        paint([u + way * at, v + off], [u + way * (at + 45.7), v + off], 1.75);
      }
      paint([u, v - 22], [u, v + 22], 3);
      at += 45.7 + 12;
      for (const side of [-1, 1]) {
        paint([u + way * 311, v + side * 11], [u + way * 357, v + side * 11], 7);
        for (let k = 0; k < 3; k++) paint([u + way * 152, v + side * (9 + k * 3.3)], [u + way * 175, v + side * (9 + k * 3.3)], 1.8);
      }
    }
    // The letter first, then the number, as whoever lands reads them.
    for (const word of [name[1], name[0]]) {
      const HIGH = 18;
      strokes(word, HIGH, (a, b) => {
        const place = ([right, up]: readonly [number, number]) => [u + way * (at + up), v + way * right] as const;
        paint(place(a), place(b), 1.9);
      });
      at += HIGH + 6;
    }
    return u + way * (at + 10);
  };
  const dashes = (from: number, to: number, v: number) => {
    for (let u = from; u + 36.6 < to; u += 61) paint([u, v], [u + 36.6, v], 0.8);
  };
  dashes(end(54, 0.8, 1, ['6', 'L'], true), end(1822, 0.8, -1, ['24', 'R'], true), 0.8);
  dashes(end(24, 152.7, 1, ['6', 'R'], false), end(1524, 152.7, -1, ['24', 'L'], false), 152.7);
  // Arrows up to where planes may touch down.
  for (const [u, v, way] of [[12, 0.8, 1], [40, 0.8, 1], [1850, 0.8, -1], [1895, 0.8, -1], [1940, 0.8, -1], [1985, 0.8, -1], [-10, 152.7, 1]] as const) {
    paint([u - way * 18, v], [u, v], 0.9);
    for (const side of [-1, 1]) paint([u - way * 9, v + side * 3.6], [u, v], 0.9);
  }
  for (const v of [-20.8, 22.4]) for (let u = 0; u < 2000; u += 50) paint([u, v], [u + 50, v], 0.9);

  const taxi = (from: readonly [number, number], to: readonly [number, number]) => {
    const steps = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 25);
    const at = (k: number) => [from[0] + ((to[0] - from[0]) * k) / steps, from[1] + ((to[1] - from[1]) * k) / steps] as const;
    for (let k = 0; k < steps; k++) paint(at(k), at(k + 1), 0.3, YELLOW);
  };
  for (const [a, b] of [[-55, 640], [1050, 2045]] as const) taxi([a, 219.2], [b, 219.2]);
  for (const u of [12, 1023, 1513]) for (const [a, b] of [[24, 136], [170, 219]] as const) taxi([u, a], [u, b]);
  for (const u of [1817.7, 1994]) taxi([u, 24], [u, 219]);
  for (const u of [311, 669]) taxi([u, 170], [u, 219]);
}

/** Letters as strokes on a grid of 4 by 6, from the bottom left. Each number is a corner: column, then row. */
const LETTERS: Record<string, readonly string[]> = {
  0: ['06 46 40 00 06 40'],
  2: ['05 06 46 43 03 00 40'],
  4: ['26 02 42', '30 34'],
  6: ['46 06 00 40 43 03'],
  7: ['06 46 10'],
  9: ['00 40 46 06 03 43'],
  A: ['00 04 26 44 40', '02 42'],
  B: ['00 06 36 45 44 33 42 41 30 00', '03 33'],
  C: ['46 06 00 40'],
  D: ['00 06 26 44 42 20 00'],
  E: ['46 06 00 40', '03 33'],
  F: ['46 06 00', '03 33'],
  G: ['46 06 00 40 43 23'],
  H: ['00 06', '40 46', '03 43'],
  I: ['20 26'],
  K: ['00 06', '46 03 40'],
  L: ['06 00 40'],
  M: ['00 06 23 46 40'],
  N: ['00 06 40 46'],
  O: ['06 46 40 00 06'],
  P: ['00 06 46 43 03'],
  R: ['00 06 46 43 03', '23 40'],
  S: ['46 06 03 43 40 00'],
  T: ['06 46', '26 20'],
  U: ['06 00 40 46'],
  V: ['06 20 46'],
  W: ['06 00 23 40 46'],
  Y: ['06 23 46', '23 20'],
};

/** Draws a word about its middle, as lines from [right, up] to [right, up] in metres. */
export function strokes(word: string, high: number, line: (from: readonly [number, number], to: readonly [number, number]) => void): void {
  const cell = high / 6;
  const pitch = 6 * cell;
  [...word].forEach((letter, i) => {
    const left = (i - (word.length - 1) / 2) * pitch - 2 * cell;
    for (const stroke of LETTERS[letter] ?? []) {
      const points = stroke.split(' ').map((p) => [left + Number(p[0]) * cell, Number(p[1]) * cell] as const);
      points.slice(1).forEach((p, k) => line(points[k]!, p));
    }
  });
}

/** Letters standing on a roof, about (u, y). They read from the north, or from the south. */
function text(s: Site, words: string, { u, v, y, high }: { u: number; v: number; y: number; high: number }, south: boolean): void {
  const way = south ? 1 : -1;
  // Or the other side's letters would show through, back to front.
  s.box(u, v - way * 0.4, y - 0.4, [words.length * high * 1.02, 0.3, high + 0.8], WHITE);
  strokes(words, high, (a, b) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [nx, ny] = [((a[1] - b[1]) / long) * 0.17, ((b[0] - a[0]) / long) * 0.17];
    const p = ([right, up]: readonly [number, number], side: number): V3 => s.p(u + way * (right + nx * side), v, y + up + ny * side);
    s.faces.quad(p(a, 1), p(b, 1), p(b, -1), p(a, -1), BLUE);
  });
}

/** Two models, drawn many times over, where there is room for them. */
function planes(s: Site, room: Room): THREE.InstancedMesh[] {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide });
  const up = new THREE.Vector3(0, 1, 0);
  const models = [
    { geometry: jet(), reach: 10, places: JETS.map(([u, v], i) => [u, v, 180 + (hash2(i, 1) - 0.5) * 10, 0.82 + hash2(i, 2) * 0.24] as const) },
    { geometry: lightPlane(), reach: 5.5, places: LIGHT.map(([u, v, way]) => [u, v, way, 1] as const) },
  ];
  return models.map(({ geometry, reach, places }) => {
    const parked = places.filter(([u, v, , size]) => room.free(...s.at(u, v), reach * size) || !nearLap(room, s, u, v));
    const mesh = new THREE.InstancedMesh(geometry, material, parked.length);
    parked.forEach(([u, v, way, size], i) => {
      const [x, z] = s.at(u, v);
      // The nose is at +z; the runway runs along `yaw`.
      const turn = new THREE.Quaternion().setFromAxisAngle(up, s.yaw - (way / 180) * Math.PI);
      mesh.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, 0.1, z), turn, new THREE.Vector3(size, size, size)));
    });
    mesh.name = 'Planes';
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    return mesh;
  });
}

/** The aprons are roads too, but nobody races near most of them. */
const nearLap = (room: Room, s: Site, u: number, v: number): boolean => v < 262 || !room.clearOfLap(...s.at(u, v), 14);

/** A business jet, 20 m long: engines at the back, a high tail and tips on its wings. */
function jet(): THREE.BufferGeometry {
  const f = new FlatBuilder();
  // The hull: along, half its width, bottom and top.
  hull(f, [[10, 0.05, 1.5, 1.6], [8.6, 0.65, 1.05, 2.3], [6, 1.1, 0.85, 3.1], [-4, 1.1, 0.85, 3.1], [-8, 0.6, 1.6, 3], [-10, 0.1, 2.5, 2.8]], '#f3f3f0', '#2f5b8f');
  for (const side of [-1, 1]) {
    const at = (x: number, y: number, z: number): V3 => [side * x, y, z];
    f.quad(at(0.9, 1.25, 1.8), at(9.3, 1.75, -2.8), at(9.3, 1.75, -4), at(0.9, 1.25, -2.4), '#dfe1e2');
    f.quad(at(9.3, 1.75, -2.8), at(9.6, 3, -4), at(9.6, 3, -4.7), at(9.3, 1.75, -4), '#2f5b8f');
    f.box(at(1.75, 2, -4.9), 0, [1.05, 1.05, 3.4], '#e7e8e8');
    f.box(at(1.75, 2.1, -3.15), 0, [0.85, 0.85, 0.12], DARK);
    f.quad(at(0, 6.5, -9.2), at(3.9, 6.5, -10.4), at(3.9, 6.5, -11.4), at(0, 6.5, -11.2), '#dfe1e2');
    f.box(at(1.5, 0, -1.4), 0, [0.35, 1.3, 0.8], DARK);
    // Cabin windows.
    f.quad(at(1.13, 2.2, 5.2), at(1.13, 2.2, -3.4), at(1.08, 2.6, -3.4), at(1.08, 2.6, 5.2), GLASS);
  }
  f.quad([0.06, 2.9, -6.4], [0.06, 6.5, -9.2], [0.06, 6.5, -11.2], [0.06, 2.8, -9.8], '#2f5b8f');
  f.quad([0.75, 2.32, 8.35], [-0.75, 2.32, 8.35], [-0.95, 3.02, 6.7], [0.95, 3.02, 6.7], GLASS);
  f.box([0, 0, 7.2], 0, [0.25, 1.1, 0.6], DARK);
  return f.build();
}

/** A single-engined plane with its wing on top, 8 m long. */
function lightPlane(): THREE.BufferGeometry {
  const f = new FlatBuilder();
  hull(f, [[3.6, 0.35, 0.85, 1.5], [2, 0.55, 0.65, 1.7], [1.2, 0.58, 0.65, 2.3], [-1, 0.55, 0.7, 2.25], [-4.4, 0.08, 1.1, 1.4]], '#f3f3f0', '#b5372f');
  f.box([0, 2.3, 0.7], 0, [11, 0.16, 1.5], '#f3f3f0');
  f.box([0, 1.35, -4], 0, [3.4, 0.1, 0.9], '#f3f3f0');
  f.quad([0.04, 1.4, -3.2], [0.04, 2.6, -4.2], [0.04, 2.6, -4.9], [0.04, 1.3, -4.6], '#b5372f');
  for (const side of [-1, 1]) {
    f.wall([side * 0.6, 0.8, 0.6], [side * 0.6 + 0.01, 0.8, 0.6], 1.5, 0.08, WHITE);
    f.box([side * 1.1, 0, 0], 0, [0.2, 0.5, 0.5], DARK);
    f.quad([side * 0.6, 1.65, 1.1], [side * 0.6, 1.65, -0.9], [side * 0.58, 2.15, -0.9], [side * 0.58, 2.15, 1.1], GLASS);
  }
  f.quad([0.5, 1.72, 1.98], [-0.5, 1.72, 1.98], [-0.5, 2.28, 1.24], [0.5, 2.28, 1.24], GLASS);
  f.box([0, 0, 2.6], 0, [0.2, 0.8, 0.45], DARK);
  f.box([0, 0.25, 3.7], 0, [0.14, 1.9, 0.08], DARK);
  return f.build();
}

/** Six-sided, from ring to ring: along, half the width, bottom and top. The stripe runs along its side. */
export function hull(f: FlatBuilder, rings: readonly (readonly [z: number, half: number, low: number, high: number])[], colour: string, belt: string): void {
  const ring = ([z, half, low, high]: (typeof rings)[number]): V3[] => {
    const h = high - low;
    return [[half * 0.6, low, z], [half, low + h * 0.4, z], [half, low + h * 0.55, z], [half * 0.6, high, z], [-half * 0.6, high, z], [-half, low + h * 0.55, z], [-half, low + h * 0.4, z], [-half * 0.6, low, z]];
  };
  rings.slice(1).forEach((r, i) => {
    const [a, b] = [ring(rings[i]!), ring(r)];
    for (let k = 0; k < 8; k++) f.quad(a[k]!, b[k]!, b[(k + 1) % 8]!, a[(k + 1) % 8]!, k === 1 || k === 5 ? belt : colour);
  });
}

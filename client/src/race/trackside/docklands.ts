/**
 * London's Royal Docks around the ExCeL: the quays of the Royal Victoria Dock with their old cranes, the white yacht
 * hotel, the high footbridge, two brick warehouses, Millennium Mills across the water, the northern halls, the station
 * and its trains. Far off are the O2, the cable car and Canary Wharf. The halls that the lap goes through are in excel.ts.
 *
 * Outlines and places are from the map (tracks/source/city.py), those of the cranes from Historic England's list, and
 * the size of the footbridge is published. Other heights, colours and details are our own impression of the real ones.
 */
import { barriersOf, roadLift, type Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { runoff } from '../../../../rules/openwheel/runoff';
import { FlatBuilder, Site, type V3 } from './build';
import { hull } from './burke';
import { beyond, drawBuildings, facingAway } from './city';
import { CLADDING, HALLS, MASTS, masts, ROOF, TOP, WALKWAY } from './excel';
import { ringOf, turned, type HeightAt } from './landmarks';
import { afloat, FAR_LAND, letters, quays, type Harbour, type PortScene } from './newYork';
import type { Room } from './room';

export type DockOutlines = Record<'warehouse w' | 'warehouse k' | 'mills', number[]>;

interface Docks {
  outlines: DockOutlines;
  quays: readonly number[][];
  far: Harbour;
  rails: readonly number[][];
  heightAt: HeightAt;
  sea: number;
}

type Point = readonly [x: number, z: number];

const WHITE = '#f1f2f0';
const GLASS = '#3f5666';
const PANE = '#7f9bab';
const IRON = '#3a3f45';
const STEEL = '#8d9297';
const CONCRETE = '#aaa8a1';
const BRICK = ['#a67f58', '#9c7450'];
const SLATE = '#6f7276';

/** The northern halls, as far as the back of the southern ones. The central boulevard runs between the two. */
const NORTH = { west: HALLS.west, east: 288, north: -158.4, south: HALLS.north };
const BOULEVARD = { north: -58, south: -40, high: 4.5 };
const STATION = { west: -336, east: -232, north: -219, south: -186 };
/** The old cranes, a pair at a time: x and z of each. */
const CRANES: readonly Point[] = [
  [-555, 33], [-543, 33], [-446, 34], [-426, 34], [-330, 35], [-312, 35],
  [-692, 268], [-672, 268], [-573, 265], [-552, 264], [-452, 255], [-434, 255], [-332, 248], [-312, 248],
];
/** From tower to tower. */
const FOOTBRIDGE = { from: [-291, 92], to: [-247, 212], deck: 15, masts: [15, 10.6, 10.6, 10.6, 10.6, 15] } as const;
/** From stern to bow, and across (x and z). */
const YACHT = { stern: -422, bow: -304, z: 60.4, half: 10.4 };
const DOME: Point = [-1860, 511];
const CABLE_CAR: readonly [Point, Point] = [[-846, 5], [-1506, 884]];
const CANADA_SQUARE: Point = [-3436, 315];

/** The triangles that a camera at the track may see. */
function withoutBacks(geometry: THREE.BufferGeometry, away: ReturnType<typeof facingAway>): THREE.BufferGeometry {
  const position = geometry.attributes.position!;
  const corner = (i: number): V3 => [position.getX(i), position.getY(i), position.getZ(i)];
  const kept = Array.from({ length: position.count / 3 }, (_, i) => 3 * i).filter((i) => !away(corner(i), corner(i + 1), corner(i + 2)));
  for (const [name, { array, itemSize }] of Object.entries(geometry.attributes as Record<string, THREE.BufferAttribute>))
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(kept.flatMap((i) => [...array.slice(i * itemSize, (i + 3) * itemSize)]), itemSize));
  return geometry;
}

const rect = (x0: number, z0: number, x1: number, z1: number) => [x0, z0, x1, z0, x1, z1, x0, z1];

/** A box from corner to corner, from one height to another. */
const slab = (f: FlatBuilder, { west, east, north, south }: { west: number; east: number; north: number; south: number }, from: number, to: number, colour: string, top = colour) =>
  f.box([(west + east) / 2, from, (north + south) / 2], 0, [east - west, to - from, south - north], colour, top);

export function docklands(track: Track, room: Room, docks: Docks): PortScene {
  const { outlines, heightAt, sea } = docks;
  /** What is far off and no race camera sees isn't drawn: walls with their backs to the lap, and high roofs. */
  const outer = beyond(track);
  const away = facingAway(track, room);
  const near = new FlatBuilder();
  quays(near, room, docks, 200);
  decks(near, track, sea);
  northHalls(near);
  station(near);
  for (const [i, at] of CRANES.entries()) crane(near, at, heightAt, i);
  footbridge(near, sea);
  yacht(near, sea);

  const skyline = new FlatBuilder();
  const sign = new FlatBuilder();
  const land = sea + FAR_LAND;
  dome(skyline, land);
  cableCar(skyline, land);
  turned(skyline, ...CANADA_SQUARE, land + 200, [[34, 0], [0, 40]], 4, '#b9c3c9');
  const north = new Site({ x: 24, z: 261.4, dirX: 1, dirZ: 0 }, sign, () => 0);
  letters(north, 'MILLENNIUM MILLS', 0, 0, heightAt(20, 270) + 31.5, 4, '#5d5a52');

  const lines = railways(docks.rails, heightAt);
  const old = drawBuildings({ buildings: [[0, 24, 1, ...outlines['warehouse w']], [0, 13, 2, ...outlines['warehouse k']]] }, heightAt, { walls: BRICK, roofs: [SLATE], tiles: [SLATE], houses: 9, shops: ['#86684c'], windows: [4.2, 2.6] }, [], undefined, outer);
  const mills = drawBuildings({ buildings: [[0, 35, 1, ...outlines.mills]] }, heightAt, { walls: ['#d8d2c2'], roofs: ['#aaa698'], tiles: ['#aaa698'], houses: 9, windows: [3.6, 1.6] }, [], undefined, outer);
  const towers = drawBuildings({ buildings: docks.far.towers.map(([high, ...ring]) => [0, high!, 1, ...ring]) }, () => land, { walls: ['#a9b6c0', '#8fa1ae', '#b7bcbd', '#9aa9b5'], roofs: ['#a3a7a9'], tiles: ['#a3a7a9'], houses: 9, windows: [5, 1.4] }, [], undefined, outer);
  const mesh = (faces: FlatBuilder, name: string, shadow: boolean, flat = false) => {
    const made = new THREE.Mesh(flat ? faces.build() : withoutBacks(faces.build(), away), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, shadowSide: THREE.BackSide }));
    made.name = name;
    made.castShadow = shadow;
    made.receiveShadow = true;
    return made;
  };
  return {
    solid: [mesh(near, 'Landmarks', true), ...old, ...mills],
    rest: [mesh(skyline, 'Skyline', false), mesh(sign, 'Skyline', false, true), lines, ...towers],
    taken: [
      rect(NORTH.west, NORTH.north, NORTH.east, NORTH.south),
      rect(WALKWAY.west, WALKWAY.north, WALKWAY.east, WALKWAY.south),
      rect(STATION.west, STATION.north, STATION.east, STATION.south),
      ...CRANES.map(([x, z]) => rect(x - 5, z - 5, x + 5, z + 5)),
      ...docks.rails.flatMap((line) => between(line).map(([a, b]) => strip(a, b, 2.6))),
    ],
  };
}

const between = (line: readonly number[]): [Point, Point][] => {
  const points = ringOf(line);
  return points.slice(1).map((q, i) => [[points[i]!.x, points[i]!.y], [q.x, q.y]]);
};

/** The four corners of a strip along a line. */
function strip([x0, z0]: Point, [x1, z1]: Point, half: number): number[] {
  const long = Math.hypot(x1 - x0, z1 - z0) || 1;
  const [nx, nz] = [((z0 - z1) / long) * half, ((x1 - x0) / long) * half];
  return [x0 + nx, z0 + nz, x1 + nx, z1 + nz, x1 - nx, z1 - nz, x0 - nx, z0 - nz];
}

/** The road beside the southern halls is up on a deck, with both ramps: a footway behind the barriers, and its sides down to the quay. */
function decks(f: FlatBuilder, track: Track, sea: number): void {
  const { main } = track.paths;
  const barriers = barriersOf(track, runoff.width);
  const [STEP, WAY, LOW] = [3, 2.6, sea + 1.3];
  const indoors = (x: number, z: number) => x > HALLS.west - 0.5 && x < HALLS.east + 0.5 && z > HALLS.north && z < HALLS.south + 0.5;
  for (const [from, to] of DECKS)
    for (const side of [-1, 1] as const) {
      const wall = side > 0 ? barriers.right : barriers.left;
      const at = (s: number, out: number): V3 => {
        const [x, z] = main.pointAt(s, side * (wall[main.indexAt(s)]! + out));
        const [rx, rz] = main.pointAt(s);
        return [x, track.heightOn('main', s, rx, rz) + roadLift('main') - 0.1, z];
      };
      for (let s = from; s < to; s += STEP) {
        const [a, b, c, d] = [at(s, 0.35), at(s + STEP, 0.35), at(s + STEP, WAY), at(s, WAY)];
        // On the inside of a corner the footway would run across the road.
        if ([a, b, c, d].some(([x, , z]) => indoors(x, z) || Math.abs(main.project(x, z).lateral) < main.width / 2 + 0.4)) continue;
        if (c[1] < LOW && d[1] < LOW) continue;
        // Seen from above and from outside, or it would throw shadows on itself.
        const face = (p: V3, q: V3, r: V3, t: V3, colour: string) => (side > 0 ? f.quad(t, r, q, p, colour) : f.quad(p, q, r, t, colour));
        face(a, b, c, d, '#8f9090');
        const down = ([x, , z]: V3): V3 => [x, LOW - 1.2, z];
        face(d, c, down(c), down(d), CONCRETE);
        const rise = ([x, y, z]: V3, up: number): V3 => [x, y + up, z];
        if (from > 1000 && side > 0) {
          // Between the road and the hall there are screens of ribbed metal, as in Luke's photo.
          face(d, c, rise(c, SCREEN), rise(d, SCREEN), '#8b9299');
          for (const share of [0, 1 / 3, 2 / 3]) f.box([d[0] + (c[0] - d[0]) * share, d[1], d[2] + (c[2] - d[2]) * share], 0, [0.14, SCREEN, 0.14], '#a3a9ae');
          continue;
        }
        // A railing.
        for (const up of [0.55, 1.05]) f.quad(rise(d, up), rise(c, up), rise(c, up + 0.07), rise(d, up + 0.07), STEEL);
        f.box(rise(d, 0), 0, [0.08, 1.1, 0.08], STEEL);
      }
    }
}
/** How high the metal screens are (m). */
const SCREEN = 2.3;
/** From where to where the lap is up there (m). */
const DECKS = [[300, 446], [1640, 1812]] as const;

/** Like the southern halls, with roller doors along the road, the glass roof of the boulevard, and masts. */
function northHalls(f: FlatBuilder): void {
  const { west, east, north, south } = NORTH;
  const LOW = -9;
  slab(f, NORTH, LOW, TOP, CLADDING[0]!, ROOF[0]!);
  slab(f, { west: west - 0.25, east: east + 0.25, north: north - 0.25, south }, TOP - 1.6, TOP + 0.7, WHITE, ROOF[0]!);
  const BAY = 23.4;
  for (let x = west + BAY / 2, i = 0; x < east; x += BAY, i++) {
    // Ribs, a band of dark glass under the roof, and every other bay a door.
    f.box([x - BAY / 2 + 0.3, LOW, north - 0.3], 0, [0.6, TOP - LOW, 0.6], '#9aa1a7');
    f.box([x, 4.2, north - 0.12], 0, [BAY - 3, 2.2, 0.2], GLASS);
    f.box([x, LOW, north - 0.16], 0, [6, LOW * -1 - 6.8 + 5.4, 0.3], i % 2 ? '#c9cdcf' : '#5f6a73');
    if (i % 2 === 0) f.box([x, TOP, (north + BOULEVARD.north) / 2], 0, [0.8, 0.5, BOULEVARD.north - north - 4], '#c3c7c9');
  }
  // The boulevard's roof of glass stands up between the halls. At its west end is the main entrance.
  const { north: b0, south: b1, high } = BOULEVARD;
  slab(f, { west, east, north: b0, south: b1 }, TOP, TOP + high - 1.5, PANE, WHITE);
  const middle = (b0 + b1) / 2;
  for (const [z0, z1] of [[b0, middle], [middle, b1]] as const) {
    const [y0, y1] = z0 === b0 ? [TOP + high - 1.5, TOP + high] : [TOP + high, TOP + high - 1.5];
    f.quad([west, y0, z0], [west, y1, z1], [east, y1, z1], [east, y0, z0], '#a9c0cc');
  }
  for (let x = west; x <= east; x += BAY / 2) f.box([x, TOP, middle], 0, [0.5, high + 0.15, b1 - b0 + 0.6], WHITE);
  f.box([west - 0.2, 0.2, middle - 2], 0, [0.3, TOP - 1.8, 30], GLASS);
  for (let z = middle - 17; z <= middle + 13; z += 5) f.box([west - 0.4, 0, z], 0, [0.4, TOP - 1.6, 0.35], WHITE);
  const front = new Site({ x: west - 0.7, z: middle + 20, dirX: 0, dirZ: -1 }, f, () => 0);
  letters(front, 'EXHIBITION', 22, 0, TOP + 2.2, 2.6, '#24478f');
  for (const z of [north + MASTS.in, b0 - MASTS.in]) masts(f, west, east, z);
}

/** Custom House station, and the columns under the covered way from there to the entrance, which is in excel.ts. */
function station(f: FlatBuilder): void {
  const LOW = -9;
  const { west, east, north, south } = WALKWAY;
  for (let z = north + 3; z < south; z += 9) f.box([(west + east) / 2 - 1, LOW, z], 0, [1.1, -LOW - 1.1, 1.1], CONCRETE);
  const s = STATION;
  slab(f, { west: s.west + 3, east: s.east - 3, north: s.north + 3, south: s.south - 3 }, LOW, -0.6, '#b8b2a6');
  slab(f, { west: s.west + 1, east: s.east - 1, north: s.north + 1, south: s.south - 1 }, -0.6, 0.1, CONCRETE);
  slab(f, { west: s.west + 3, east: s.east - 3, north: s.north + 6, south: s.south - 6 }, 0.1, 3.1, PANE);
  slab(f, s, 3.1, 3.7, WHITE);
  for (let x = s.west + 4; x < s.east; x += 12) for (const z of [s.north + 1.4, s.south - 1.4]) f.box([x, LOW, z], 0, [0.8, 3.1 - LOW, 0.8], '#cfcac0');
}

/** A dockside crane of 1962: a gate over the rails, a tubular tower, and a jib up over the water. */
function crane(f: FlatBuilder, [x, z]: Point, heightAt: HeightAt, i: number): void {
  // The water is to the south of those on the north side.
  const way = z < 150 ? 1 : -1;
  const s = new Site({ x, z, dirX: way, dirZ: 0 }, f, heightAt);
  const y = heightAt(x, z);
  const [LEG, GATE, CAB] = [2.7, 9, 19];
  for (const u of [-LEG, LEG])
    for (const v of [-LEG, LEG]) {
      s.box(u, v, y - 0.5, [0.7, 0.7, GATE + 0.5], IRON);
      s.beam([u, v, y + GATE], [u * 0.45, v * 0.45, y + CAB], 0.45, IRON);
    }
  for (const v of [-LEG, LEG]) s.box(0, v, y + GATE - 1, [2 * LEG + 0.7, 0.7, 1.1], IRON);
  for (const u of [-LEG, LEG]) s.box(u, 0, y + GATE - 1, [0.7, 2 * LEG, 1.1], IRON);
  for (const up of [GATE + 3.3, GATE + 6.6]) s.box(0, 0, y + up, [LEG * 1.5, LEG * 1.5, 0.35], IRON);
  s.box(0, 0, y + CAB, [4.4, 4.4, 0.6], IRON);
  s.box(0, -1.4, y + CAB + 0.6, [3.4, 5, 3], '#4b525a');
  s.box(1.2, 2, y + CAB + 0.4, [1.5, 1.8, 2.2], GLASS);
  // To the right of the front is back from the quay: the jib leans the other way, each a little differently.
  const out = 13 + (i % 3) * 2.5;
  const [foot, tip, peak] = [y + CAB + 1.4, y + 43 - (i % 3) * 1.5, y + CAB + 13];
  const lean = (share: number, side: number): V3 => [side * (1.3 - share), 1.6 + out * share, foot + (tip - foot) * share];
  for (const side of [-1, 1]) {
    s.beam(lean(0, side), lean(1, side), 0.5, IRON);
    s.beam([side, -2.6, y + CAB + 3.4], [side * 0.6, -0.4, peak], 0.45, IRON);
    s.beam([side * 0.6, -0.4, peak], lean(0.55, side), 0.25, IRON);
  }
  for (const share of [0.2, 0.4, 0.6, 0.8]) {
    const [u, v, h] = lean(share, 1);
    s.box(0, v, h, [2 * u, 0.4, 0.4], IRON);
  }
  s.box(0, -4.6, y + CAB + 2, [2.4, 1.6, 2.2], IRON);
  const [, v, h] = lean(1, 0);
  s.box(0, v, h - 9, [0.12, 0.12, 9], IRON);
}

/** The Royal Victoria Dock Bridge of 1998: a deck 15 m over the water, hung from six masts, with a tower of stairs at each end. */
function footbridge(f: FlatBuilder, sea: number): void {
  const { from, to, deck, masts: heights } = FOOTBRIDGE;
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const s = new Site({ x: from[0], z: from[1], dirX: (to[0] - from[0]) / long, dirZ: (to[1] - from[1]) / long }, f, () => sea);
  const y = sea + deck;
  s.box(long / 2, 0, y - 0.9, [long + 6, 4.4, 0.9], '#c4c8ca');
  for (const v of [-2.2, 2.2]) for (const up of [0.5, 1.1]) s.box(long / 2, v, y + up, [long + 6, 0.08, 0.1], WHITE);
  const apart = long / (heights.length - 1);
  heights.forEach((high, i) => {
    const u = i * apart;
    for (const v of [-2.4, 2.4]) {
      s.box(u, v, y - 1.4, [0.45, 0.45, high + 1.4], WHITE);
      for (const way of [-1, 1]) {
        const end = u + way * apart;
        if (end > -1 && end < long + 1) s.beam([u, v, y + high - 0.3], [end, v, y], 0.16, WHITE);
        if (i % 5 && end > 0 && end < long) s.beam([u, v, y + high - 0.3], [u + way * apart * 0.5, v, y], 0.12, WHITE);
      }
    }
    s.box(u, 0, y + high - 1.2, [0.3, 4.8, 0.3], WHITE);
  });
  for (const [u, way] of [[-1, -1], [long + 1, 1]] as const) {
    // The lift, and the stairs that wind up around it.
    s.box(u + way * 4, 0, sea - 2, [3.6, 3.6, deck + 6], '#9fb3bd', WHITE);
    for (const du of [1.4, 6.6]) for (const v of [-3, 3]) s.box(u + way * du, v, sea - 2, [0.5, 0.5, deck + 2], STEEL);
    for (let k = 1; k <= 5; k++) s.box(u + way * 4, 0, sea + (deck * k) / 5 - 0.7, [6.4, 7, 0.35], '#b9bdbf');
  }
}

/** The white yacht hotel at the quay west of the halls, its bow to the lap. */
function yacht(target: FlatBuilder, sea: number): void {
  const f = new FlatBuilder();
  const { stern, bow, z, half } = YACHT;
  const middle = (stern + bow) / 2;
  const at = (x: number) => x - middle;
  hull(f, [[at(bow), 0.3, 2.4, 9], [at(bow - 8), 3.4, 0, 8], [at(bow - 20), 7.4, -0.8, 7.2], [at(bow - 34), half, -0.8, 6.6], [at(stern + 6), half, -0.8, 6.6], [at(stern), half * 0.85, 1, 6.6]], WHITE, '#dfe3e6');
  // Decks that step back at both ends, each with a band of dark glass. Their ends are the map's.
  for (const [from, to, wide, low] of [[-418, -326, 0.97, 6], [-413, -329, 0.92, 9.2], [-409, -339, 0.86, 12.4], [-405, -343, 0.76, 15.6]] as const) {
    const [a, b, w] = [at(from), at(to), half * wide];
    f.box([0, low, (a + b) / 2], 0, [2 * w, 3.2, b - a], WHITE, '#e3e0d6');
    f.box([0, low + 1.2, (a + b) / 2 + 0.4], 0, [2 * w + 0.2, 1.35, b - a - 1], '#2f3d49');
    // Its front rounds off towards the bow.
    f.box([0, low, b + 1], 0, [w * 1.3, 3, 2.4], WHITE, '#e3e0d6');
    f.box([0, low + 1.2, b + 1.1], 0, [w * 1.32, 1.35, 2.4], '#2f3d49');
  }
  f.box([0, 18.8, at(-372)], 0, [5, 3.4, 9], WHITE);
  f.box([0, 22, at(-370)], 0, [0.5, 6, 0.5], WHITE);
  f.box([0, 24, at(-370)], 0, [5, 0.4, 0.6], WHITE);
  afloat(target, f, middle, z, Math.PI / 2, sea);
}

/** The O2: a white dome of 365 m, hung from twelve yellow masts. */
function dome(f: FlatBuilder, y: number): void {
  const [x, z] = DOME;
  turned(f, x, z, y, [[182, 0], [176, 12], [140, 30], [90, 44], [40, 51], [0, 53]], 24, '#eceeec');
  for (let k = 0; k < 12; k++) {
    const a = ((k + 0.5) / 12) * 2 * Math.PI;
    const p = (r: number, up: number): V3 => [x + Math.cos(a) * r, y + up, z + Math.sin(a) * r];
    f.wall(p(100, 38), p(118, 100), 3.4, 3.4, '#e3b22c');
  }
}

/** The cable car over the Thames, on three pylons. */
function cableCar(f: FlatBuilder, y: number): void {
  const [[x0, z0], [x1, z1]] = CABLE_CAR;
  const p = (t: number, up: number): V3 => [x0 + (x1 - x0) * t, y + up, z0 + (z1 - z0) * t];
  const stops = [[0, 12], [0.22, 62], [0.42, 86], [0.78, 86], [1, 12]] as const;
  stops.slice(1).forEach(([t, high], i) => {
    const [t0, low] = stops[i]!;
    f.wall(p(t0, low), p(t, high), 0.7, 0.7, '#6b737a');
    if (t < 1) turned(f, p(t, 0)[0], p(t, 0)[2], y - 4, [[7, 0], [2.4, high * 0.45], [6, high + 6], [0, high + 6]], 6, '#dfe2e2');
    for (let c = 0.25; c < 1; c += 0.25) {
      const [x, h, z] = p(t0 + (t - t0) * c, low + (high - low) * c);
      f.box([x, h - 5, z], 0.6, [3, 3.4, 3], '#b8342f');
    }
  });
  for (const t of [0, 1]) f.box(p(t, 0), 0.9, [24, 13, 34], '#e6e8e7');
}

/** Two rails on a bed of stones, and a red train of the Docklands Light Railway on the line nearest to the lap. */
function railways(rails: readonly number[][], heightAt: HeightAt): THREE.Mesh {
  const f = new FlatBuilder();
  const wide = (a: Point, b: Point, half: number, up: number, colour: string) => {
    const [ax, az, bx, bz, cx, cz, dx, dz] = strip(a, b, half) as [number, number, number, number, number, number, number, number];
    const [y0, y1] = [heightAt(...a) + up, heightAt(...b) + up];
    f.quad([ax, y0, az], [bx, y1, bz], [cx, y1, cz], [dx, y0, dz], colour);
  };
  for (const line of rails)
    for (const [a, b] of between(line)) {
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 24));
      const at = (k: number): Point => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
      for (let k = 0; k < n; k++) {
        wide(at(k), at(k + 1), 2.1, 0.3, '#85807a');
        wide(at(k), at(k + 1), 0.75, 0.42, '#5f5a56');
      }
    }
  // Along the middle of the longest straight piece beside the halls.
  const [a, b] = rails.flatMap(between).filter(([p, q]) => Math.min(p[1], q[1]) > -226 && Math.min(p[0], q[0]) > -230 && Math.max(p[0], q[0]) < 240)
    .sort((p, q) => Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) - Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]))[0] ?? [];
  if (a && b) {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const s = new Site({ x: a[0], z: a[1], dirX: (b[0] - a[0]) / long, dirZ: (b[1] - a[1]) / long }, f, heightAt);
    const cars = Math.min(3, Math.floor(long / 29));
    for (let k = 0; k < cars; k++) {
      const u = long / 2 + (k - (cars - 1) / 2) * 28.6;
      const y = s.g(u, 0) + 0.9;
      s.box(u, 0, y, [28, 2.65, 2.9], '#c4302b', '#b9bcbd');
      s.box(u, 0, y + 1.1, [27.4, 2.75, 1.1], '#26323b');
      s.box(u, 0, y - 0.1, [28, 2.7, 0.35], '#2b4a8f');
    }
  }
  const mesh = new THREE.Mesh(f.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
  mesh.name = 'Railway';
  mesh.receiveShadow = true;
  return mesh;
}

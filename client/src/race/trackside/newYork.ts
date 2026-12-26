/**
 * The port of Red Hook in Brooklyn and the harbour around it: quay walls, the cruise terminal with a liner alongside,
 * the shed of Pier 11, container cranes and stacks, and what people know New York by: One World Trade Center, the
 * bridges and the Statue of Liberty. The other towers and Governors Island are plain blocks from the map.
 *
 * Outlines and places are from the map (tracks/source/city.py), heights of the sheds and the cranes from the laser survey.
 * Ships, containers, colours and details are our own.
 */
import { barriersOf, roadLift, type Side, type Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { runoff } from '../../../../rules/openwheel/runoff';
import { createRng } from '../../../../shared/rng';
import { FlatBuilder, hash2, Site, type Frame, type V3 } from './build';
import { parked } from './around';
import { hull, stripe, strokes } from './burke';
import { drawBuildings } from './city';
import { block, ringOf, turned, type HeightAt } from './landmarks';
import type { Room } from './room';

export type PortOutlines = Record<'terminal' | 'shed', number[]>;

export interface Harbour {
  /** Of each piece of land: its edge, then those of the holes in it, as x, z of each corner. */
  land: number[][][];
  /** Height, then x, z of each corner. */
  towers: number[][];
  island: number[][];
  /** x, z of each. */
  trees: number[];
}

export interface Port {
  outlines: PortOutlines;
  /** The edges of the water, with the land on the right of whoever looks from corner to corner. */
  quays: readonly number[][];
  far: Harbour;
  heightAt: HeightAt;
  sea: number;
  /** Where the ground that is drawn ends (z). */
  north: number;
  /** Is this open, paved ground of the port, that far from buildings and water (m)? */
  yard: (x: number, z: number, margin: number) => boolean;
}

export interface PortScene {
  /** What stands near the lap. Cameras can't see through it. */
  solid: THREE.Mesh[];
  rest: THREE.Mesh[];
  /** Outlines of what nothing else may stand on. */
  taken: number[][];
}

type Point = readonly [x: number, z: number];

const WHITE = '#eeefec';
const CLOTH = '#f7f7f4';
const CONCRETE = '#b4b1a8';
const WET = '#6f6c62';
const STEEL = '#8d9297';
const DARK = '#23272d';
const GLASS = '#4a6070';
const RED = '#c23a2e';
const ORANGE = '#e2702a';
const BLUE = '#2c4fa3';
const COPPER = '#7fb39c';
const GRANITE = '#c3b69d';

/** How far the land beyond the ground that is drawn lies above the water (m). */
export const FAR_LAND = 1.6;

/** A place to build in, by the ends of its front: its depth is to the right of whoever walks from one to the other. */
const between = ([x, z]: Point, [x1, z1]: Point): { frame: Frame; long: number } => {
  const long = Math.hypot(x1 - x, z1 - z);
  return { frame: { x, z, dirX: (x1 - x) / long, dirZ: (z1 - z) / long }, long };
};

/** The front of the container quay, from its south-western end. The port is behind it. */
const QUAY = between([-172, -262], [142, -517]);
/** Along the quay, how high the end of the boom is lifted (m, 0 for level) and the colour of each crane. */
const CRANES = [[62, 0, ORANGE], [118, 46, ORANGE], [196, 46, '#3f6fb5'], [262, 0, RED], [330, 46, ORANGE]] as const;

export function newYork(track: Track, room: Room, port: Port): PortScene {
  const { outlines, sea, heightAt, far } = port;
  const taken: number[][] = [];
  const near = new FlatBuilder();
  quays(near, room, port);
  terminal(near, outlines.terminal, heightAt);
  shed(near, outlines.shed, heightAt);
  const quay = new Site(QUAY.frame, near, heightAt);
  for (const [u, lifted, colour] of CRANES) crane(quay, u, lifted, colour);
  gantries(near, track);
  for (const [from, middle, to] of FOOTBRIDGES) footbridge(near, room, from, middle, to, heightAt);
  landing(near, heightAt, sea);

  const ships = new FlatBuilder();
  // Along the outside of Pier 12, where the big liners lie.
  {
    const [a, b] = [ringOf(outlines.terminal)[2]!, ringOf(outlines.terminal)[3]!];
    const { frame, long } = between([a.x, a.y], [b.x, b.y]);
    const [x, z] = new Site(frame, ships, () => 0).at(long / 2 + 18, -29);
    liner(ships, x, z, Math.atan2(-frame.dirX, -frame.dirZ), sea);
  }
  tanker(ships, -227, 108, Math.atan2(35, -39), sea);
  tug(ships, -8, -210, 2.2, sea, RED);
  barge(ships, 34, -292, Math.atan2(314, -255), sea);
  tug(ships, -640, -60, 3.9, sea, BLUE);
  barge(ships, -690, -118, 3.75, sea);
  ferry(ships, -930, 190, 2.8, sea);
  taxi(ships, -655, 78, 0.5, sea, '#e8b71f');
  // Along the shed.
  taxi(ships, -40, -106, 2.42, sea, '#2f6fb0');
  taxi(ships, 5, -157, 2.42, sea, WHITE);

  const skyline = new FlatBuilder();
  const land = sea + FAR_LAND;
  oneWorldTrade(skyline, land);
  liberty(skyline, land);
  // Towers of the Brooklyn Bridge, then those of the Manhattan Bridge: Brooklyn first.
  bridge(skyline, [1301, -2511], [921, -2888], { tower: 84, deck: 40, stone: true }, sea);
  bridge(skyline, [1739, -2647], [1515, -3084], { tower: 102, deck: 42, stone: false }, sea);

  /** Part of Governors Island is on the ground that is drawn for the port, part of it beyond. */
  const floor: HeightAt = (x, z) => (z > port.north ? heightAt(x, z) : land);
  const paint = new FlatBuilder();
  attackMode(paint, track);
  carPark(near, paint, room, port);

  const boxes = containers(room, port, taken);
  const buildings = (list: readonly number[][], walls: readonly string[], detail: number, groundAt: HeightAt = () => land) =>
    drawBuildings({ buildings: list.map(([high, ...ring]) => [0, high!, detail, ...ring]) }, groundAt, { walls, roofs: ['#a9a8a3', '#8f908e'], tiles: ['#8a8176'], houses: 9, windows: [4.5, 1.6] });
  const meshes = (faces: FlatBuilder, name: string, shadow: boolean) => {
    const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, shadowSide: THREE.BackSide }));
    mesh.name = name;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    return mesh;
  };
  const lines = meshes(paint, 'Markings', false);
  Object.assign(lines.material as THREE.Material, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  return {
    solid: [meshes(near, 'Landmarks', true), ...boxes],
    rest: [
      meshes(ships, 'Ships', true), meshes(skyline, 'Skyline', false), lines, island(far, land), woods(far.trees, floor),
      ...buildings(far.towers, ['#a9b4bd', '#c3bfb4', '#9aa3ab', '#b8a48f', '#8f9ca8', '#cfccc4', '#a88a76'], 1),
      ...buildings(far.island, ['#a5604a', '#96543f', '#b98a68'], 1, floor),
    ],
    taken,
  };
}

/** Concrete from under the water up to a kerb along the edge, dark where the tide reaches. */
/** @param bollardsTo there are none further from the lap than this (m) */
export function quays(faces: FlatBuilder, room: Room, { quays: lines, heightAt, sea }: Pick<Port, 'quays' | 'heightAt' | 'sea'>, bollardsTo = Infinity): void {
  const [WIDE, KERB] = [2.6, 0.07];
  for (const flat of lines) {
    const line = ringOf(flat);
    // At a corner the edge of the paving is where that of both sides meet.
    const inland = line.map((p, i) => {
      const [a, b] = [line[i - 1], line[i + 1]].map((q, k) => (q ? (k ? q.clone().sub(p) : p.clone().sub(q)).normalize() : null));
      const [d0, d1] = [a ?? b!, b ?? a!];
      const [n0, n1] = [d0, d1].map((d) => new THREE.Vector2(d.y, -d.x)) as [THREE.Vector2, THREE.Vector2];
      const n = n0.clone().add(n1);
      const share = Math.max(0.75, n.length() / 2);
      n.normalize();
      // Narrower where the barriers stand near the edge.
      let wide = WIDE / share;
      while (wide > 0.3 && !room.free(p.x + n.x * wide, p.y + n.y * wide, 0.5)) wide -= 0.3;
      return n.multiplyScalar(wide);
    });
    const top = line.map((p, i) => Math.max(sea + 1.5, heightAt(p.x + inland[i]!.x * 1.5, p.y + inland[i]!.y * 1.5), heightAt(p.x + inland[i]!.x, p.y + inland[i]!.y)) + KERB);
    for (let i = 0; i + 1 < line.length; i++) {
      const [p, q] = [line[i]!, line[i + 1]!];
      const [m, n] = [inland[i]!, inland[i + 1]!];
      const at = (a: THREE.Vector2, y: number): V3 => [a.x, y, a.y];
      const tide = sea + 0.9;
      faces.quad(at(p, sea - 1), at(q, sea - 1), at(q, tide), at(p, tide), WET);
      faces.quad(at(p, tide), at(q, tide), at(q, top[i + 1]!), at(p, top[i]!), CONCRETE);
      faces.quad(at(p, top[i]!), at(q, top[i + 1]!), [q.x + n.x, top[i + 1]!, q.y + n.y], [p.x + m.x, top[i]!, p.y + m.y], '#a9a69c');
      // Down to the ground behind it.
      faces.quad([p.x + m.x, top[i]!, p.y + m.y], [q.x + n.x, top[i + 1]!, q.y + n.y], [q.x + n.x, top[i + 1]! - 0.8, q.y + n.y], [p.x + m.x, top[i]! - 0.8, p.y + m.y], CONCRETE);
      const long = p.distanceTo(q);
      // Bollards.
      for (let d = 9; d < long - 4; d += 22) {
        const b = p.clone().lerp(q, d / long).addScaledVector(m, 0.25);
        if (room.free(b.x, b.y, 0.6) && room.fromRoad(b.x, b.y, Math.min(bollardsTo, 1000)) <= bollardsTo) faces.box([b.x, top[i]! + ((top[i + 1]! - top[i]!) * d) / long, b.y], 0.6, [0.5, 0.55, 0.5], DARK);
      }
    }
  }
}

/** A word on something upright, about (u, y). It reads from the front of the site, or from its back. */
export function letters(s: Site, word: string, u: number, v: number, y: number, high: number, colour: string, behind = false): void {
  const way = behind ? -1 : 1;
  strokes(word, high, (a, b) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [nx, ny] = [((a[1] - b[1]) / l) * high * 0.085, ((b[0] - a[0]) / l) * high * 0.085];
    const p = ([right, up]: readonly [number, number], side: number): V3 => s.p(u - way * (right + nx * side), v, y - high / 2 + up + ny * side);
    s.faces.quad(p(a, 1), p(b, 1), p(b, -1), p(a, -1), colour);
  });
}

/** The cruise terminal on Pier 12: a long white hall, glass all along, with a row of gables on the roof. */
function terminal(faces: FlatBuilder, outline: readonly number[], heightAt: HeightAt): void {
  const [a, b, , d] = ringOf(outline) as [THREE.Vector2, THREE.Vector2, THREE.Vector2, THREE.Vector2];
  // Its front is to the basin. The pier is behind it, up to the liner.
  const { frame, long } = between([a.x, a.y], [b.x, b.y]);
  const deep = a.distanceTo(d);
  const s = new Site(frame, faces, heightAt);
  const y = s.ground(0, long, 0, deep).hi;
  const box = (u0: number, u1: number, v0: number, v1: number, from: number, to: number, colour: string, top = colour) =>
    s.box((u0 + u1) / 2, (v0 + v1) / 2, y + from, [u1 - u0, v1 - v0, to - from], colour, top);
  box(0, long, 0, deep, -2, 9.4, WHITE, '#c9ccca');
  box(-0.1, long + 0.1, -0.1, deep + 0.1, 1.2, 4, GLASS);
  box(-0.1, long + 0.1, -0.1, deep + 0.1, 5.6, 7.6, '#6f8796');
  box(-0.25, long + 0.25, -0.25, deep + 0.25, 8.6, 9.5, BLUE, '#c9ccca');
  const bay = long / 18;
  for (let i = 0; i <= 18; i++) for (const v of [-0.2, deep + 0.2]) s.box(i * bay, v, y - 1, [0.7, 0.5, 9.6], WHITE);
  for (let i = 0; i < 9; i++) {
    const [u0, u1] = [i * 2 * bay + 1.2, (i + 1) * 2 * bay - 1.2];
    const top = (u0 + u1) / 2;
    const p = (u: number, v: number, up: number) => s.p(u, v, y + up);
    for (const [u, colour] of [[u0, '#dfe2e0'], [u1, '#cfd3d2']] as const) faces.quad(p(u, 3, 9.4), p(u, deep - 3, 9.4), p(top, deep - 3, 13), p(top, 3, 13), colour);
    for (const v of [3, deep - 3]) faces.tri(p(u0, v, 9.4), p(u1, v, 9.4), p(top, v, 13), GLASS);
  }
  // The way in, at the end that the race comes to.
  s.box(long + 1.5, deep / 2, y + 4.4, [3, deep - 8, 0.5], CLOTH);
  const end = new Site(between([b.x, b.y], [ringOf(outline)[2]!.x, ringOf(outline)[2]!.y]).frame, faces, heightAt);
  letters(end, 'BROOKLYN', deep / 2, -0.35, y + 6.7, 2.2, BLUE);
  letters(s, 'CRUISE TERMINAL', long * 0.62, -0.35, y + 6.6, 2.2, BLUE);
}

/** The long grey shed of Pier 11, between the pits and the Atlantic Basin. */
function shed(faces: FlatBuilder, outline: readonly number[], heightAt: HeightAt): void {
  const ring = ringOf(outline);
  const base = Math.max(...ring.map((p) => heightAt(p.x, p.y)));
  block(faces, ring, base - 2, base + 10, '#a7b0b5', '#d0d2cf');
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]!;
    const { frame, long } = between([p.x, p.y], [q.x, q.y]);
    if (long < 20) return;
    const s = new Site(frame, faces, () => base);
    const count = Math.floor(long / 11);
    for (let k = 0; k < count; k++) {
      const u = ((k + 0.5) * long) / count;
      // The outline runs with its inside on one side or the other: doors on both faces of the wall.
      s.box(u, 0, base, [6.2, 0.36, 5.2], k % 3 ? '#5c7686' : '#8b979d');
      s.box(u - long / count / 2, 0, base - 1, [0.4, 0.7, 11.2], '#8f999f');
    }
    s.box(long / 2, 0, base + 6.6, [long, 0.3, 1.5], '#6d8594');
    s.box(long / 2, 0, base + 9.6, [long + 0.4, 0.8, 0.8], '#dfe1de');
  });
}

/** A container crane: a gate over the rails, with a long boom out over the water. Lifted when there is no ship. */
function crane(s: Site, u: number, lifted: number, colour: string): void {
  const y = Math.max(s.g(u, 6), s.g(u, 22));
  const [LEG, HIGH, APEX] = [9, 34, 56];
  const [front, back] = [5, 23];
  for (const v of [front, back]) {
    for (const side of [-LEG, LEG]) s.box(u + side, v, y, [1.5, 1.5, HIGH], colour);
    s.box(u, v, y + 1.2, [2 * LEG + 6, 1.8, 1.6], colour);
    s.box(u, v, y + 12, [2 * LEG, 1.2, 1.4], colour);
    s.box(u, v, y + HIGH - 1.5, [2 * LEG + 1.5, 1.6, 2], colour);
  }
  for (const side of [-LEG, LEG]) {
    s.box(u + side, (front + back) / 2, y + 12, [1.2, back - front, 1.4], colour);
    s.beam([u + side, front, y + 13], [u + side, back, y + HIGH - 1], 0.8, colour);
    s.beam([u + side * 0.3, front, y + HIGH], [u + side * 0.3, front + 5, y + APEX], 1, colour);
    s.beam([u + side * 0.3, back, y + HIGH], [u + side * 0.3, front + 5, y + APEX], 0.8, colour);
  }
  s.box(u, front + 5, y + APEX, [6.5, 1.4, 1.2], colour);
  // The bridge behind, with the house of its machines, and the boom in front.
  const REACH = 44;
  const tip: [v: number, up: number] = lifted ? [front - 8, HIGH + lifted - 4] : [front - REACH, HIGH];
  for (const side of [-2.6, 2.6]) {
    s.beam([u + side, front, y + HIGH], [u + side, back + 16, y + HIGH], 1.4, colour);
    s.beam([u + side, front, y + HIGH], [u + side, tip[0], y + tip[1]], 1.3, colour);
    s.beam([u + side, front + 5, y + APEX], [u + side, (tip[0] * 2 + front) / 3, y + (tip[1] * 2 + HIGH) / 3 + 1], 0.4, colour);
    s.beam([u + side, front + 5, y + APEX], [u + side, back + 14, y + HIGH + 1], 0.4, colour);
  }
  for (const share of [0.33, 0.66, 1]) s.box(u, front + (tip[0] - front) * share, y + HIGH + (tip[1] - HIGH) * share, [5.4, 1, 1], colour);
  s.box(u, back + 7, y + HIGH + 1.4, [6.5, 10, 4.5], WHITE);
  s.box(u + 3.6, front + 9, y + HIGH - 4, [2.2, 2.6, 2.6], GLASS);
}

const CONTAINER = { long: 12.2, wide: 2.44, high: 2.6 };
/** Mostly blue, as on the photo from the air. */
const COLOURS = ['#3f7fb0', '#2f5f96', '#3f7fb0', '#b5452f', '#a63a3a', '#d8d5cc', '#27456e', '#c77a2e', '#8c8f92', '#3c7a5a'];

/** Stacks of containers wherever the port has room for them, in line with the quay. One box, drawn many times over. */
function containers(room: Room, { heightAt, yard }: Port, taken: number[][]): THREE.Mesh[] {
  const s = new Site(QUAY.frame, new FlatBuilder(), heightAt);
  const [BAYS, ROWS] = [4, 5];
  const [bay, row] = [CONTAINER.long + 0.5, CONTAINER.wide + 0.25];
  const [long, deep] = [BAYS * bay, ROWS * row];
  const places: { at: V3; colour: string }[] = [];
  for (let u0 = -40; u0 < 640; u0 += long + 15)
    for (let v0 = 30; v0 < 380; v0 += deep + 9) {
      const spots = [0, 0.25, 0.5, 0.75, 1].flatMap((a) => [0, 0.5, 1].map((b) => s.at(u0 + a * long, v0 + b * deep)));
      // From above, the port needs its open lanes too.
      if (hash2(Math.round(u0), v0) < 0.12 || !spots.every(([x, z]) => yard(x, z, 5) && room.free(x, z, 9))) continue;
      const y = Math.max(...spots.map(([x, z]) => heightAt(x, z)));
      // Near the road they are low, so that there is something to see behind them.
      const most = spots.some(([x, z]) => room.fromRoad(x, z, 34) < 34) ? 2 : 4;
      taken.push([[0, 0], [long, 0], [long, deep], [0, deep]].flatMap(([a, b]) => s.at(u0 + a!, v0 + b!)));
      for (let i = 0; i < BAYS; i++)
        for (let j = 0; j < ROWS; j++) {
          const n = Math.round(hash2(places.length + i, j) * most * 0.75 + hash2(Math.round(u0) + i, v0) * most * 0.45);
          for (let k = 0; k < Math.min(most, n); k++)
            places.push({
              at: s.p(u0 + (i + 0.5) * bay, v0 + (j + 0.5) * row, y + k * CONTAINER.high),
              // Several of a kind stand together.
              colour: COLOURS[Math.floor(hash2(places.length >> 1, 7) * COLOURS.length)]!,
            });
        }
    }
  const geometry = new THREE.BoxGeometry(CONTAINER.wide, CONTAINER.high, CONTAINER.long).translate(0, CONTAINER.high / 2, 0);
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ roughness: 0.8 }), places.length);
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw);
  const [one, c] = [new THREE.Vector3(1, 1, 1), new THREE.Color()];
  places.forEach(({ at, colour }, i) => {
    mesh.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(...at), turn, one));
    mesh.setColorAt(i, c.set(colour).offsetHSL(0, 0, (hash2(i, 5) - 0.5) * 0.05));
  });
  mesh.name = 'Containers';
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return [mesh];
}

/** The cars of the cruise passengers, on the open ground between the terminal and the old warehouses. */
function carPark(faces: FlatBuilder, paint: FlatBuilder, room: Room, { heightAt, yard }: Port): void {
  const { frame, long } = between([-528, 134], [-372, 38]);
  const [s, lines] = [faces, paint].map((f) => new Site(frame, f, heightAt)) as [Site, Site];
  const rng = createRng(77);
  const BAY = 2.7;
  const free = (u: number, v: number) => { const [x, z] = s.at(u, v); return yard(x, z, 3) && room.free(x, z, 6); };
  for (let v = 26; v < 130; v += 18)
    for (const back of [0, 5.4])
      for (let u = 0; u + 3 * BAY < long; u += 3 * BAY) {
        if (![0, 3 * BAY].every((du) => free(u + du, v + back) && free(u + du, v + back + 5))) continue;
        const [x, z] = s.at(u, v + back);
        parked(new Site({ ...frame, x, z }, faces, heightAt), 3 * BAY, rng);
        for (let k = 0; k <= 3; k++) {
          const at = u + k * BAY;
          const y = Math.max(s.g(at, v + back), s.g(at, v + back + 5)) + 0.04;
          stripe(lines, [at, v + back], [at, v + back + 5], 0.14, y, '#dcdcd6');
        }
      }
}

/** Moves something built about the origin, its bow at +z, to its place on the water. */
export function afloat(target: FlatBuilder, own: FlatBuilder, x: number, z: number, heading: number, sea: number): void {
  const geometry = own.build().rotateY(heading).translate(x, sea, z);
  const { position, color } = geometry.attributes as Record<string, THREE.BufferAttribute>;
  const c = new THREE.Color();
  const at = (i: number): V3 => [position!.getX(i), position!.getY(i), position!.getZ(i)];
  for (let i = 0; i < position!.count; i += 3) target.tri(at(i), at(i + 1), at(i + 2), c.fromBufferAttribute(color!, i));
}

/** An ocean liner, 290 m long: a black hull, white decks of cabins and a red funnel. */
function liner(target: FlatBuilder, x: number, z: number, heading: number, sea: number): void {
  const f = new FlatBuilder();
  const [BLACK, LINE] = ['#1f242c', '#8f2b26'];
  hull(f, [[145, 0.3, 5, 17], [136, 4, 0, 16.6], [118, 10.5, -1, 15.5], [92, 16, -1, 14.5], [-120, 16, -1, 14.5], [-138, 13.5, -0.5, 14.8], [-145, 11, 4, 15]], BLACK, BLACK);
  f.box([0, -0.6, -14], 0, [32.3, 1.5, 208], LINE);
  const decks: [from: number, to: number, half: number][] = [[-134, 104, 15.6], [-130, 98, 15.6], [-126, 92, 15.6], [-122, 88, 15.4], [-116, 86, 15.4], [-108, 82, 15.2], [-96, 78, 15], [-70, 72, 13]];
  decks.forEach(([from, to, half], i) => {
    const y = 14.4 + i * 3;
    f.box([0, y, (from + to) / 2], 0, [half * 2 - 1.6, 3, to - from - 1.6], '#51636f');
    f.box([0, y + 1.7, (from + to) / 2], 0, [half * 2, 1.35, to - from], '#f3f3f0', '#d9cdb6');
  });
  // Walls between the balconies.
  for (let z0 = -104; z0 < 78; z0 += 7) for (const side of [-1, 1]) f.box([side * 14.9, 17, z0], 0, [0.8, 17, 0.5], '#f3f3f0');
  f.box([0, 38.4, 66], 0, [35, 3.2, 9], '#f3f3f0');
  f.box([0, 39.2, 66], 0, [35.2, 1.5, 9.2], '#33424d');
  f.box([0, 38.4, -36], 0, [13, 7, 24], '#f3f3f0');
  f.box([0, 45.4, -36], 0, [10, 12, 17], '#c5402f');
  f.box([0, 57.4, -36], 0, [10.4, 3, 17.4], BLACK);
  f.box([0, 41.6, 50], 0, [1.4, 17, 1.8], WHITE);
  f.box([0, 38.4, 12], 0, [16, 0.4, 34], '#55b7cc');
  for (let z0 = -90; z0 < 78; z0 += 15) for (const side of [-1, 1]) f.box([side * 16.2, 19, z0], 0, [2, 2.6, 9.6], ORANGE);
  afloat(target, f, x, z, heading, sea);
}

/** An old coastal tanker, 52 m long, a museum ship in the basin. */
function tanker(target: FlatBuilder, x: number, z: number, heading: number, sea: number): void {
  const f = new FlatBuilder();
  hull(f, [[26, 0.2, 1.5, 4.6], [23, 2.6, -0.5, 4], [15, 4.4, -0.5, 3], [-20, 4.4, -0.5, 3], [-26, 2.6, 0.6, 3.6]], '#a83c35', '#c4544c');
  f.box([0, 3, -17], 0, [7.4, 2.8, 13], '#eeeadd');
  f.box([0, 5.8, -14.5], 0, [6, 2.6, 6], '#eeeadd');
  f.box([0, 6.6, -14.5], 0, [6.1, 1.1, 6.1], '#33424d');
  f.box([0, 5.8, -20], 0, [2.4, 4.6, 2.4], '#2a2c30');
  f.box([0, 3, 4], 0, [0.3, 10, 0.3], STEEL);
  f.box([0, 2.9, 3], 0, [1.1, 0.8, 26], '#9b9f9f');
  afloat(target, f, x, z, heading, sea);
}

function tug(target: FlatBuilder, x: number, z: number, heading: number, sea: number, colour: string): void {
  const f = new FlatBuilder();
  hull(f, [[14, 0.4, 1, 4.2], [11, 3, -0.4, 3.4], [4, 4.4, -0.4, 2.4], [-11, 4.4, -0.4, 1.9], [-14, 3.4, 0, 1.9]], '#2a2c30', colour);
  f.box([0, 1.9, 2], 0, [5.6, 2.8, 10], WHITE);
  f.box([0, 4.7, 4], 0, [4.4, 2.8, 4.4], WHITE);
  f.box([0, 5.6, 4], 0, [4.5, 1.3, 4.5], '#33424d');
  f.box([0, 4.7, -1.4], 0, [1.7, 3.6, 1.7], colour);
  afloat(target, f, x, z, heading, sea);
}

/** With gravel on it. */
function barge(target: FlatBuilder, x: number, z: number, heading: number, sea: number): void {
  const f = new FlatBuilder();
  f.box([0, -0.5, 0], 0, [13, 3, 58], '#5b4c43', '#4a4643');
  const N = 4;
  for (let i = 0; i < N; i++) {
    const z0 = -21 + i * 14;
    const [a, b, c, d, top]: V3[] = [[-5.6, 2.5, z0 - 7], [5.6, 2.5, z0 - 7], [5.6, 2.5, z0 + 7], [-5.6, 2.5, z0 + 7], [0, 6.2, z0]] as [V3, V3, V3, V3, V3];
    for (const [p, q] of [[a, b], [b, c], [c, d], [d, a]] as const) f.tri(p!, q!, top!, i % 2 ? '#a79c88' : '#b5a992');
  }
  afloat(target, f, x, z, heading, sea);
}

/** The orange ferry to Staten Island, 94 m long and the same at both ends. */
function ferry(target: FlatBuilder, x: number, z: number, heading: number, sea: number): void {
  const f = new FlatBuilder();
  hull(f, [[47, 3, 1, 5], [41, 8, -0.5, 5], [30, 10.5, -0.5, 5], [-30, 10.5, -0.5, 5], [-41, 8, -0.5, 5], [-47, 3, 1, 5]], '#2f3f5f', ORANGE);
  for (const [y, half, end] of [[5, 10.6, 42], [9, 10.2, 40], [13, 8.6, 34]] as const) {
    f.box([0, y, 0], 0, [half * 2, 4, end * 2], ORANGE, '#c9c6bd');
    f.box([0, y + 1.4, 0], 0, [half * 2 + 0.2, 1.5, end * 2 + 0.2], '#3b3a3d');
  }
  for (const side of [-1, 1]) {
    f.box([0, 17, side * 27], 0, [7, 3, 5], ORANGE);
    f.box([0, 17.8, side * 27], 0, [7.2, 1.3, 5.2], '#33424d');
    f.box([0, 17, side * 9], 0, [3.6, 7.5, 4.4], '#2f3f5f');
  }
  afloat(target, f, x, z, heading, sea);
}

function taxi(target: FlatBuilder, x: number, z: number, heading: number, sea: number, colour: string): void {
  const f = new FlatBuilder();
  hull(f, [[11, 0.3, 1, 2.6], [8, 2.6, -0.3, 2.2], [-11, 3.2, -0.3, 1.9]], colour, DARK);
  f.box([0, 1.9, -2], 0, [5.2, 2.3, 14], colour, WHITE);
  f.box([0, 2.6, -2], 0, [5.3, 1.1, 14.1], '#33424d');
  f.box([0, 4.2, 2.6], 0, [3.4, 1.9, 3.4], colour);
  // Black and white squares along the side, like the cabs.
  for (let k = 0; k < 12; k++) for (const side of [-1, 1]) f.box([side * 3.1, 1.35, -9 + k * 1.4], 0, [0.3, 0.5, 0.7], k % 2 ? WHITE : DARK);
  afloat(target, f, x, z, heading, sea);
}

/** 541 m with its mast: a square base, and eight tall triangles up to a square turned by an eighth. */
function oneWorldTrade(f: FlatBuilder, y: number): void {
  const [x, z, turn] = [-266, -3474, 0.5];
  const corner = (k: number, half: number, up: number, extra = 0): V3 => {
    const a = turn + extra + (k / 4) * 2 * Math.PI;
    return [x + Math.cos(a) * half * Math.SQRT2, y + up, z + Math.sin(a) * half * Math.SQRT2];
  };
  const [BASE, TOP] = [57, 417];
  for (let k = 0; k < 4; k++) {
    f.quad(corner(k, 31, 0), corner(k + 1, 31, 0), corner(k + 1, 31, BASE), corner(k, 31, BASE), '#aebcc6');
    const [low, next] = [corner(k, 31, BASE), corner(k + 1, 31, BASE)];
    const [before, high] = [corner(k - 1, 22, TOP, Math.PI / 4), corner(k, 22, TOP, Math.PI / 4)];
    f.tri(low, next, high, '#7f9db3');
    f.tri(before, low, high, '#a5bfd0');
  }
  turned(f, x, z, y + TOP, [[14, 0], [14, 6], [2.4, 8], [1, 124]], 6, '#c9d2d8');
}

/** On her star-shaped fort and pedestal, 93 m to the torch. She looks to the south-east, at the ships that come in. */
function liberty(f: FlatBuilder, y: number): void {
  const [x, z] = [-2916, -837];
  turned(f, x, z, y, [[46, 0], [44, 11], [0, 11]], 11, '#b7a888');
  turned(f, x, z, y + 11, [[16, 0], [13, 10], [10, 14], [8.6, 34], [10, 36], [0, 36]], 4, GRANITE);
  turned(f, x, z, y + 47, [[6.6, 0], [5.4, 12], [5, 22], [3.4, 28], [1.6, 29], [2.3, 31], [2.2, 34], [0, 35.5]], 8, COPPER);
  // The crown, the raised arm with the torch, and the tablet.
  for (let k = 0; k < 7; k++) {
    const a = (k / 6 - 0.5) * 2.4 + 0.8;
    f.tri([x + Math.cos(a) * 2.2, y + 80, z + Math.sin(a) * 2.2], [x + Math.cos(a + 0.2) * 2.2, y + 80.6, z + Math.sin(a + 0.2) * 2.2], [x + Math.cos(a) * 6, y + 83.5, z + Math.sin(a) * 6], COPPER);
  }
  f.box([x - 4.4, y + 73, z + 1.5], 0.4, [2.4, 13, 2.4], COPPER);
  f.box([x - 4.4, y + 86, z + 1.5], 0.4, [3.6, 1.6, 3.6], COPPER);
  f.box([x - 4.4, y + 87.6, z + 1.5], 0.4, [2, 5, 2], '#e8c25a');
  f.box([x + 4.6, y + 64, z + 2.4], 0.6, [1.6, 7.5, 4.4], COPPER);
}

/** A hanging bridge between its two towers, with the decks that lead to them. */
function bridge(f: FlatBuilder, from: Point, to: Point, { tower, deck, stone }: { tower: number; deck: number; stone: boolean }, sea: number): void {
  const { frame, long } = between(from, to);
  const s = new Site(frame, f, () => sea);
  const HALF = 13;
  const SIDE = 285;
  const colour = stone ? '#b39f83' : '#5f7f9c';
  for (const u of [0, long]) {
    if (stone) {
      // Three legs with two pointed arches between them.
      for (const v of [-HALF, 0, HALF]) s.box(u, v, sea - 1, [12, 7, tower - 8], colour);
      s.box(u, 0, sea - 1, [14, 2 * HALF + 9, deck - 3], colour);
      s.box(u, 0, sea + tower - 17, [12, 2 * HALF + 7, 14], colour);
      s.box(u, 0, sea + tower - 3, [14, 2 * HALF + 9, 3], '#c3b094');
    } else {
      for (const v of [-HALF, HALF]) s.box(u, v, sea - 1, [6, 5, tower + 1], colour);
      for (const y of [deck + 14, tower - 12]) s.box(u, 0, sea + y, [4, 2 * HALF, 9], colour);
      s.box(u, 0, sea - 1, [14, 2 * HALF + 10, 14], '#a9a08f');
    }
  }
  s.box(long / 2, 0, sea + deck - 3, [long + 2 * SIDE, 2 * HALF, 4], stone ? '#8c8578' : '#5f7f9c');
  /** How high the cable hangs, that far from the first tower. */
  const cable = (u: number) => {
    if (u < 0) return tower - 4 + ((tower - deck) * u) / SIDE;
    if (u > long) return tower - 4 - ((tower - deck) * (u - long)) / SIDE;
    return deck + 5 + (tower - deck - 9) * (2 * (u / long) - 1) ** 2;
  };
  const steps = [-SIDE, -SIDE / 2, ...Array.from({ length: 13 }, (_, i) => (i / 12) * long), long + SIDE / 2, long + SIDE];
  for (const v of [-HALF, HALF]) {
    steps.slice(1).forEach((u, i) => s.beam([steps[i]!, v, sea + cable(steps[i]!)], [u, v, sea + cable(u)], 1.6, STEEL));
    for (const u of steps.slice(1, -1)) s.box(u, v, sea + deck, [0.8, 0.8, Math.max(1, cable(u) - deck)], STEEL);
  }
  // Pillars under the ends, in the streets.
  for (const [end, way] of [[0, -1], [long, 1]] as const) for (let k = 1; k <= 4; k++) s.box(end + way * k * 70, 0, sea - 1, [6, 2 * HALF - 4, deck - 2], '#9b9384');
}

/** Governors Island is a park, which the plain land all around isn't. */
function island({ land }: Harbour, y: number): THREE.Mesh {
  const faces = new FlatBuilder();
  for (const [ring] of land) {
    const edge = ringOf(ring!);
    // The piece of land that the old fort stands on.
    if (!holds(edge, -790, -1242) && !holds(edge, -545, -1076)) continue;
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(edge, [])) {
      const at = (n: number): V3 => [edge[n]!.x, y + 0.6, edge[n]!.y];
      faces.tri(at(i!), at(k!), at(j!), '#76875a');
    }
    // Its sea wall.
    edge.forEach((p, i) => {
      const q = edge[(i + 1) % edge.length]!;
      faces.quad([p.x, y - 2.5, p.y], [q.x, y - 2.5, q.y], [q.x, y + 0.6, q.y], [p.x, y + 0.6, p.y], '#97907f');
    });
  }
  // Castle Williams, round and red.
  turned(faces, -790, -1242, y, [[32, 0], [32, 13], [23, 13], [23, 2]], 14, '#a8573f');
  const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
  mesh.name = 'Skyline';
  return mesh;
}

function holds(ring: readonly THREE.Vector2[], x: number, z: number): boolean {
  let inside = false;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]!;
    if (p.y > z !== q.y > z && x < ((q.x - p.x) * (z - p.y)) / (q.y - p.y) + p.x) inside = !inside;
  });
  return inside;
}

/** Trees that are only seen from across the water: a round crown each. */
function woods(places: readonly number[], heightAt: HeightAt): THREE.InstancedMesh {
  const count = places.length / 2;
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), count);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const size = 7 + hash2(i, 1) * 4;
    mesh.setMatrixAt(i, new THREE.Matrix4().compose(
      new THREE.Vector3(places[2 * i], heightAt(places[2 * i]!, places[2 * i + 1]!) + size * 0.8, places[2 * i + 1]),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), hash2(i, 2) * 6),
      new THREE.Vector3(size, size * 0.95, size),
    ));
    mesh.setColorAt(i, c.set(['#4f6b3c', '#5c7844', '#46603a', '#6a8148'][i % 4]!));
  }
  mesh.name = 'Trees';
  mesh.computeBoundingSphere();
  return mesh;
}

/** Frames over the road: metres from the start line, and what they say. */
const GANTRIES: { at: number; colour: string; word?: string }[] = [
  { at: 1335, colour: RED, word: 'BROOKLYN' },
  { at: 1630, colour: '#3b3f9e', word: 'NEW YORK' },
];

function gantries(faces: FlatBuilder, track: Track): void {
  const { main } = track.paths;
  const barriers = barriersOf(track, runoff.width);
  for (const { at, colour, word } of GANTRIES) {
    const edge = (side: Side) => side * ((side > 0 ? barriers.right : barriers.left)[main.indexAt(at)]! + 1.5);
    const [a, b] = [edge(-1), edge(1)].map((lateral) => main.pointAt(at, lateral)) as [[number, number], [number, number]];
    const { frame, long } = between(a, b);
    const s = new Site(frame, faces, (x, z) => track.heightAt(x, z));
    const y = Math.max(s.g(0, 0), s.g(long, 0));
    for (const u of [0, long]) s.box(u, 0, y - 1, [0.9, 1.4, 7.2], colour);
    s.box(long / 2, 0, y + 6.2, [long + 0.9, 1.4, 1.9], colour);
    if (word) for (const behind of [false, true]) letters(s, word, long / 2, behind ? 0.73 : -0.73, y + 7.15, 1.15, WHITE, behind);
  }
}

/** The two footbridges of race week in 2022: from end to end, with the pillar between the two sides of the lap. */
const FOOTBRIDGES: [Point, Point, Point][] = [
  [[-194.4, 150], [-198.4, 184.5], [-201.2, 209.4]],
  [[-334, 20.5], [-355, 35], [-387.5, 58.5]],
];

/** A deck between dark screens, on white blocks, with stairs at both ends. */
function footbridge(faces: FlatBuilder, room: Room, from: Point, middle: Point, to: Point, heightAt: HeightAt): void {
  const { frame, long } = between(from, to);
  const s = new Site(frame, faces, heightAt);
  const half = Math.hypot(middle[0] - from[0], middle[1] - from[1]);
  const y = Math.max(...[0, half, long].map((u) => s.g(u, 0)));
  const DECK = 6.8;
  s.box(long / 2, 0, y + DECK - 0.5, [long, 5.2, 0.6], '#5b6066');
  for (const v of [-2.6, 2.6]) {
    s.box(long / 2, v, y + DECK, [long, 0.12, 2.3], '#39424d');
    for (let u = 0; u <= long; u += long / 14) s.box(u, v, y + DECK - 0.4, [0.22, 0.3, 2.9], STEEL);
  }
  for (const u of [0, long]) s.box(u, 0, y - 0.6, [3, 6, DECK + 0.1], WHITE);
  // The pillar stands where there is most room between the walls.
  const spots = [0, 1, -1, 2, -2, 3, -3, 4, -4].map((d) => half + d);
  const free = spots.find((u) => [-2, 0, 2].every((v) => [-0.4, 0.4].every((du) => room.free(...s.at(u + du, v), -0.2))));
  if (free !== undefined) s.box(free, 0, y - 0.6, [0.7, 4, DECK + 0.1], WHITE);
  for (const [end, way] of [[0, -1], [long, 1]] as const)
    for (let k = 0; k < 8; k++) s.box(end + way * 1.9, -6.4 + k * 0.45, y - 0.5, [2.2, 0.5, 0.5 + ((k + 1) / 8) * DECK], '#c9cccb');
}

/** The ferry landing in the Atlantic Basin: a pontoon under a white roof, and the way down to it. */
function landing(faces: FlatBuilder, heightAt: HeightAt, sea: number): void {
  const { frame, long } = between([-290.5, 78], [-272, 95]);
  const s = new Site(frame, faces, () => sea);
  s.box(long / 2, 0, sea - 0.4, [long + 3, 11, 1.3], '#7c7f80', '#a5a7a5');
  for (const u of [1, long - 1]) for (const v of [-4, 4]) s.box(u, v, sea, [0.3, 0.3, 4.6], STEEL);
  s.box(long / 2, 0, sea + 4.4, [long + 1, 9.5, 0.4], WHITE);
  const y = heightAt(-303.5, 109) + 0.15;
  faces.quad([-285.5, sea + 1, 88.5], [-284, sea + 1, 90.2], [-300.6, y, 107.9], [-302.4, y, 106.1], '#b9bbb8');
}

/** The words on the wide outside of the hairpin at the end of the quay, where cars picked up their extra power. */
function attackMode(faces: FlatBuilder, track: Track): void {
  const { main } = track.paths;
  const HAIRPIN = (track.def.data!.turns as { s: number }[])[9]!.s;
  const Y = roadLift('main') + 0.014;
  // Outside of a corner to the right is on the left. The words read from the road.
  const out = -Math.sign(main.ks[main.indexAt(HAIRPIN)]!);
  for (const [word, from] of [['ATTACK', -34], ['MODE', 26]] as const) {
    const HIGH = 2.6;
    strokes(word, HIGH, (a, b) => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [nx, ny] = [((a[1] - b[1]) / l) * HIGH * 0.09, ((b[0] - a[0]) / l) * HIGH * 0.09];
      const p = ([right, up]: readonly [number, number], side: number): V3 => {
        const s = main.wrap(HAIRPIN + from - out * (right + nx * side));
        const [x, z] = main.pointAt(s, out * (main.halfAt(s) - 4.4 + up + ny * side));
        return [x, track.heightOn('main', s, x, z) + Y, z];
      };
      // In short pieces, or it would cut the corner.
      const n = Math.ceil(l / 1.2);
      for (let k = 0; k < n; k++) {
        const at = (t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] as const;
        faces.quad(p(at(k / n), 1), p(at((k + 1) / n), 1), p(at((k + 1) / n), -1), p(at(k / n), -1), '#e9e6f4');
      }
    });
  }
}

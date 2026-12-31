/**
 * Tokyo at night around the Shuto C1 Tower Loop: the road on its viaduct, in its cuttings and under the roofs of its
 * tunnels, the streets below with their buildings and lights, and Tokyo Tower. tracks/city/shuto-c1.json has the
 * buildings as rectangles and how far the road is above the street (ESTIMATES: see the circuit's notes in
 * tracks/source/circuits.py). The tower stands where the real one does; its shape is by eye.
 */
import { barriersOf, roadLift, type Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import { runoff } from '../../../../rules/openwheel/runoff';
import city from '../../../../tracks/city/shuto-c1.json';
import type { GroundShape } from '../ground';
import { FlatBuilder, hash2, type V3 } from './build';
import type { Roof } from './overpass';

export const SHUTO = 'shuto-c1';

/** The deck goes this far past the barriers, and past the middle of the pit lane on its side (m). */
const EDGE = 0.9;
const PAST_PITS = 24;
/** Higher over the street than this, the road stands on piers. Lower, on a wall down to the street (m). */
const ON_PIERS = 4.5;
const GIRDER = 2.1;
/** The viaduct, walls and paint are drawn in pieces this long (m). */
const PIECE = 6;
const PIER = { every: 6, wide: 2.6, beam: 1.7 };
/** Inside a tunnel: from the road to the ceiling, and from there to the top of the roof at least (m). */
const CEILING = 5.6;
const SLAB = 1.1;
/** The parapet round a cutting stands this far over the street (m). */
const PARAPET = 1.1;
const LAMP = { every: 7, high: 9.5, arm: 2.4 };
/** The streets below are drawn in pieces no longer than this (m), with a lamp for each. */
const STREET_PIECE = 50;
/** Wide, middling and narrow streets under their lamps. */
const ASPHALT_LIT = ['#4d4337', '#40382f', '#322d29'];
const MARGIN = 460;
/** The ground's small squares, where the lap lies in a cutting (m). */
const FINE = 5;
/** How far the street's strip reaches from the lap's edge, to meet those squares (m). */
const APRON = 9;
/** The lowest building stands this far into the ground (m). */
const FOOTING = 3;
const ROAD = roadLift('main');

const CONCRETE = ['#8f9192', '#989a9b'];
const UNDERSIDE = '#55585c';
const DECK = '#3a3d42';
const TILE = '#b9b3a2';
const SOOT = '#6c6a66';
const LINE = '#d9d9d2';
const SODIUM = '#ffb964';
const WHITE_LAMP = '#ffe9c4';
const STREET = ['#191c22', '#1d2026', '#16191e', '#20232a'];
const FACADES = ['#23262d', '#2a2d33', '#1e2127', '#30323a', '#262a33', '#33363b'];
const TOWER = { high: 333, half: 47, orange: '#ff7a1c', white: '#ffe6c8', deck: [125, 150] as const, top: [223, 250] as const };

interface CityFile {
  /** For every piece of the lap in turn: metres from the street up to the road. Negative in a cutting or a tunnel. */
  above: number[];
  tower: number[];
  /** x, z, width, depth, turn and height of each. */
  buildings: number[][];
  /** For each street its width, then x and z of each point along it. */
  streets: number[][];
}

export interface Shuto {
  meshes: THREE.Mesh[];
  solids: Solid[];
  ground: GroundShape;
  roof: Roof;
}

export function buildShuto(track: Track): Shuto | null {
  if (track.def.id !== SHUTO) return null;
  const { above: aboves, tower, buildings, streets } = city as CityFile;
  const { main } = track.paths;
  const pit = track.paths.pit;
  const n = main.count;
  const barriers = barriersOf(track, runoff.width);
  const sOf = (i: number) => (i * main.length) / n;
  const tunnels = ((track.def.data as { tunnels?: { from: number; to: number }[] } | undefined)?.tunnels ?? []).map(({ from, to }) => ({ from, long: main.wrap(to - from) }));
  const inTunnel = (s: number) => tunnels.some(({ from, long }) => main.wrap(s - from) < long);

  /** For each point of the lap: its place, the way it runs, the road's height, the street's, and how far the deck goes to either side. */
  const xs = main.xs, zs = main.zs;
  const dir: [number, number][] = [];
  const roadY: number[] = [];
  const streetY: number[] = [];
  const left: number[] = [];
  const right: number[] = [];
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i + n - 1) % n, (i + 1) % n];
    const [dx, dz] = [xs[b]! - xs[a]!, zs[b]! - zs[a]!];
    const l = Math.hypot(dx, dz) || 1;
    dir.push([dx / l, dz / l]);
    const y = track.heightOn('main', sOf(i), xs[i]!, zs[i]!);
    roadY.push(y);
    streetY.push(y - aboves[Math.floor((i / n) * aboves.length)]!);
    left.push(barriers.left[i]! + EDGE);
    right.push(barriers.right[i]! + EDGE);
  }
  // The pit lane and its garages stand on the same deck.
  if (pit)
    for (let k = 0; k < pit.count; k++) {
      const { s, lateral } = main.project(pit.xs[k]!, pit.zs[k]!);
      const i = main.indexAt(s);
      if (lateral > 0) for (const j of [i - 1, i, i + 1]) right[(j + n) % n] = Math.max(right[(j + n) % n]!, lateral + PAST_PITS);
      else for (const j of [i - 1, i, i + 1]) left[(j + n) % n] = Math.max(left[(j + n) % n]!, -lateral + PAST_PITS);
    }
  const widened = (i: number) => right[i]! > barriers.right[i]! + EDGE + 1 || left[i]! > barriers.left[i]! + EDGE + 1;
  const tunnelAt = (i: number) => inTunnel(sOf(i));

  /** The points of the lap by square, to find the nearest. */
  const CELL = 40;
  const cells = new Map<number, number[]>();
  const key = (cx: number, cz: number) => cx * 4096 + cz;
  for (let i = 0; i < n; i++) {
    const k = key(Math.floor(xs[i]! / CELL), Math.floor(zs[i]! / CELL));
    (cells.get(k) ?? cells.set(k, []).get(k)!).push(i);
  }
  /** The nearest point of the lap within about 40 m, with how far to its right (x, z) is, and how far along. Null if there is none. */
  const nearLap = (x: number, z: number): { i: number; lateral: number; dist: number } | null => {
    const [cx, cz] = [Math.floor(x / CELL), Math.floor(z / CELL)];
    let best = -1;
    let d2 = Infinity;
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (const i of cells.get(key(cx + a, cz + b)) ?? []) {
          const d = (xs[i]! - x) ** 2 + (zs[i]! - z) ** 2;
          if (d < d2) [best, d2] = [i, d];
        }
    if (best < 0) return null;
    const [tx, tz] = dir[best]!;
    const [px, pz] = [x - xs[best]!, z - zs[best]!];
    return { i: best, lateral: px * -tz + pz * tx, dist: Math.sqrt(d2) };
  };
  const onDeck = (x: number, z: number, margin = 0) => {
    const at = nearLap(x, z);
    return at !== null && at.lateral < right[at.i]! + margin && -at.lateral < left[at.i]! + margin ? at : null;
  };

  /** The street's height far from the lap: that under the nearest part of it, worked out once for each square. */
  const COARSE = 60;
  const coarse = new Map<number, number>();
  const streetCorner = (cx: number, cz: number) => {
    const k = key(cx, cz);
    let y = coarse.get(k);
    if (y === undefined) {
      const [x, z] = [cx * COARSE, cz * COARSE];
      let d2 = Infinity;
      y = 0;
      for (let i = 0; i < n; i += 3) {
        const d = (xs[i]! - x) ** 2 + (zs[i]! - z) ** 2;
        if (d < d2) [d2, y] = [d, streetY[i]!];
      }
      coarse.set(k, y);
    }
    return y;
  };
  const streetAt = (x: number, z: number) => {
    const [u, v] = [x / COARSE, z / COARSE];
    const [cx, cz] = [Math.floor(u), Math.floor(v)];
    const [fu, fv] = [u - cx, v - cz];
    const top = streetCorner(cx, cz) * (1 - fu) + streetCorner(cx + 1, cz) * fu;
    const bottom = streetCorner(cx, cz + 1) * (1 - fu) + streetCorner(cx + 1, cz + 1) * fu;
    return top * (1 - fv) + bottom * fv;
  };
  const lowest = Math.min(...streetY) - 0.5;

  const [x0, z0, x1, z1] = track.bounds();
  const shade = STREET.map((c) => new THREE.Color(c));
  const ground: GroundShape = {
    bounds: [x0 - MARGIN, z0 - MARGIN, x1 + MARGIN, z1 + MARGIN],
    // Under the deck the ground is out of the way: below the road in a cutting, the street itself under a viaduct.
    heightAt: (x, z) => {
      const street = streetAt(x, z);
      const at = onDeck(x, z, 2.5);
      return at ? Math.min(street, roadY[at.i]! - 1.2) : street;
    },
    plain: lowest,
    fineAt: () => false,
    farAt: (x, z) => nearLap(x, z) === null,
    kindAt: () => 0,
    offAt: 1.2,
    colourAt: (x, z, grain, out) => out.copy(shade[Math.floor(hash2(Math.round(x / 30), Math.round(z / 30)) * shade.length)]!).multiplyScalar(0.92 + grain * 0.16),
  };

  // The streets' level is all but flat, so the ground is big squares, and small ones only where the lap lies in it.
  const fine = new Set<number>();
  for (let i = 0; i < n; i += 4) {
    if (roadY[i]! > streetY[i]! + 1.5) continue;
    const [tx, tz] = dir[i]!;
    for (const lateral of [-left[i]! - 4, 0, right[i]! + 4]) fine.add(key(Math.floor((xs[i]! - tz * lateral) / COARSE), Math.floor((zs[i]! + tx * lateral) / COARSE)));
  }
  const floor = new FlatBuilder();
  const tint = new THREE.Color();
  for (let cx = Math.floor(ground.bounds[0] / COARSE); cx * COARSE < ground.bounds[2]; cx++)
    for (let cz = Math.floor(ground.bounds[1] / COARSE); cz * COARSE < ground.bounds[3]; cz++) {
      const split = fine.has(key(cx, cz)) ? COARSE / FINE : 1;
      const size = COARSE / split;
      for (let a = 0; a < split; a++)
        for (let b = 0; b < split; b++) {
          const [x, z] = [cx * COARSE + a * size, cz * COARSE + b * size];
          const p = (u: number, v: number): V3 => [x + u * size, ground.heightAt(x + u * size, z + v * size), z + v * size];
          // Beside the lap the squares would stand up as spikes between the two levels: the strips along it close that gap.
          if (split > 1 && [[0, 0], [0, 1], [1, 1], [1, 0], [0.5, 0.5]].some(([u, v]) => onDeck(x + u! * size, z + v! * size, 0.5))) continue;
          floor.quad(p(0, 0), p(0, 1), p(1, 1), p(1, 0), ground.colourAt(x, z, hash2(cx * 16 + a, cz * 16 + b), tint).getHex());
        }
    }
  ground.mesh = new THREE.Mesh(floor.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  ground.mesh.name = 'Ground';
  ground.mesh.receiveShadow = true;

  const structure = new FlatBuilder();
  const paint = new FlatBuilder();
  const glow = new FlatBuilder();
  const lit = new FlatBuilder();
  const lid = new FlatBuilder();
  /** A point beside point i of the lap: `lateral` metres to its right, at height y. */
  const at = (i: number, lateral: number, y: number): V3 => {
    const j = ((i % n) + n) % n;
    const [tx, tz] = dir[j]!;
    return [xs[j]! - tz * lateral, y, zs[j]! + tx * lateral];
  };
  const roofTop = (i: number) => Math.max(streetY[i]! + 0.05, roadY[i]! + CEILING + SLAB);

  // In pieces of about 6 m: the lap itself has a point every metre or so.
  const stride = Math.max(1, Math.round(PIECE / (main.length / n)));
  for (let i = 0; i < n; i += stride) {
    const j = (i + stride) % n;
    const q = i / stride;
    const colour = CONCRETE[q % 2]!;
    const [ya, yb] = [roadY[i]!, roadY[j]!];
    const [ga, gb] = [streetY[i]!, streetY[j]!];
    const over = Math.min(ya - ga, yb - gb);
    const tunnel = tunnelAt(i) && tunnelAt(j);
    if (over <= 1.5) {
      // The street runs up to the lap's edge, where the ground's own squares stop short.
      const on = (k: number, lateral: number): V3 => { const [x, , z] = at(k, lateral, 0); return [x, streetAt(x, z) + 0.04, z]; };
      structure.quad(on(i, -left[i]! - APRON), on(i, -left[i]!), on(j, -left[j]!), on(j, -left[j]! - APRON), STREET[1]!);
      structure.quad(on(i, right[i]!), on(i, right[i]! + APRON), on(j, right[j]! + APRON), on(j, right[j]!), STREET[1]!);
    }
    // What the road, the pit lane and the garages lie on.
    structure.quad(at(i, -left[i]!, ya - 0.12), at(i, right[i]!, ya - 0.12), at(j, right[j]!, yb - 0.12), at(j, -left[j]!, yb - 0.12), DECK);
    for (const side of [-1, 1]) {
      const [ea, eb] = side < 0 ? [-left[i]!, -left[j]!] : [right[i]!, right[j]!];
      /** A face along the edge, between two heights at each end. Seen from both sides. */
      const face = (b: FlatBuilder, low: [number, number], high: [number, number], c: string, inset = 0) =>
        b.quad(at(i, ea - side * inset, low[0]), at(j, eb - side * inset, low[1]), at(j, eb - side * inset, high[1]), at(i, ea - side * inset, high[0]), c);
      if (tunnel) {
        // Tiles up to head height, soot above, and a strip of sodium light.
        face(structure, [ya - 0.3, yb - 0.3], [ya + 2.6, yb + 2.6], TILE);
        face(structure, [ya + 2.6, yb + 2.6], [ya + CEILING, yb + CEILING], SOOT);
        face(glow, [ya + 4.1, yb + 4.1], [ya + 4.45, yb + 4.45], SODIUM, 0.05);
        face(lid, [ya + CEILING, yb + CEILING], [roofTop(i), roofTop(j)], colour);
      } else if (over < 0.4) {
        // A cutting: retaining walls up to a parapet on the street.
        face(structure, [ya - 0.3, yb - 0.3], [Math.max(ga, ya) + PARAPET, Math.max(gb, yb) + PARAPET], colour);
      } else if (over < ON_PIERS) {
        face(structure, [ga - 0.5, gb - 0.5], [ya - 0.1, yb - 0.1], colour);
      } else {
        face(structure, [ya - GIRDER, yb - GIRDER], [ya - 0.1, yb - 0.1], colour);
      }
    }
    if (tunnel) {
      lid.quad(at(i, -left[i]!, ya + CEILING), at(j, -left[j]!, yb + CEILING), at(j, right[j]!, yb + CEILING), at(i, right[i]!, ya + CEILING), SOOT);
      lid.quad(at(i, -left[i]!, roofTop(i)), at(i, right[i]!, roofTop(i)), at(j, right[j]!, roofTop(j)), at(j, -left[j]!, roofTop(j)), STREET[1]!);
    } else if (over >= ON_PIERS) {
      structure.quad(at(i, -left[i]!, ya - GIRDER), at(j, -left[j]!, yb - GIRDER), at(j, right[j]!, yb - GIRDER), at(i, right[i]!, ya - GIRDER), UNDERSIDE);
      if (q % PIER.every === 0) {
        const yaw = Math.atan2(dir[i]![0], dir[i]![1]);
        const middle = (right[i]! - left[i]!) / 2;
        const wide = right[i]! + left[i]!;
        structure.box(at(i, middle, ya - GIRDER - PIER.beam), yaw, [wide - 1.5, PIER.beam, PIER.wide], CONCRETE[1]!);
        for (const post of wide > 24 ? [-wide / 4, wide / 4] : [0])
          structure.box(at(i, middle + post, ga - 0.5), yaw, [PIER.wide, ya - GIRDER - PIER.beam - ga + 0.5, PIER.wide * 0.8], CONCRETE[0]!);
      }
    }
    // The mouth of a tunnel: a wall over the road, up to a parapet.
    if (tunnelAt(i) !== tunnelAt(j)) {
      const k = tunnelAt(i) ? i : j;
      const y = roadY[k]!;
      lid.quad(at(k, -left[k]!, y + CEILING), at(k, right[k]!, y + CEILING), at(k, right[k]!, roofTop(k) + PARAPET), at(k, -left[k]!, roofTop(k) + PARAPET), CONCRETE[1]!);
      glow.quad(at(k, -left[k]! + 1, y + CEILING + 0.25), at(k, right[k]! - 1, y + CEILING + 0.25), at(k, right[k]! - 1, y + CEILING + 0.6), at(k, -left[k]! + 1, y + CEILING + 0.6), SODIUM);
    }

    // White paint: a line along each edge, and dashes between three lanes.
    const half = [main.halves[i]!, main.halves[j]!] as const;
    const line = (la: number, lb: number, wide: number) =>
      paint.quad(at(i, la - wide / 2, ya + ROAD + 0.03), at(i, la + wide / 2, ya + ROAD + 0.03), at(j, lb + wide / 2, yb + ROAD + 0.03), at(j, lb - wide / 2, yb + ROAD + 0.03), LINE);
    for (const side of [-1, 1]) {
      line(side * (half[0] - 0.45), side * (half[1] - 0.45), 0.18);
      if (q % 3 === 0) line((side * half[0]) / 3, (side * half[1]) / 3, 0.15);
    }

    // Lamps over the road, on one wall and then the other.
    if (!tunnel && q % LAMP.every === 0 && over >= 0.4) {
      const side = widened(i) || (q / LAMP.every) % 2 ? -1 : 1;
      const edge = side < 0 ? -(barriers.left[i]! + 0.3) : barriers.right[i]! + 0.3;
      const foot = at(i, edge, ya + 0.9);
      structure.box(foot, 0, [0.22, LAMP.high - 0.9, 0.22], '#6d7074');
      structure.wall(at(i, edge, ya + LAMP.high), at(i, edge - side * LAMP.arm, ya + LAMP.high + 0.25), 0.14, 0.14, '#6d7074');
      glow.box(at(i, edge - side * LAMP.arm, ya + LAMP.high), Math.atan2(dir[i]![0], dir[i]![1]), [1.1, 0.22, 0.5], (q / LAMP.every) % 4 ? WHITE_LAMP : SODIUM);
    }
  }

  // The city: a box for each building, standing on the street. Its windows are drawn by the material.
  const blocks = new FlatBuilder();
  for (const [k, [x, z, w, d, turn, h]] of (buildings as [number, number, number, number, number, number][]).entries()) {
    const y = streetAt(x, z);
    const colour = FACADES[Math.floor(hash2(k, 3) * FACADES.length)]!;
    blocks.box([x, y - FOOTING, z], turn, [w, h + FOOTING, d], colour, '#15171b');
    // A red light on top of the tall ones, for aircraft.
    if (h >= 60) glow.box([x, y + h, z], turn, [1.6, 1.2, 1.6], '#ff2a1e');
  }
  // The streets below, from the map: strips of lit asphalt with a row of lamps, and the lights of a little traffic on the big ones.
  for (const [k, [mapped, ...line]] of (streets as number[][]).entries()) {
    // Narrower than the map's classes: two carriageways side by side would run into one bright field.
    const wide = mapped! * 0.55;
    let run = 0;
    for (let c = 0; c + 3 < line.length; c += 2) {
      const [ax, az, bx, bz] = [line[c]!, line[c + 1]!, line[c + 2]!, line[c + 3]!];
      const long = Math.hypot(bx - ax, bz - az);
      const pieces = Math.max(1, Math.ceil(long / STREET_PIECE));
      const [tx, tz] = [(bx - ax) / long, (bz - az) / long];
      const beside = (t: number, lateral: number, up: number): V3 => {
        const [x, z] = [ax + (bx - ax) * t - tz * lateral, az + (bz - az) * t + tx * lateral];
        return [x, streetAt(x, z) + up, z];
      };
      for (let piece = 0; piece < pieces; piece++, run++) {
        const [t0, t1] = [piece / pieces, (piece + 1) / pieces];
        const middle = beside((t0 + t1) / 2, 0, 0);
        const deck = onDeck(middle[0], middle[2], 1);
        // Not where the lap lies in a cutting, or under the roof of a tunnel's mouth.
        if (deck && roadY[deck.i]! < middle[1] + 1) continue;
        const colour = wide > 7 ? ASPHALT_LIT[0]! : wide > 5 ? ASPHALT_LIT[1]! : ASPHALT_LIT[2]!;
        lit.quad(beside(t0, -wide / 2, 0.25), beside(t0, wide / 2, 0.25), beside(t1, wide / 2, 0.25), beside(t1, -wide / 2, 0.25), colour);
        const pick = hash2(k, run);
        const side = run % 2 ? 1 : -1;
        const dot = (t: number, lateral: number, up: number, size: number, c2: string) => {
          const [x, y, z] = beside(t, lateral, up);
          glow.quad([x - size, y, z - size], [x - size, y, z + size], [x + size, y, z + size], [x + size, y, z - size], c2);
        };
        dot(t0, side * (wide / 2 + 0.5), 6.5, 0.7, pick < 0.65 ? WHITE_LAMP : SODIUM);
        if (wide > 5 && pick > 0.45) {
          dot((t0 + t1) / 2, wide / 4, 0.9, 0.55, '#fff6e0');
          dot((t0 + t1) / 2 + 0.2 / pieces, -wide / 4, 0.9, 0.5, '#ff2a1e');
        }
      }
    }
  }

  tokyoTower(glow, blocks, tower[0]!, tower[1]!, streetAt(tower[0]!, tower[1]!));

  const standard = (name: string, faces: FlatBuilder, more: THREE.MeshStandardMaterialParameters = {}) => {
    const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, ...more }));
    mesh.name = name;
    mesh.receiveShadow = true;
    return mesh;
  };
  const viaduct = standard('Viaduct', structure);
  const lines = standard('Lane lines', paint, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const roofMesh = standard('Tunnel roofs', lid);
  const town = standard('Tokyo', blocks, { side: THREE.FrontSide });
  town.material.onBeforeCompile = litWindows;
  const lights = new THREE.Mesh(glow.build(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }));
  lights.name = 'Lights';
  const roads = new THREE.Mesh(lit.build(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }));
  roads.name = 'Lit streets';

  const covers = (x: number, z: number) => {
    const here = onDeck(x, z);
    return here !== null && tunnelAt(here.i);
  };
  const solid = (mesh: THREE.Mesh): Solid => ({ positions: mesh.geometry.attributes.position!.array as Float32Array, index: null });
  return {
    meshes: [viaduct, lines, town, roads, lights],
    solids: [solid(viaduct), solid(roofMesh), solid(town)],
    ground,
    roof: {
      over: [roofMesh],
      covers,
      indoors: (x, y, z) => {
        const here = onDeck(x, z);
        return here !== null && tunnelAt(here.i) && y < roadY[here.i]! + CEILING;
      },
    },
  };
}

/** Rows of windows on every wall, some of them lit, worked out from where the wall is: no texture, and no more triangles. */
export function litWindows(shader: { vertexShader: string; fragmentShader: string }): void {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vTownAt; varying vec3 vTownOut;')
    .replace('#include <fog_vertex>', '#include <fog_vertex>\nvTownAt = ( modelMatrix * vec4( position, 1.0 ) ).xyz; vTownOut = mat3( modelMatrix ) * normal;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vTownAt; varying vec3 vTownOut;')
    .replace(
      '#include <emissivemap_fragment>',
      /* glsl */ `#include <emissivemap_fragment>
{
  vec3 out3 = normalize( vTownOut );
  if ( abs( out3.y ) < 0.5 ) {
    float along = dot( vTownAt.xz, normalize( vec2( -out3.z, out3.x ) ) );
    vec2 cell = floor( vec2( along / 2.7, vTownAt.y / 3.5 ) );
    vec2 inCell = fract( vec2( along / 2.7, vTownAt.y / 3.5 ) );
    float pick = fract( sin( dot( cell, vec2( 127.1, 311.7 ) ) ) * 43758.5453 );
    // Whole floors of an office are lit or dark together, more or less.
    float floorPick = fract( sin( cell.y * 91.7 + floor( along / 40.0 ) * 13.3 ) * 2731.3 );
    float window = step( 0.16, inCell.x ) * step( inCell.x, 0.84 ) * step( 0.3, inCell.y ) * step( inCell.y, 0.82 );
    float lit = step( 0.62, pick * 0.6 + floorPick * 0.55 );
    vec3 tone = mix( vec3( 1.0, 0.8, 0.5 ), vec3( 0.72, 0.86, 1.0 ), step( 0.7, floorPick ) );
    totalEmissiveRadiance += window * lit * tone * ( 0.4 + 0.4 * pick );
    diffuseColor.rgb *= 1.0 - 0.5 * window * ( 1.0 - lit );
  }
}`,
    );
}

/**
 * The tower as a lattice of lit steel: four legs that curve in, rings and crosses between them, two decks and the mast.
 * @param lit takes the steel, which glows orange as the real one does at night
 * @param solid takes the decks
 */
function tokyoTower(lit: FlatBuilder, solid: FlatBuilder, x: number, z: number, ground: number): void {
  const { high, half, orange, white, deck, top } = TOWER;
  /** Half the width of the tower at this height. */
  const halfAt = (y: number) => (y > 250 ? 1.6 : 2.4 + (half - 2.4) * (1 - y / 250) ** 2.3);
  const corner = (k: number, y: number): V3 => {
    const w = halfAt(y);
    return [x + (k === 0 || k === 3 ? -w : w), ground + y, z + (k < 2 ? -w : w)];
  };
  const beam = (a: V3, b: V3, thick: number, colour: string) => {
    // FlatBuilder.wall stands upright, so a steep member is made of its own four sides.
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const side = new THREE.Vector3(0, 1, 0).cross(d);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize().multiplyScalar(thick / 2);
    const other = d.clone().cross(side).normalize().multiplyScalar(thick / 2);
    const p = (base: V3, u: number, v: number): V3 => [base[0] + side.x * u + other.x * v, base[1] + side.y * u + other.y * v, base[2] + side.z * u + other.z * v];
    for (const [u0, v0, u1, v1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]] as const) lit.quad(p(a, u0, v0), p(a, u1, v1), p(b, u1, v1), p(b, u0, v0), colour);
  };
  const levels: number[] = [];
  for (let y = 0; y < 250; y += y < 120 ? 20 : 12.5) levels.push(y);
  levels.push(250);
  for (let l = 0; l + 1 < levels.length; l++) {
    const [ya, yb] = [levels[l]!, levels[l + 1]!];
    // Orange and white in bands, as it is painted.
    const colour = l % 2 ? white : orange;
    const thick = ya < 120 ? 2.2 : 1.2;
    for (let k = 0; k < 4; k++) {
      beam(corner(k, ya), corner(k, yb), thick, colour);
      beam(corner(k, yb), corner((k + 1) % 4, yb), thick * 0.6, colour);
      beam(corner(k, ya), corner((k + 1) % 4, yb), thick * 0.45, colour);
      beam(corner((k + 1) % 4, ya), corner(k, yb), thick * 0.45, colour);
    }
  }
  for (let y = 250; y < high; y += 14) for (let k = 0; k < 4; k++) beam(corner(k, y), corner(k, Math.min(high, y + 14)), 1, (y / 14) % 2 < 1 ? orange : white);
  for (const [from, to] of [deck, top]) {
    const w = halfAt(from) + 3;
    solid.box([x, ground + from, z], 0, [w * 2, to - from, w * 2], '#3b3d44', '#2a2c31');
    for (const y of [from + 2, to - 2]) lit.box([x, ground + y, z], 0, [w * 2 + 0.3, 1.2, w * 2 + 0.3], white);
  }
}

/**
 * A circuit in a forest, from tracks/country/ (made from a laser survey and the map by tracks/source/woods.py): the
 * roof of the closed woods as one surface, the trees along its edge one by one, and the fields, roads and car parks.
 */
import type { Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import dijon from '../../../../tracks/country/dijon.json';
import { grassAt, plainGrass, type GroundShape } from '../ground';
import { FlatBuilder, hash2, type V3 } from './build';
import type { Palette } from './looks';
import { buildPylons, takePylons, type PowerLine } from './pylons';
import type { Room } from './room';
import type { Tree } from './trees';
import { underpassOf } from './underpass';

type HeightAt = (x: number, z: number) => number;
type Point = [x: number, z: number];

interface WoodlandMap {
  /** The north-west point of the grid, and the metres between its points. */
  start: number[];
  step: number;
  /** A letter for each point of the grid, row by row: how high the woods are there (a is 1 m), or a dot. */
  roof: string[];
  /** Metres above the start line, for the first of every few points each way. */
  land: number[][];
  /** A number for each point that is a field, which says what grows there. */
  fields: string[];
  /** Rings around bare gravel. */
  gravel: number[][][];
  roads: { kind: string; width: number; line: number[][] }[];
  /** x, z and height of each. */
  trees: number[];
  /** The same of the pylons, line by line. */
  power: PowerLine[];
}

const MAPS: Record<string, WoodlandMap> = { dijon };

/** Up to the first distance from the lap the ground is the track's own, from the second on it is the map's (m). */
const OWN = [90, 190] as const;
/** The valleys around the circuit are no deeper than this under its lowest point: the plain beyond is as low (m). */
const DROP = 14;
/** Trees that a survey measured may stand this near a road (m). */
const CLEARING = 7;
/** What drawTrees() makes of a tree of size 1 (m). */
const TREE = 9.6;
const FIELDS = ['#a5946a', '#7f8f52', '#b8a878', '#93805f', '#74884f'];
const FLOOR = '#4c5c3c';
const GRAVEL = '#c3b89d';
const ROADS: Record<string, string> = { tarmac: '#77797a', gravel: '#b3a88e' };
/** Roads are drawn in pieces this long, this far above the ground around them (m). */
const PIECE = 7;
const LIFT = 0.22;
const GRAVEL_LIFT = 0.16;
/** This near the lap the woods show their crowns (m). */
const CROWNS = 150;
/** Bits of road shorter than this many pieces, left over between barriers, aren't drawn. */
const SHORTEST = 5;
/** The shades run into the plain one this near the edge of the ground (m). */
const EDGE = 200;

/** The ground under it all: grass, fields, gravel, and leaves where the woods are. */
export function woodlandGround(track: Track, { grass }: Palette): GroundShape | null {
  const map = MAPS[track.def.id];
  if (!map) return null;
  const { start, step, roof, fields } = map as WoodlandMap & { start: Point };
  const bounds: GroundShape['bounds'] = [start[0], start[1], start[0] + (roof[0]!.length - 1) * step, start[1] + (roof.length - 1) * step];
  const { main } = track.paths;
  const under = underpassOf(track);
  const away = distances(track, bounds);
  const every = Math.round((bounds[2] - bounds[0]) / step / (map.land[0]!.length - 1)) * step;
  let lowest = Infinity;
  for (let at = 0; at < main.length; at += 10) lowest = Math.min(lowest, track.heightAt(...main.pointAt(at)));
  lowest -= DROP;
  const land = (x: number, z: number) => {
    const at = (v: number, most: number) => Math.min(Math.max(v / every, 0), most - 1.001);
    const [u, v] = [at(x - start[0], map.land[0]!.length), at(z - start[1], map.land.length)];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [a, b] = [map.land[j]!, map.land[j + 1]!];
    const mix = (p: number, q: number, t: number) => p + (q - p) * t;
    return mix(mix(a[i]!, a[i + 1]!, u - i), mix(b[i]!, b[i + 1]!, u - i), v - j);
  };
  const shades = grass.map((c) => new THREE.Color(c));
  const plain = plainGrass(grass);
  const [floor, crops] = [new THREE.Color(FLOOR), FIELDS.map((c) => new THREE.Color(c))];
  return {
    bounds,
    plain: lowest - 1,
    heightAt: (x, z) => {
      const share = Math.min(1, Math.max(0, (away(x, z) - OWN[0]) / (OWN[1] - OWN[0])));
      const ground = Math.max(lowest, (share < 1 ? track.heightAt(x, z) * (1 - share) : 0) + (share > 0 ? land(x, z) * share : 0));
      return under ? under.cut(x, z, ground) : ground;
    },
    fineAt: (x, z) => under?.near(x, z) ?? false,
    gapAt: under?.gapAt,
    colourAt: (x, z, grain, out) => {
      const [column, row] = [Math.round((x - start[0]) / step), Math.round((z - start[1]) / step)];
      const crop = Number(fields[row]?.[column]);
      if (crop) out.copy(crops[crop - 1]!).multiplyScalar(0.97 + grain * 0.06);
      else if ((roof[row]?.[column] ?? '.') !== '.') out.copy(floor);
      else grassAt(x, z, grain, shades, out);
      const edge = Math.min(x - bounds[0], bounds[2] - x, z - bounds[1], bounds[3] - z);
      return out.lerp(plain, 1 - Math.min(1, edge / EDGE));
    },
  };
}

/** Metres from a place to the middle of the lap, to within a few. Asking the track itself is slow for so many places. */
function distances(track: Track, [x0, z0, x1, z1]: GroundShape['bounds']): (x: number, z: number) => number {
  const { main } = track.paths;
  const CELL = 10;
  const [columns, rows, reach] = [Math.ceil((x1 - x0) / CELL) + 2, Math.ceil((z1 - z0) / CELL) + 2, Math.ceil(OWN[1] / CELL) + 1];
  const grid = new Float32Array(columns * rows).fill(OWN[1] + CELL);
  for (let s = 0; s < main.length; s += 5) {
    const [x, z] = main.pointAt(s);
    const [column, row] = [Math.round((x - x0) / CELL), Math.round((z - z0) / CELL)];
    for (let j = Math.max(0, row - reach); j <= Math.min(rows - 1, row + reach); j++)
      for (let i = Math.max(0, column - reach); i <= Math.min(columns - 1, column + reach); i++) {
        const far = Math.hypot(x0 + i * CELL - x, z0 + j * CELL - z);
        if (far < grid[j * columns + i]!) grid[j * columns + i] = far;
      }
  }
  return (x, z) => {
    const [u, v] = [Math.min(Math.max((x - x0) / CELL, 0), columns - 1.001), Math.min(Math.max((z - z0) / CELL, 0), rows - 1.001)];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const at = (a: number, b: number) => grid[(j + b) * columns + i + a]!;
    return (at(0, 0) * (i + 1 - u) + at(1, 0) * (u - i)) * (j + 1 - v) + (at(0, 1) * (i + 1 - u) + at(1, 1) * (u - i)) * (v - j);
  };
}

/** The woods from above: a surface over the crowns, which comes down to the ground at its edges. */
export function buildRoof(track: Track, room: Room, heightAt: HeightAt, { trees }: Palette): THREE.Mesh[] {
  const map = MAPS[track.def.id];
  if (!map) return [];
  const { step, roof } = map;
  const [x0, z0] = map.start as Point;
  const [columns, rows] = [roof[0]!.length, roof.length];
  const away = distances(track, [x0, z0, x0 + columns * step, z0 + rows * step]);
  /** A point of the surface, a little off the grid so that no lines show. */
  const points = roof.map((line, row) =>
    [...line].map((letter, column): { top: V3; foot: number } | null => {
      if (letter === '.') return null;
      const [x, z] = [x0 + (column + (hash2(column, row) - 0.5) * 0.7) * step, z0 + (row + (hash2(row, column + 7) - 0.5) * 0.7) * step];
      const foot = heightAt(x, z);
      const high = letter.charCodeAt(0) - 96;
      return { top: [x, foot + high * (0.68 + hash2(column + 3, row) * 0.5), z], foot: foot - 0.5 };
    }),
  );
  const closed = (row: number, column: number) => {
    const corners = [points[row]?.[column], points[row]?.[column + 1], points[row + 1]?.[column + 1], points[row + 1]?.[column]];
    return corners.every((p) => p && room.free(p.top[0], p.top[2], 2)) ? (corners as { top: V3; foot: number }[]) : null;
  };
  // In squares of the map, so that those out of the picture aren't drawn.
  const BLOCK = 40;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  const greens = trees.map((c) => new THREE.Color(c));
  const shade = new THREE.Color();
  const cells = Array.from({ length: rows - 1 }, (_, row) => Array.from({ length: columns - 1 }, (_, column) => closed(row, column)));
  const meshes: THREE.Mesh[] = [];
  for (let top = 0; top < rows - 1; top += BLOCK)
    for (let left = 0; left < columns - 1; left += BLOCK) {
      const faces = new FlatBuilder();
      for (let row = top; row < Math.min(rows - 1, top + BLOCK); row++)
        for (let column = left; column < Math.min(columns - 1, left + BLOCK); column++) {
          const cell = cells[row]![column];
          if (!cell) continue;
          const [a, b, c, d] = cell as [typeof cell[0], typeof cell[0], typeof cell[0], typeof cell[0]];
          const paint = (k: number) => {
            const luck = hash2(column * 2 + k, row);
            return shade.copy(greens[Math.floor(luck * greens.length)]!).multiplyScalar(0.92 + hash2(row, column * 2 + k) * 0.2).getHex();
          };
          const [mx, mz] = [(a.top[0] + c.top[0]) / 2, (a.top[2] + c.top[2]) / 2];
          if (away(mx, mz) < CROWNS) {
            // A crown in the middle of each square, with dips between them.
            const dip = (p: V3, q: V3): V3 => {
              const [x, z] = [(p[0] + q[0]) / 2, (p[2] + q[2]) / 2];
              return [x, (p[1] + q[1]) / 2 - hash2(Math.round(x), Math.round(z)) * 2.4, z];
            };
            const middle: V3 = [mx, (a.top[1] + b.top[1] + c.top[1] + d.top[1]) / 4 + 0.6 + hash2(row + 5, column) * 2.2, mz];
            const ring = [a.top, dip(a.top, d.top), d.top, dip(d.top, c.top), c.top, dip(c.top, b.top), b.top, dip(b.top, a.top)];
            ring.forEach((p, k) => faces.tri(p, ring[(k + 1) % 8]!, middle, paint(k >> 1)));
          } else if (hash2(row, column) < 0.5) {
            faces.tri(a.top, d.top, c.top, paint(0));
            faces.tri(a.top, c.top, b.top, paint(1));
          } else {
            faces.tri(a.top, d.top, b.top, paint(0));
            faces.tri(b.top, d.top, c.top, paint(1));
          }
          const wall = (p: typeof a, q: typeof a) =>
            faces.quad([p.top[0], p.foot, p.top[2]], [q.top[0], q.foot, q.top[2]], q.top, p.top, shade.copy(greens[Math.floor(hash2(column, row * 3) * greens.length)]!).multiplyScalar(1.2).getHex());
          if (!cells[row - 1]?.[column]) wall(b, a);
          if (!cells[row + 1]?.[column]) wall(d, c);
          if (!cells[row]![column - 1]) wall(a, d);
          if (!cells[row]![column + 1]) wall(c, b);
        }
      if (faces.positions.length === 0) continue;
      const mesh = new THREE.Mesh(faces.build(), material);
      mesh.name = 'Trees';
      mesh.receiveShadow = true;
      meshes.push(mesh);
    }
  return meshes;
}

export function woodlandTrees(id: string, room: Room, { round, tall }: Palette): Tree[] {
  const { trees = [] } = MAPS[id] ?? {};
  const out: Tree[] = [];
  for (let i = 0; i < trees.length; i += 3) {
    const [x, z, high] = [trees[i]!, trees[i + 1]!, trees[i + 2]!];
    const size = high / TREE / tall;
    if (room.fromRoad(x, z, CLEARING) < CLEARING || !room.free(x, z, Math.min(4, 2.6 * size))) continue;
    out.push({ x, z, size, round: hash2(i, 4) < round });
  }
  return out;
}

/** The road under the lap, and the power lines. What stands on the ground afterwards keeps clear of both. */
export function buildWorks(track: Track, room: Room, ground: GroundShape): THREE.Object3D[] {
  const under = underpassOf(track);
  const { power = [] } = MAPS[track.def.id] ?? {};
  under?.take(room);
  takePylons(power, room);
  const banks = under?.build(ground.heightAt, (x, z, out) => ground.colourAt(x, z, hash2(Math.round(x * 4), Math.round(z * 4)), out));
  return [...(banks ? [banks] : []), ...buildPylons(power, ground.heightAt)];
}

/** The other roads: to the circuit, around it, through the woods, and a kart track. */
export function buildRoads(id: string, room: Room, heightAt: HeightAt): THREE.Mesh[] {
  const map = MAPS[id];
  if (!map) return [];
  const faces = new FlatBuilder();
  for (const { kind, width, line } of map.roads) {
    const colour = ROADS[kind]!;
    let last: [V3, V3] | null = null;
    let run: [V3, V3, V3, V3][] = [];
    let whole = true;
    const lay = () => {
      if (whole || run.length >= SHORTEST) for (const piece of run) faces.quad(...piece, colour);
      run = [];
    };
    const points = line as Point[];
    const lengths = points.slice(1).map(([x, z], i) => Math.hypot(x - points[i]![0], z - points[i]![1]));
    points.forEach(([x, z], i) => {
      const [bx, bz] = points[i - 1] ?? points[i]!;
      const steps = i === 0 ? 1 : Math.max(1, Math.ceil(lengths[i - 1]! / PIECE));
      for (let k = i === 0 ? steps : 1; k <= steps; k++) {
        const [px, pz] = [bx + ((x - bx) * k) / steps, bz + ((z - bz) * k) / steps];
        // At a bend its edge points halfway between both directions.
        const [cx, cz] = k === steps && points[i + 1] ? points[i + 1]! : [x, z];
        const [ax, az] = i === 0 ? points[0]! : [bx, bz];
        const [dx, dz] = [cx - ax, cz - az];
        const l = Math.hypot(dx, dz) || 1;
        const edge = (side: number): V3 => {
          const [ex, ez] = [px - (dz / l) * side * (width / 2), pz + (dx / l) * side * (width / 2)];
          return [ex, LIFT + Math.max(...[[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].map(([a, b]) => heightAt(ex + a!, ez + b!))), ez];
        };
        const next: [V3, V3] = [edge(-1), edge(1)];
        if (last && [...last, ...next].every(([ex, , ez]) => room.free(ex, ez, 0.2))) run.push([last[1], next[1], next[0], last[0]]);
        else if (last) {
          whole = false;
          lay();
        }
        last = next;
      }
    });
    lay();
  }
  const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
  mesh.name = 'Roads';
  mesh.receiveShadow = true;
  return [mesh];
}

/** Car parks and the like: their outlines, cut into squares that follow the ground. */
export function buildGravel(id: string, room: Room, heightAt: HeightAt): THREE.Mesh[] {
  const map = MAPS[id];
  if (!map) return [];
  const faces = new FlatBuilder();
  const shade = new THREE.Color();
  for (const ring of map.gravel as Point[][]) {
    const [xs, zs] = [ring.map(([x]) => x), ring.map(([, z]) => z)];
    for (let x = Math.min(...xs); x < Math.max(...xs); x += PIECE)
      for (let z = Math.min(...zs); z < Math.max(...zs); z += PIECE) {
        const piece = [[0, x, 1], [0, x + PIECE, -1], [1, z, 1], [1, z + PIECE, -1]].reduce((left, [axis, at, way]) => cut(left, axis as 0 | 1, at!, way!), ring);
        if (piece.length < 3 || !piece.every(([px, pz]) => room.free(px, pz, 0.2))) continue;
        const colour = shade.set(GRAVEL).multiplyScalar(0.97 + hash2(Math.round(x), Math.round(z)) * 0.05).getHex();
        const corners = piece.map(([px, pz]): V3 => [px, GRAVEL_LIFT + Math.max(heightAt(px, pz), heightAt(px + 3, pz), heightAt(px - 3, pz), heightAt(px, pz + 3), heightAt(px, pz - 3)), pz]);
        for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(piece.map(([px, pz]) => new THREE.Vector2(px, -pz)), []) as [number, number, number][])
          faces.tri(corners[a]!, corners[b]!, corners[c]!, colour);
      }
  }
  const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
  mesh.name = 'Gravel';
  mesh.receiveShadow = true;
  return [mesh];
}

/** What is left of a shape on one side of a line along an axis. */
function cut(shape: Point[], axis: 0 | 1, at: number, way: number): Point[] {
  return shape.flatMap((b, i) => {
    const a = shape[(i + shape.length - 1) % shape.length]!;
    const [p, q] = [(a[axis] - at) * way, (b[axis] - at) * way];
    const t = p / (p - q);
    const crossing: Point[] = p >= 0 !== q >= 0 ? [[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]] : [];
    return q >= 0 ? [...crossing, b] : crossing;
  });
}

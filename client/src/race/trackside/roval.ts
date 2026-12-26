/**
 * The Charlotte Roval: the speedway of speedways.ts and charlotte.ts, with a lap that leaves its oval. Here is what the oval's own
 * scenery needs to stand along it all the same, and what only the Roval has: the coloured run-off, the older roads of the
 * infield and the tower inside turn 1. tracks/source/roval.py read the paint off the aerial photo of 2025.
 */
import { barriersOf, roadLift, type Barriers, type Track, type TrackPath } from 'race-manager-3d-engine';
import * as THREE from 'three';
import roval from '../../../../tracks/grounds/charlotte-roval.json';
import { runoff } from '../../../../rules/openwheel/runoff';
import { layer } from './airfield';
import { FlatBuilder, type V3 } from './build';
import { strokes } from './burke';
import type { Room } from './room';

type HeightAt = (x: number, z: number) => number;
type Point = readonly [x: number, z: number];

/** From an oval's road to its outside wall (m): OVAL_WALL in rules/openwheel/runoff.ts. */
const WALL = 1;
const PAINT: Record<string, string> = { red: '#c4383f', white: '#eceae4', blue: '#2f69b3', asphalt: '#54575c' };
const OLD_ROAD = '#64676c';
/** Paint and old roads follow the ground in pieces no longer than this (m). */
const PIECE = 3;

/**
 * The speedway around a road course that uses part of its oval: the same track, but with the oval as its lap and the real lap as
 * another road. Metres along it are then those of the oval on its own. Null for a lap that has no oval beside it.
 */
export function ovalAround(track: Track): { track: Track; barriers: Barriers } | null {
  const ring = track.otherRoads.oval;
  if (!ring) return null;
  const { main, ...paths } = track.paths;
  const around = Object.create(track, {
    paths: { value: { ...paths, main: ring } },
    otherRoads: { value: { lap: main } },
  }) as Track;
  // Where the lap runs on the oval or close by it, no nearer than the lap's own barrier, which may start to turn away there.
  const { left, right } = barriersOf(track, runoff.width);
  const walls = Float64Array.from(ring.halves, (half, i) => {
    const s = (i * ring.length) / ring.count;
    const here = main.project(...ring.pointAt(s, half + WALL));
    const short = (here.lateral > 0 ? right : left)[main.indexAt(here.s)]! - Math.abs(here.lateral);
    return half + WALL + (short > -0.3 && short < 1 ? short + 0.3 : 0);
  }) as unknown as Barriers['right'];
  return { track: around, barriers: { left: walls, right: walls } };
}

const pairs = (flat: readonly number[]): Point[] => Array.from({ length: flat.length / 2 }, (_, i) => [flat[2 * i]!, flat[2 * i + 1]!]);

/** Points along a line, evenly spread. */
function spread(line: readonly Point[], count: number): Point[] {
  const along = [0];
  line.slice(1).forEach(([x, z], i) => along.push(along[i]! + Math.hypot(x - line[i]![0], z - line[i]![1])));
  let k = 0;
  return Array.from({ length: count + 1 }, (_, i) => {
    const at = (along.at(-1)! * i) / count;
    while (k < line.length - 2 && along[k + 1]! < at) k++;
    const t = Math.min(1, (at - along[k]!) / (along[k + 1]! - along[k]! || 1));
    return [line[k]![0] + (line[k + 1]![0] - line[k]![0]) * t, line[k]![1] + (line[k + 1]![1] - line[k]![1]) * t];
  });
}

const longOf = (line: readonly Point[]) => line.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - line[i]![0], z - line[i]![1]), 0);

/** Everything flat that only the Roval has. */
export function paintRoval(around: Track, track: Track): THREE.Mesh[] {
  const { main } = track.paths;
  const [old, paint, words] = [new FlatBuilder(), new FlatBuilder(), new FlatBuilder()];
  const at = ([x, z]: Point, up: number): V3 => [x, track.heightAt(x, z) + up, z];
  const lift = roadLift('main') + 0.04;
  const barriers = barriersOf(track, runoff.width);

  for (const [width, ...flat] of roval.loops as number[][]) {
    const line = pairs(flat);
    const sides = [-1, 1].map((side) =>
      line.map(([x, z], i): Point => {
        const [[ax, az], [bx, bz]] = [line[Math.max(0, i - 1)]!, line[Math.min(line.length - 1, i + 1)]!];
        const l = Math.hypot(bx - ax, bz - az) || 1;
        return [x - ((bz - az) / l) * side * (width! / 2), z + ((bx - ax) / l) * side * (width! / 2)];
      }),
    ) as [Point[], Point[]];
    for (let i = 0; i + 1 < line.length; i++) old.quad(at(sides[0][i]!, 0.12), at(sides[0][i + 1]!, 0.12), at(sides[1][i + 1]!, 0.12), at(sides[1][i]!, 0.12), OLD_ROAD);
  }

  for (const { colours, waves, edges, between } of roval.paint) {
    const [a, b] = edges.map(pairs) as [Point[], Point[]];
    const count = Math.ceil(Math.max(longOf(a), longOf(b)) / PIECE);
    const near = spread(a, count);
    // The run-off is painted up to the barrier, but between turn 1 and the hairpin from one part of the lap to the other.
    const far = spread(b, count).map(([x, z], i): Point => {
      const [nx, nz] = near[i]!;
      const { s, lateral } = main.project(nx, nz);
      if (between || colours[0] === 'asphalt') return [x, z];
      const limits = lateral > 0 ? barriers.right : barriers.left;
      const to = (t: number): Point => [nx + (x - nx) * t, nz + (z - nz) * t];
      for (let t = 0.04; t <= 1; t += 0.04) {
        const here = main.project(...to(t));
        const along = Math.abs(((here.s - s + main.length * 1.5) % main.length) - main.length / 2);
        if (along < 40 && here.lateral * lateral > 0 && Math.abs(here.lateral) > limits[main.indexAt(here.s)]!) return to(t);
      }
      return [x, z];
    });
    const wide = Math.max(...near.map(([x, z], i) => Math.hypot(far[i]![0] - x, far[i]![1] - z)));
    const steps = Math.ceil(wide / colours.length / PIECE);
    const total = colours.length * steps;
    /** `k` steps from the near edge at piece `i`; the lines between the colours wave, the edges don't. */
    const point = (i: number, k: number): Point => {
      const [[ax, az], [bx, bz]] = [near[i]!, far[i]!];
      const across = Math.hypot(bx - ax, bz - az) || 1;
      const bow = Math.sin((k / total) * Math.PI) * waves * Math.sin(i * 0.42 + k * 0.5);
      const t = Math.min(1, Math.max(0, k / total + (Math.abs(bow) < across / total ? bow : 0) / across));
      return [ax + (bx - ax) * t, az + (bz - az) * t];
    };
    for (let i = 0; i < count; i++)
      for (let k = 0; k < total; k++) {
        const up = colours[0] === 'asphalt' ? lift - 0.02 : lift;
        paint.quad(at(point(i, k), up), at(point(i + 1, k), up), at(point(i + 1, k + 1), up), at(point(i, k + 1), up), PAINT[colours[Math.floor(k / steps)]!]!);
      }
  }

  // Its name on the blue before turn 1, in the white oval, to be read from the main stands.
  const [s0, d0] = [194, -13.5];
  const place = (u: number, v: number): V3 => at(around.paths.main.pointAt(s0 + u, d0 - v), lift);
  const N = 28;
  for (let i = 0; i < N; i++) {
    const p = (j: number): V3 => place(Math.cos((j / N) * 2 * Math.PI) * 9.5, Math.sin((j / N) * 2 * Math.PI) * 4);
    words.tri(p(0.5 * N), p(i), p(i + 1), PAINT.white!);
  }
  const name = new FlatBuilder();
  strokes('ROVAL', 2.9, ([u0, v0], [u1, v1]) => {
    const l = Math.hypot(u1 - u0, v1 - v0) || 1;
    const [du, dv] = [((u1 - u0) / l) * 0.32, ((v1 - v0) / l) * 0.32];
    const p = (u: number, v: number): V3 => place(u, v - 1.45);
    name.quad(p(u0 - du + dv, v0 - dv - du), p(u1 + du + dv, v1 + dv - du), p(u1 + du - dv, v1 + dv + du), p(u0 - du - dv, v0 - dv + du), PAINT.blue!);
  });

  return [old, paint, words, name].map((faces, i) => {
    const mesh = layer(faces, 'Paint', 2 + i);
    (mesh.material as THREE.Material).depthWrite = false;
    mesh.renderOrder = 1 + i;
    return mesh;
  });
}

/** What stands up: the oval's outside wall where the lap has left it, and the tower with the order of the race inside turn 1. */
export function buildRoval(around: Track, walls: Barriers['right'], faces: FlatBuilder, room: Room, heightAt: HeightAt): void {
  const ring = around.paths.main;
  const lap = around.otherRoads.lap as TrackPath;
  const { runs } = around.def.data!.oval as { runs: [number, number][] };
  const walled = (s: number): boolean => {
    const near = lap.project(...ring.pointAt(ring.wrap(s), 0));
    return near.dist < 2 && runs.some(([from, to]) => (from < to ? near.s >= from && near.s <= to : near.s >= from || near.s <= to));
  };
  const foot = (s: number): V3 => {
    const at = ring.wrap(s);
    const [x, z] = ring.pointAt(at, walls[ring.indexAt(at)]! + 0.25);
    return [x, around.heightAt(x, z) - 0.4, z];
  };
  const LONG = 6;
  for (let s = 0; s < ring.length; s += LONG) if (!walled(s) || !walled(s + LONG)) faces.wall(foot(s), foot(Math.min(ring.length, s + LONG)), 1.35, 0.4, '#b9bdc0');

  // The older roads stay clear of campers and trees.
  for (const [width, ...flat] of roval.loops as number[][]) for (const [x, z] of pairs(flat)) room.take(x, z, width! / 2 + 1.5);
  for (const { edges } of roval.paint) {
    const [a, b] = edges.map(pairs) as [Point[], Point[]];
    const count = Math.ceil(longOf(a) / 8);
    const far = spread(b, count);
    spread(a, count).forEach(([x, z], i) => {
      const [fx, fz] = far[i]!;
      for (let t = 0; t <= 1; t += 0.125) room.take(x + (fx - x) * t, z + (fz - z) * t, 4);
    });
  }

  // Black, with a yellow number on each of its rows.
  const [x, z] = TOWER;
  const y = heightAt(x, z);
  room.take(x, z, 6);
  faces.box([x, y - 0.5, z], 0.1, [5.2, 4, 5.2], '#c9cbc9');
  faces.box([x, y + 3, z], 0.1, [3.6, 41, 3.6], '#1f2124');
  for (let k = 0; k < 14; k++) faces.box([x, y + 6 + k * 2.1, z], 0.1, [3.7, 1.1, 3.7], '#f3cf55');
  faces.box([x, y + 37, z], 0.1, [6.4, 7, 4.4], '#f1f1ec');
  faces.box([x, y + 38.2, z], 0.1, [6.5, 2, 4.5], PAINT.blue!);
}

/** On the grass between the lap and the way out of the pits. */
const TOWER: Point = [43.0, 215.5];

/**
 * What stands around an American speedway: stands that follow the wall for hundreds of metres, a tower of
 * suites, an infield full of campers, and the real roads and buildings outside. speedways.ts says what goes where.
 * Tens of thousands of people are one picture on each stand's slope, and vehicles are drawn as copies, to keep it light.
 */
import type { Barriers, Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import { apronBeside } from '../../../../rules/openwheel/runoff';
import { createRng } from '../../../../shared/rng';
import { NAMES } from './boardNames';
import { FlatBuilder, hash2, Site, type V3 } from './build';
import { strokes } from './burke';
import { Room } from './room';
import type { Along, Lawn, Lot, Speedway, Stand, Tower } from './speedways';
import { GLASS } from './stands';
import { signs } from './street';
import type { Tree } from './trees';

type HeightAt = (x: number, z: number) => number;
type Place = readonly [x: number, z: number];

/** Things that stand this near each other share a mesh (m). */
const BLOCK = 400;
/** Stands bend with the wall in pieces about this long (m). */
const PIECE = 9;
/** From the front of the wall to the stand, with the debris fence between them (m). */
const BEHIND_WALL = 1.6;
/** The front row is this far above the foot of the wall (m). */
const FRONT = 1.3;
const STEEL = '#7d8287';
const CONCRETE = '#c3c6c8';

/** The picture of a crowd: metres and rows that it covers, and its pixels per person and per row. */
const CROWD = { length: 64, rows: 32, wide: 256, perRow: 4 };
const ROW = 0.95;
const SHIRTS = ['#c8362f', '#2e5aa8', '#f0c02e', '#f2f1ec', '#f2f1ec', '#dcdcd8', '#2d2f33', '#3c8d4a', '#e2772b', '#8fa6bd', '#7a2f3a'];
const SKIN = ['#d9a883', '#c98f6b', '#8a5a3e', '#e6bd9c'];
const HATS = ['#f2f1ec', '#2d2f33', '#c8362f', '#2e5aa8', '#6b4a33', '#a47c50'];

const HOUSES = ['#e9e4d8', '#d8dde0', '#e6d9c3', '#cfd6cc', '#b5806a'];
const TILES = ['#6f6a66', '#83766b', '#5d6368', '#7b5b4d'];
const HALLS = ['#dcd8cd', '#cfd4d6', '#e4dfd2', '#c9b49b'];
const FLAT_ROOFS = ['#d9dad8', '#c4c5c2', '#b3b5b4'];
const MAIN_ROAD = '#7b7e82';
const POND = '#4a86a0';

/** Side by side, metres from the middle of one to the next, and from row to row. */
const PITCH = {
  campers: { along: 7.5, row: 15 },
  cars: { along: 2.9, row: 10.5 },
  trucks: { along: 5, row: 24 },
  trees: { along: 13, row: 12 },
};
const PAINTS = {
  campers: ['#f3f2ec', '#f3f2ec', '#e6e2d6', '#d9dcdc', '#e9d9bd', '#c9ced2'],
  cars: ['#f1f1ee', '#c9ccd0', '#8d9298', '#2d2f33', '#a32f2c', '#2c4f86', '#4d5a4c', '#e6e3da', '#5f6469'],
  trucks: ['#f1f1ee', '#e3e5e7', '#c8262c', '#1f5fae', '#2d2f33', '#f2c230', '#f1f1ee'],
};
type Vehicle = keyof typeof PAINTS;
/** From here on what is parked is drawn with fewer faces, where the plan is `light` (m from the road). */
const FAR_PARKED = 80;

export interface SpeedwayScenery {
  meshes: THREE.Mesh[];
  solids: Solid[];
  trees: Tree[];
}

/** @param room takes all of it from the room there is for what comes later */
export function buildSpeedway(track: Track, plan: Speedway, room: Room, barriers: Barriers, heightAt: HeightAt): SpeedwayScenery {
  const { main } = track.paths;
  const rng = createRng(77);
  const wall = (s: number) => barriers.right[main.indexAt(main.wrap(s))]!;
  /** The lap and the pits alone, without anything that stands beside them. */
  const lap = new Room(track, barriers);

  /** The seats, by their colour, or the two of a chequered pattern. */
  const seats = new Map<string, Seats>();
  const steel = new FlatBuilder();
  /** The undersides of the stands. Only seen from below: from far above they would show through the seats. */
  const below = new FlatBuilder();
  for (const stand of plan.stands) for (const [from, to] of blocksOf(stand)) build(stand, from, to);
  for (const each of plan.towers) tower(each);
  const plain = new Map<string, FlatBuilder>();
  const near = (x: number, z: number) => {
    const key = `${Math.floor(x / BLOCK)},${Math.floor(z / BLOCK)}`;
    let faces = plain.get(key);
    if (!faces) plain.set(key, (faces = new FlatBuilder()));
    return faces;
  };
  // All at once: next door is nearer than anything else may stand.
  const taken: [x: number, z: number, r: number][] = [];
  for (const [height, house, ...ring] of plan.grounds.buildings) building(height!, house === 1, ring);
  for (const circle of taken) room.take(...circle);

  const ground = new FlatBuilder();
  const boards = new Boards();
  plan.landmarks?.({ track, steel, ground, lap, barriers, room, heightAt, sign: boards.add });
  const grass = new FlatBuilder();
  const parked = new Map<string, { what: Vehicle; far: boolean; at: THREE.Matrix4[]; colours: THREE.Color[] }>();
  const trees: Tree[] = [];
  // The tarmac under the lots first: the roads lie on top of it.
  for (const lot of plan.lots) if (lot.ground) pave(lot, lot.ground);
  if (plan.lawn) lawn(plan.lawn);
  const lanes = roads();
  for (const lot of plan.lots) fill(lot);
  if (plan.along > 0) camp();
  for (let i = 0; i < plan.grounds.trees.length; i += 2) {
    const [x, z] = [plan.grounds.trees[i]!, plan.grounds.trees[i + 1]!];
    if (room.free(x, z, 2)) trees.push({ x, z, size: 0.9 + hash2(i, 3) * 0.6, round: hash2(i, 4) < 0.8 });
  }

  // No other trees on all of that.
  for (const { from, to, side, near: inner, far, ground: paved } of plan.lots)
    if (paved)
      for (let d = inner + 8; d < far; d += 16)
        for (let s = from; s < to; s += 16) room.take(...main.pointAt(main.wrap(s), side * d), 10);

  /** A stand between two places on the lap, its rows running along the wall. */
  function build(stand: Stand, from: number, to: number): void {
    const count = Math.max(1, Math.round((to - from) / PIECE));
    const { builtIn = false } = stand;
    const slices = Array.from({ length: count + 1 }, (_, i) => {
      const s = from + ((to - from) * i) / count;
      const deep = valueAt(stand.depth, s);
      const at = main.wrap(s);
      const base = wall(s);
      const front = stand.near === undefined ? base + BEHIND_WALL + (stand.back?.[0] ?? 0) : valueAt(stand.near, s);
      const foot = heightAt(...main.pointAt(at, base));
      /** A point `v` metres back, at height y. */
      const p = (v: number, y: number): V3 => {
        const [x, z] = main.pointAt(at, front + v);
        return [x, y, z];
      };
      const low = stand.low === undefined ? foot + (stand.back?.[1] ?? FRONT) : track.heightOn('main', at, ...main.pointAt(at)) + stand.low;
      const g = (v: number) => heightAt(...main.pointAt(at, front + v)) - 0.4;
      for (let v = 4; v < deep; v += 8) room.take(...main.pointAt(at, front + v), 7);
      return { p, g, deep, low, high: low + deep * stand.rake, s };
    });
    const colours = stand.checks?.join() ?? stand.seats ?? plan.seats;
    const rows = seats.get(colours) ?? new Seats();
    seats.set(colours, rows);
    let along = 0;
    slices.forEach((a, i) => {
      const b = slices[i + 1];
      if (!b) return;
      const [p0, p1, p2, p3] = [a.p(0, a.low), b.p(0, b.low), b.p(b.deep, b.high), a.p(a.deep, a.high)];
      const long = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);
      const u = [along / CROWD.length, (along + long) / CROWD.length] as const;
      along += long;
      // On the right of the road, against the clock is along it, then back, seen from above.
      rows.quad([p0, p1, p2, p3], [[u[0], 0], [u[1], 0], [u[1], b.deep / ROW / CROWD.rows], [u[0], a.deep / ROW / CROWD.rows]]);
      const under = 0.7;
      const drop = ([x, y, z]: V3, d: number): V3 => [x, y - d, z];
      below.quad(drop(p0, under), drop(p1, under), drop(p2, under), drop(p3, under), '#5d6266');
      // The front, and a rail along the back.
      steel.quad(a.p(-0.1, a.g(0)), b.p(-0.1, b.g(0)), b.p(-0.1, b.low + 0.8), a.p(-0.1, a.low + 0.8), plan.front);
      steel.quad(a.p(a.deep, a.high - under), b.p(b.deep, b.high - under), b.p(b.deep, b.high + 1.3), a.p(a.deep, a.high + 1.3), CONCRETE);
      if (i % 2 === 0 && !builtIn) frame(a);
      if (!stand.roof) return;
      const [front, back] = [stand.roof, -1];
      const up = 5.5;
      steel.quad(a.p(a.deep - front, a.high + up + 1.5), b.p(b.deep - front, b.high + up + 1.5), b.p(b.deep - back, b.high + up), a.p(a.deep - back, a.high + up), '#f1f3f3');
      const lower = up - 0.15;
      steel.quad(a.p(a.deep - back, a.high + lower), b.p(b.deep - back, b.high + lower), b.p(b.deep - front, b.high + lower + 1.5), a.p(a.deep - front, a.high + lower + 1.5), '#a9b0cc');
      const post = a.p(a.deep - 0.4, a.high);
      steel.wall(post, [post[0] + 0.4, post[1], post[2]], up, 0.4, STEEL);
    });
    const ends = [slices[0]!, slices.at(-1)!];
    for (const e of ends) {
      if (!builtIn) frame(e);
      const rim = [e.p(0, e.low - 0.7), e.p(e.deep, e.high - 0.7), e.p(e.deep, e.high + 1.1), e.p(0, e.low + 0.8)] as const;
      steel.quad(...rim, CONCRETE);
    }
    // Lamps along the back of the biggest ones.
    slices.forEach((a, i) => {
      if (i % 7 === 3 && a.deep > 26 && !plan.dark && !stand.roof && !builtIn) {
        const foot = a.p(a.deep, a.high);
        steel.wall(foot, [foot[0] + 0.25, foot[1], foot[2]], 9, 0.25, '#c9cdd0');
        const lamp = a.p(a.deep - 0.8, a.high + 8.4);
        steel.wall([lamp[0] - 0.9, lamp[1], lamp[2]], [lamp[0] + 0.9, lamp[1], lamp[2]], 1, 0.5, '#eef1f4');
      }
    });
  }

  /** The steel under one row of the frame. */
  function frame({ p, g, deep, low, high }: { p: (v: number, y: number) => V3; g: (v: number) => number; deep: number; low: number; high: number }): void {
    const top = (v: number) => low + ((high - low) * v) / deep - 0.7;
    for (let v = deep; v > 5; v -= 9) {
      const foot = p(v, g(v));
      steel.wall(foot, [foot[0] + 0.35, foot[1], foot[2]], top(v) - g(v), 0.35, STEEL);
    }
    const [a, b] = [p(deep, g(deep) + 0.5), p(deep * 0.45, top(deep * 0.45))];
    steel.quad(a, b, [b[0], b[1] - 0.4, b[2]], [a[0], a[1] - 0.4, a[2]], STEEL);
  }

  function tower({ from, to, near: out, depth, height, colour, sign }: Tower): void {
    const [a, b] = [main.pointAt(main.wrap(from), out), main.pointAt(main.wrap(to), out)];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const site = new Site({ x: a[0], z: a[1], dirX: (b[0] - a[0]) / long, dirZ: (b[1] - a[1]) / long }, steel, heightAt);
    const g = site.ground(0, long, 0, depth);
    room.takeRect(site.frame, long, depth);
    const top = g.hi + height;
    site.box(long / 2, depth / 2, g.lo - 0.5, [long, depth, top - g.lo + 0.5], colour, '#c9cdd0');
    // Rows of glass over the crowd's heads, stepping forward to the top.
    const floor = 4.2;
    for (let k = 0; k < 3; k++) {
      const y = top - (k + 1) * floor + 0.6;
      const forward = (3 - k) * 0.7;
      site.box(long / 2, -forward / 2, y - 0.6, [long, forward, floor], '#dfe2e4');
      site.box(long / 2, -forward - 0.05, y + 0.4, [long - 2, 0.15, 2.4], GLASS);
    }
    for (let y = g.hi + 3; y < top - 3; y += floor) site.box(long / 2, depth + 0.05, y, [long - 2, 0.15, 1.9], GLASS);
    site.box(long / 2, depth / 2, top, [long + 1, depth + 3, 0.5], '#f7f8f8');
    if (!sign) return;
    site.box(long / 2, -1, top + 0.5, [long * 0.8, 0.4, 2.2], sign);
    site.box(long * 0.8, depth * 0.6, top + 0.5, [5, 4, 3], colour);
    site.box(long * 0.8, depth * 0.6, top + 3.5, [0.3, 0.3, 9], STEEL);
  }

  function building(height: number, house: boolean, ring: number[]): void {
    const corners = Array.from({ length: ring.length / 2 }, (_, i): [number, number] => [ring[2 * i]!, ring[2 * i + 1]!]);
    const [cx, cz] = [0, 1].map((k) => corners.reduce((sum, c) => sum + c[k]!, 0) / corners.length) as [number, number];
    const edge: [number, number][] = corners.flatMap(([x, z], i) => {
      const [nx, nz] = corners[(i + 1) % corners.length]!;
      const n = Math.ceil(Math.hypot(nx - x, nz - z) / 8);
      return Array.from({ length: n }, (_, k): [number, number] => [x + ((nx - x) * k) / n, z + ((nz - z) * k) / n]);
    });
    if ([[cx, cz] as [number, number], ...edge].some(([x, z]) => !room.free(x, z, 0.5))) return;
    const heights = edge.map(([x, z]) => heightAt(x, z));
    const [lo, hi] = [Math.min(...heights) - 0.5, Math.max(...heights)];
    const luck = hash2(Math.round(cx), Math.round(cz));
    const pick = (from: readonly string[], k: number) => from[Math.floor(hash2(Math.round(cx * 3), k) * from.length)]!;
    const faces = near(cx, cz);
    // A house's height is to the top of its roof.
    const eaves = hi + (house ? Math.min(height * 0.62, 5.6) : height);
    const paint = pick(house ? HOUSES : HALLS, 1);
    corners.forEach(([x, z], i) => {
      const [nx, nz] = corners[(i + 1) % corners.length]!;
      faces.quad([nx, lo, nz], [x, lo, z], [x, eaves, z], [nx, eaves, nz], paint);
    });
    if (house && corners.length === 4) {
      const long = Math.hypot(corners[1]![0] - corners[0]![0], corners[1]![1] - corners[0]![1]);
      const short = Math.hypot(corners[2]![0] - corners[1]![0], corners[2]![1] - corners[1]![1]);
      const [a, b, c, d] = long > short ? corners : [corners[1]!, corners[2]!, corners[3]!, corners[0]!];
      const mid = (p: [number, number], q: [number, number]): V3 => [(p[0] + q[0]) / 2, hi + height, (p[1] + q[1]) / 2];
      const at = ([x, z]: [number, number]): V3 => [x, eaves, z];
      const [r0, r1] = [mid(d!, a!), mid(b!, c!)];
      const tiles = pick(TILES, 2);
      faces.quad(at(a!), at(b!), r1, r0, tiles);
      faces.quad(at(c!), at(d!), r0, r1, tiles);
      faces.tri(at(d!), at(a!), r0, paint);
      faces.tri(at(b!), at(c!), r1, paint);
    } else {
      const flat = corners.map(([x, z]) => new THREE.Vector2(x, z));
      const roof = pick(FLAT_ROOFS, 3);
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(flat, []) as [number, number, number][]) {
        const [p, q, r] = [a, b, c].map((i): V3 => [flat[i]!.x, eaves, flat[i]!.y]) as [V3, V3, V3];
        faces.tri(p, q, r, roof);
      }
      // A band of doors and windows on the halls.
      if (luck < 0.5)
        corners.forEach(([x, z], i) => {
          const [nx, nz] = corners[(i + 1) % corners.length]!;
          const l = Math.hypot(nx - x, nz - z);
          if (l < 12) return;
          const out = (px: number, pz: number, y: number): V3 => [px + ((nz - z) / l) * 0.06, y, pz - ((nx - x) / l) * 0.06];
          const [ax, az, bx, bz] = [x + (nx - x) * 0.06, z + (nz - z) * 0.06, x + (nx - x) * 0.94, z + (nz - z) * 0.94];
          faces.quad(out(bx, bz, eaves - 2.6), out(ax, az, eaves - 2.6), out(ax, az, eaves - 1.4), out(bx, bz, eaves - 1.4), GLASS);
        });
    }
    // Nothing else goes there.
    for (const [x, z] of edge) taken.push([x, z, 3]);
    const box = new THREE.Box2().setFromPoints(corners.map(([x, z]) => new THREE.Vector2(x, z)));
    if (!house)
      for (let x = box.min.x; x <= box.max.x; x += 9)
        for (let z = box.min.y; z <= box.max.y; z += 9) if (inside(corners, x, z)) taken.push([x, z, 7]);
  }

  function lie(x: number, z: number, up: number): V3 {
    return [x, heightAt(x, z) + up, z];
  }

  /** Is the nearest part of the lap where this place was measured from? In the infield it can be another part. */
  function mine(lateral: number, [x, z]: readonly [number, number]): boolean {
    const slack = Math.min(4, Math.abs(lateral) * 0.05);
    return main.project(x, z).dist > Math.abs(lateral) - slack;
  }

  function pave({ from, to, side, near: inner, far, piece = 12 }: Lot, colour: string): void {
    const [long, deep] = [(to - from) / Math.round((to - from) / piece), (far - inner) / Math.round((far - inner) / piece)];
    for (let s = from; s < to - 1; s += long)
      for (let d = inner; d < far - 1; d += deep) {
        const middle = main.pointAt(main.wrap(s + long / 2), side * (d + deep / 2));
        if (!mine(d + deep / 2, middle) || !lap.free(...middle, 3)) continue;
        const corners = ([[s, d], [s + long, d], [s + long, d + deep], [s, d + deep]] as const).map(([at, out]) => main.pointAt(main.wrap(at), side * out));
        if (!corners.every(([x, z]) => lap.free(x, z, 0))) continue;
        const shade = new THREE.Color(colour).offsetHSL(0, 0, (hash2(Math.round(s), Math.round(d)) - 0.5) * 0.025);
        const [a, b, c, e] = corners as [number, number][];
        cover([a!, b!, c!, e!], shade, 2);
      }
  }

  /** A piece of tarmac, in quarters where the ground under it bends: the ground would come through. */
  function cover(corners: [Place, Place, Place, Place], shade: THREE.Color, splits: number): void {
    const [a, b, c, e] = corners.map(([x, z]) => lie(x, z, 0.08)) as [V3, V3, V3, V3];
    const half = (p: V3, q: V3): V3 => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
    const [ab, bc, ce, ea, middle] = [half(a, b), half(b, c), half(c, e), half(e, a), half(a, c)];
    const bent = [ab, bc, ce, ea, middle].some(([x, y, z]) => Math.abs(lie(x, z, 0.08)[1] - y) > 0.04);
    if (splits === 0 || !bent) return ground.quad(a, b, c, e, shade);
    const [p, q, r, t, m] = [ab, bc, ce, ea, middle].map(([x, , z]): Place => [x, z]) as [Place, Place, Place, Place, Place];
    const [pa, pb, pc, pe] = corners;
    for (const quarter of [[pa, p, m, t], [p, pb, q, m], [m, q, pc, r], [t, m, r, pe]] as const) cover([...quarter], shade, splits - 1);
  }

  /** Grass from the end of the tarmac to the pit lane, mown in stripes, with what is painted on it. */
  function lawn({ from, to, shades, painted = [], signs }: Lawn): void {
    const pit = track.paths.pit!;
    const EACH = 3;
    const ACROSS = 20;
    const start = (s: number) => main.halfAt(main.wrap(s)) + apronBeside(track, main.wrap(s), -1);
    /** Where the pit lane's tarmac begins, across from `s`. */
    const end = (s: number) => {
      let d = start(s);
      const clear = () => {
        const { s: at, dist } = pit.project(...main.pointAt(main.wrap(s), -d));
        return dist > pit.halfAt(at) + 1;
      };
      while (d < 90 && clear()) d += 1;
      return d;
    };
    const line = (s: number) => {
      const [near, far] = [start(s), end(s)];
      return Array.from({ length: ACROSS + 1 }, (_, i) => lie(...main.pointAt(main.wrap(s), -(near + ((far - near) * i) / ACROSS)), 0.1));
    };
    const count = Math.round((to - from) / EACH);
    let last = line(from);
    for (let i = 1; i <= count; i++) {
      const s = from + ((to - from) * i) / count;
      const now = line(s);
      const paint = painted.find((p) => s > p.from && s <= p.to);
      const shade = paint ? paint.shades[Math.floor(s / paint.every) & 1]! : shades[(i >> 2) % 2]!;
      for (let k = 0; k + 1 < now.length; k++) grass.quad(last[k]!, now[k]!, now[k + 1]!, last[k + 1]!, shade);
      last = now;
    }
    for (const { at, word, size, colours } of signs) {
      const middle = (start(at) + end(at)) / 2;
      const [cx, cz] = main.pointAt(main.wrap(at), -middle);
      const { tx, tz } = main.sample(main.wrap(at));
      // To be read from the stands: they are across the road, and the lap runs from their left to their right.
      const place = (u: number, v: number): V3 => lie(cx + tx * u + tz * v, cz + tz * u - tx * v, 0.22);
      draw(place, word, size, colours);
    }
  }

  function draw(place: (u: number, v: number) => V3, word: string | undefined, size: number, [fill, ring]: readonly [string, string]): void {
    if (word) {
      const high = size / word.length;
      const half = high * 0.09;
      strokes(word, high, (a, b) => {
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const [du, dv] = [((b[0] - a[0]) / l) * half, ((b[1] - a[1]) / l) * half];
        const at = (p: readonly [number, number], along: number, across: number) => place(p[0] + du * along - dv * across, p[1] - high / 2 + dv * along + du * across);
        grass.quad(at(a, -1, 1), at(a, -1, -1), at(b, 1, -1), at(b, 1, 1), fill);
      });
      return;
    }
    const N = 28;
    const edge = (k: number, r: number) => place((Math.cos((k / N) * Math.PI * 2) * size * r) / 2, (Math.sin((k / N) * Math.PI * 2) * size * r) / 4);
    for (let k = 0; k < N; k++) {
      grass.quad(edge(k, 0.82), edge(k, 1), edge(k + 1, 1), edge(k + 1, 0.82), ring);
      // In rings, to follow the ground.
      for (const [r, out] of [[0.28, 0.55], [0.55, 0.82]] as const) grass.quad(edge(k, r), edge(k, out), edge(k + 1, out), edge(k + 1, r), fill);
      grass.tri(place(0, 0), edge(k, 0.28), edge(k + 1, 0.28), ring);
    }
  }

  /** Draws the roads and gives back where they are. */
  function roads(): (x: number, z: number, margin: number) => boolean {
    const CELL = 12;
    const cells = new Map<string, [number, number, number][]>();
    const STEP = 9;
    for (const [width, service, ...line] of plan.grounds.roads) {
      const half = width! / 2;
      const points = Array.from({ length: line.length / 2 }, (_, i) => new THREE.Vector2(line[2 * i], line[2 * i + 1]));
      let last: [V3, V3] | null = null;
      points.forEach((p, i) => {
        const next = points[i + 1];
        const way = (next ?? p).clone().sub(points[i - 1] ?? p).normalize();
        const steps = next ? Math.ceil(p.distanceTo(next) / STEP) : 1;
        for (let k = 0; k < steps; k++) {
          const at = next ? p.clone().lerp(next, k / steps) : p;
          const here = k === 0 ? way : next!.clone().sub(p).normalize();
          const side = (d: number) => lie(at.x - here.y * d, at.y + here.x * d, 0.14);
          const open = room.free(at.x, at.y, half);
          // Far away in longer pieces: every other step, where the road is straight.
          const passed = plan.plainOutside && open && last && k % 2 === 1;
          const now: [V3, V3] | null = open ? [side(-half), side(half)] : null;
          if (last && now && !passed) ground.quad(last[0], last[1], now[1], now[0], service ? plan.lane : MAIN_ROAD);
          if (!passed) last = now;
          const key = `${Math.floor(at.x / CELL)},${Math.floor(at.y / CELL)}`;
          const cell = cells.get(key);
          if (cell) cell.push([at.x, at.y, half]);
          else cells.set(key, [[at.x, at.y, half]]);
        }
      });
    }
    for (const pond of plan.grounds.ponds) {
      const flat = Array.from({ length: pond.length / 2 }, (_, i) => new THREE.Vector2(pond[2 * i], pond[2 * i + 1]));
      const y = Math.max(...flat.map((p) => heightAt(p.x, p.y))) + 0.1;
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(flat, []) as [number, number, number][])
        ground.tri([flat[a]!.x, y, flat[a]!.y], [flat[b]!.x, y, flat[b]!.y], [flat[c]!.x, y, flat[c]!.y], POND);
      for (const p of flat) room.take(p.x, p.y, 8);
      const shore = flat.map(({ x, y: z }): [number, number] => [x, z]);
      const { min, max } = new THREE.Box2().setFromPoints(flat);
      for (let x = min.x; x < max.x; x += 14) for (let z = min.y; z < max.y; z += 14) if (inside(shore, x, z)) room.take(x, z, 10);
    }
    return (x, z, margin) => {
      const [i, j] = [Math.floor(x / CELL), Math.floor(z / CELL)];
      for (let di = -1; di <= 1; di++)
        for (let dj = -1; dj <= 1; dj++)
          if (cells.get(`${i + di},${j + dj}`)?.some(([px, pz, half]) => Math.hypot(px - x, pz - z) < Math.max(half, STEP / 2) + margin)) return true;
      return false;
    };
  }

  function park(what: Vehicle, x: number, z: number, yaw: number): void {
    const far = (!!plan.light && room.fromRoad(x, z, FAR_PARKED) >= FAR_PARKED) || (!!plan.plainOutside && main.project(x, z).lateral > 0);
    const key = `${what},${far},${Math.floor(x / BLOCK)},${Math.floor(z / BLOCK)}`;
    let group = parked.get(key);
    if (!group) parked.set(key, (group = { what, far, at: [], colours: [] }));
    const size = what === 'campers' ? 0.8 + rng() * 0.35 : 0.95 + rng() * 0.1;
    group.at.push(
      new THREE.Matrix4().compose(
        new THREE.Vector3(...lie(x, z, 0)),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw + (rng() < 0.5 ? Math.PI : 0) + (rng() - 0.5) * 0.08),
        new THREE.Vector3(1, what === 'cars' ? 0.9 + rng() * 0.35 : 1, size),
      ),
    );
    group.colours.push(new THREE.Color(PAINTS[what][Math.floor(rng() * PAINTS[what].length)]!));
  }

  /** Rows along the lap, with a way through every so often. Among campers some cars stand too. */
  function fill({ from, to, side, near: inner, far, what, full = 1 }: Lot): void {
    if (!what) return;
    const { along, row } = PITCH[what];
    for (let d = inner + row / 2, r = 0; d + row / 2 <= far + 1; d += row, r++) {
      let walked = 0;
      let [px, pz] = main.pointAt(main.wrap(from), side * d);
      for (let s = from; s < to; s += 0.5) {
        const at = main.wrap(s);
        const [x, z] = main.pointAt(at, side * d);
        walked += Math.hypot(x - px, z - pz);
        [px, pz] = [x, z];
        if (walked < along) continue;
        walked -= along;
        // Lanes across the rows, and patches where nobody parked.
        if (what !== 'trees' && Math.abs(((s % 95) + 95) % 95) < 6) continue;
        if (rng() > full * (0.75 + 0.5 * hash2(Math.floor(s / 40), r))) continue;
        if (!room.free(x, z, row * 0.28) || lanes(x, z, 2.2) || !mine(d, [x, z])) continue;
        const { tx, tz } = main.sample(at);
        const yaw = Math.atan2(-tz, tx);
        if (what === 'trees') {
          trees.push({ x, z, size: 0.8 + rng() * 0.35, round: true });
          room.take(x, z, 3);
        } else if (what === 'campers' && rng() < 0.3) {
          for (const o of [-1.7, 1.7]) park('cars', x + tx * o, z + tz * o, yaw);
        } else park(what, x, z, yaw);
      }
    }
  }

  /** Campers along the lanes outside, as on the real camping grounds. */
  function camp(): void {
    for (const [width, service, ...line] of plan.grounds.roads) {
      if (!service) continue;
      for (let i = 0; i + 3 < line.length; i += 2) {
        const [x0, z0, x1, z1] = line.slice(i, i + 4) as [number, number, number, number];
        const long = Math.hypot(x1 - x0, z1 - z0);
        const [dx, dz] = [(x1 - x0) / long, (z1 - z0) / long];
        for (let at = 5; at < long - 4; at += 8)
          for (const side of [-1, 1]) {
            const off = side * (width! / 2 + 6);
            const [x, z] = [x0 + dx * at - dz * off, z0 + dz * at + dx * off];
            if (rng() > plan.along || !room.free(x, z, 5) || lanes(x, z, 3.2) || lap.fromRoad(x, z, 60) < 60) continue;
            // Only outside: the infield has rows of its own.
            if (main.project(x, z).lateral < 0) continue;
            const yaw = Math.atan2(-dz, dx);
            if (rng() < 0.35) for (const o of [-1.7, 1.7]) park('cars', x + dx * o, z + dz * o, yaw);
            else park('campers', x, z, yaw);
            room.take(x, z, 4);
          }
      }
    }
  }

  const material = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  const solid = [steel, ...plain.values()]
    .filter(({ positions }) => positions.length > 0)
    .map((faces) => {
      const mesh = new THREE.Mesh(faces.build(), material());
      mesh.name = 'Trackside';
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    });
  const undersides = new THREE.Mesh(below.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }));
  undersides.name = 'Trackside';
  const lying = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  // The lawn is apart, because cars may drive on it.
  const floors = ([['Streets', ground], ['Lawn', grass]] as const).flatMap(([name, faces]) => {
    if (name === 'Lawn' && !plan.lawn) return [];
    const mesh = new THREE.Mesh(faces.build(), lying);
    mesh.name = name;
    mesh.receiveShadow = true;
    return [mesh];
  });
  const crowds = [...seats].map(([colours, rows]) => rows.mesh(colours.split(',')));
  const shapes = { campers: camper(), cars: car(), trucks: truck() };
  const rough = { campers: block([2.5, 2.7, 8.6], 0.5, '#ececea'), cars: block([1.8, 1, 4.4], 0.3, '#b4b4b4'), trucks: block([2.6, 3.4, 16.6], 0.7, BODY) };
  const paint = new THREE.MeshLambertMaterial({ vertexColors: true });
  const vehicles = [...parked.values()].map(({ what, far, at, colours }) => {
    const mesh = new THREE.InstancedMesh((far ? rough : shapes)[what], paint, at.length);
    at.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, colours[i]!);
    });
    mesh.name = 'Parked';
    mesh.computeBoundingSphere();
    return mesh;
  });
  return {
    meshes: [...floors, ...crowds, undersides, ...solid, ...vehicles, ...boards.meshes()],
    solids: [...crowds, ...solid].map(({ geometry }) => ({ positions: geometry.attributes.position!.array, index: null })),
    trees,
  };
}

function blocksOf({ from, to, block }: Stand): [number, number][] {
  if (!block) return [[from, to]];
  const GAP = 4;
  const count = Math.max(1, Math.round((to - from) / block));
  const each = (to - from + GAP) / count;
  return Array.from({ length: count }, (_, i) => [from + i * each, from + (i + 1) * each - GAP]);
}

function valueAt(along: Along, s: number): number {
  if (typeof along === 'number') return along;
  const i = along.findIndex(([at]) => at >= s);
  if (i <= 0) return along[i < 0 ? along.length - 1 : 0]![1];
  const [[s0, d0], [s1, d1]] = [along[i - 1]!, along[i]!];
  return THREE.MathUtils.mapLinear(s, s0, s1, d0, d1);
}

function inside(corners: readonly [number, number][], x: number, z: number): boolean {
  let odd = false;
  corners.forEach(([ax, az], i) => {
    const [bx, bz] = corners[(i + 1) % corners.length]!;
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
  });
  return odd;
}

/** The slopes with the people on them. */
class Seats {
  private readonly positions: number[] = [];
  private readonly uvs: number[] = [];

  quad([a, b, c, d]: readonly [V3, V3, V3, V3], [ta, tb, tc, td]: readonly (readonly [number, number])[]): void {
    // The front runs with the lap and the depth to its right: this way round the slope faces up.
    this.positions.push(...a, ...c, ...b, ...a, ...d, ...c);
    this.uvs.push(...ta!, ...tc!, ...tb!, ...ta!, ...td!, ...tc!);
  }

  /** @param colours of the seats: one, or two for a chequered pattern */
  mesh(colours: readonly string[]): THREE.Mesh {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: crowdPicture(colours), roughness: 0.95, shadowSide: THREE.DoubleSide }));
    mesh.name = 'Seats';
    mesh.castShadow = true;
    return mesh;
  }
}

/** Sponsor boards, painted by boards.ts like those on the walls. */
class Boards {
  private readonly positions: number[] = [];
  private readonly uvs: number[] = [];

  /** @param part which part of the name's width it shows, for a board in pieces */
  add = ([a, b, c, d]: readonly [V3, V3, V3, V3], name: number, [u0, u1]: readonly [number, number] = [0, 1]): void => {
    const row = name % NAMES.length;
    const [v0, v1] = [1 - (row + 1) / NAMES.length, 1 - row / NAMES.length];
    this.positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    this.uvs.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  };

  meshes(): THREE.Mesh[] {
    return this.positions.length > 0 ? [signs(this.positions, this.uvs)] : [];
  }
}

/** Rows of people, one pixel to 25 cm, with stairs between the blocks and here and there an empty seat. */
function crowdPicture(colours: readonly string[]): THREE.DataTexture {
  const { wide, rows, perRow } = CROWD;
  const rng = createRng(12);
  const data = new Uint8Array(wide * rows * perRow * 4);
  const c = new THREE.Color();
  const set = (x: number, y: number, colour: string, shade = 1) => {
    c.set(colour);
    const i = (y * wide + (x % wide)) * 4;
    // The picture is in sRGB, as the colours are written.
    const out = c.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
    data.set([out.r * 255 * shade, out.g * 255 * shade, out.b * 255 * shade, 255], i);
  };
  const plain = colours.length === 1;
  for (let row = 0; row < rows; row++) {
    const y = row * perRow;
    const walkway = plain && row % 16 === 15;
    /** Squares of 8 rows and 8 m. */
    const seatAt = (x: number) => colours[(Math.floor(row / 8) + Math.floor(x / 32)) % colours.length]!;
    for (let x = 0; x < wide; x++) for (let k = 0; k < perRow; k++) set(x, y + k, walkway ? '#a9adb0' : seatAt(x), k === 0 ? 0.55 : 0.92);
    if (walkway) continue;
    for (let x = 0; x < wide; x += 2) {
      if (x % 64 < 4) {
        for (const dx of [0, 1]) for (let k = 0; k < perRow; k++) set(x + dx, y + k, '#b9bcbe', k === 0 ? 0.8 : 1);
        continue;
      }
      if (rng() < (plain ? 0.12 : 0.6)) continue;
      const pick = (from: readonly string[]) => from[Math.floor(rng() * from.length)]!;
      const [shirt, light] = [pick(SHIRTS), 0.85 + rng() * 0.15];
      for (const dx of [0, 1]) {
        set(x + dx, y + 1, shirt, light * 0.8);
        set(x + dx, y + 2, shirt, light);
      }
      set(x + (rng() < 0.5 ? 0 : 1), y + 3, rng() < 0.6 ? pick(HATS) : pick(SKIN), light);
    }
  }
  const picture = new THREE.DataTexture(data, wide, rows * perRow);
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.wrapS = picture.wrapT = THREE.RepeatWrapping;
  picture.magFilter = THREE.NearestFilter;
  picture.minFilter = THREE.LinearMipmapLinearFilter;
  picture.generateMipmaps = true;
  picture.anisotropy = 4;
  picture.needsUpdate = true;
  return picture;
}

/** White takes the colour of each one. */
const BODY = '#ffffff';
const DARK = '#3a4148';

/** A vehicle from far away: its sides a little darker for the windows. */
function block(size: V3, up: number, side: string): THREE.BufferGeometry {
  const faces = new FlatBuilder();
  faces.box([0, up, 0], 0, size, side, BODY);
  return faces.build();
}

function camper(): THREE.BufferGeometry {
  const faces = new FlatBuilder();
  faces.box([0, 0.5, 0], 0, [2.5, 2.7, 8.6], BODY);
  faces.box([0, 1.7, 0.4], 0, [2.56, 0.8, 6.2], DARK);
  return faces.build();
}

function car(): THREE.BufferGeometry {
  const faces = new FlatBuilder();
  faces.box([0, 0.3, 0], 0, [1.85, 0.65, 4.6], BODY);
  faces.box([0, 0.95, -0.3], 0, [1.6, 0.6, 2.4], DARK, BODY);
  return faces.build();
}

function truck(): THREE.BufferGeometry {
  const faces = new FlatBuilder();
  faces.box([0, 0.7, -1.6], 0, [2.6, 3.4, 13.4], BODY);
  faces.box([0, 0.5, 7], 0, [2.5, 2.7, 2.6], BODY);
  faces.box([0, 1.9, 7.9], 0, [2.3, 0.9, 1], DARK);
  return faces.build();
}

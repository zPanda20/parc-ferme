/**
 * Monaco's landmarks: the hotel over the tunnel, the auditorium beside it, the casino and the swimming pool. Outlines
 * and places are from the map (tracks/source/town.py). Heights and details are our own impression of the real ones.
 */
import * as THREE from 'three';
import type { FlatBuilder, V3 } from './build';

export type HeightAt = (x: number, z: number) => number;
export type Ring = THREE.Vector2[];

const WHITE = '#f4f1ea';
const CREAM = '#f0e1bf';
const STONE = '#e3cfa4';
const GLASS = '#4f6878';
const COPPER = '#7fa596';
const SLATE = '#77858a';
const WATER = '#35b3d6';

export const ringOf = (flat: readonly number[]): Ring =>
  Array.from({ length: flat.length / 2 }, (_, i) => new THREE.Vector2(flat[2 * i], flat[2 * i + 1]));

export const middleOf = (ring: Ring): THREE.Vector2 =>
  ring.reduce((sum, p) => sum.add(p), new THREE.Vector2()).divideScalar(ring.length);

export const shrunk = (ring: Ring, share: number): Ring => {
  const middle = middleOf(ring);
  return ring.map((p) => p.clone().lerp(middle, share));
};

/** A block over an outline. Without a `top` it is open. */
export function block(faces: FlatBuilder, ring: Ring, from: number, to: number, walls: string, top: string | null): void {
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]!;
    faces.quad([p.x, from, p.y], [p.x, to, p.y], [q.x, to, q.y], [q.x, from, q.y], walls);
  });
  if (top)
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(ring, [])) {
      const at = (n: number): V3 => [ring[n]!.x, to, ring[n]!.y];
      faces.tri(at(i!), at(k!), at(j!), top);
    }
}

/** A round thing: rings of `sides` corners, each [radius, height]. */
export function turned(faces: FlatBuilder, x: number, z: number, y: number, profile: [r: number, h: number][], sides: number, colour: string): void {
  const at = (r: number, h: number, i: number): V3 => {
    const a = ((i + 0.5) / sides) * Math.PI * 2;
    return [x + Math.cos(a) * r, y + h, z + Math.sin(a) * r];
  };
  profile.slice(1).forEach(([r1, h1], k) => {
    const [r0, h0] = profile[k]!;
    for (let i = 0; i < sides; i++) {
      if (r1 === 0) faces.tri(at(r0, h0, i), at(0, h1, 0), at(r0, h0, i + 1), colour);
      else faces.quad(at(r0, h0, i), at(r1, h1, i), at(r1, h1, i + 1), at(r0, h0, i + 1), colour);
    }
  });
}

/** The Fairmont: seven long white floors on columns in the sea, between the hairpin and the way into the tunnel. */
export function hotel(faces: FlatBuilder, outline: readonly number[], heightAt: HeightAt, sea: number): void {
  const [FLOORS, STOREY, FOOT] = [7, 3.3, 10.6];
  const ring = ringOf(outline);
  for (let floor = 0; floor < FLOORS; floor++) {
    const y = FOOT + floor * STOREY;
    // Each floor steps back a little, with a balcony in front of the glass.
    const slab = shrunk(ring, floor * 0.012);
    const top = floor === FLOORS - 1;
    block(faces, slab, y - 0.5, y + 0.9, WHITE, '#d9d3c6');
    block(faces, shrunk(ring, floor * 0.012 + 0.04), y, y + STOREY - 0.5, floor === 0 ? '#8d8a82' : GLASS, null);
    if (top) block(faces, shrunk(ring, floor * 0.012 + 0.01), y + STOREY - 0.5, y + STOREY + 0.7, WHITE, '#cfc8b8');
  }
  const roof = FOOT + FLOORS * STOREY + 0.7;
  // Party walls cut the balconies into rooms.
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]!;
    const long = p.distanceTo(q);
    const middle = middleOf(ring);
    for (let d = 4; d < long - 2; d += 8) {
      const at = p.clone().lerp(q, d / long);
      const [a, b] = [at.clone().lerp(middle, 0.02), at.clone().lerp(middle, 0.12)];
      faces.quad([a.x, FOOT + STOREY, a.y], [a.x, roof - 0.7, a.y], [b.x, roof - 0.7, b.y], [b.x, FOOT + STOREY, b.y], WHITE);
    }
    if (heightAt(p.x, p.y) < 2) turned(faces, ...inward(p, middle, 3), sea - 2, [[1.1, 0], [1.1, FOOT - sea + 1.6]], 6, '#c9c3b6');
  });
  // The pool on the roof.
  const middle = middleOf(ring);
  const deck = shrunk(ring, 0.55);
  block(faces, deck, roof, roof + 0.4, WHITE, '#d8b98c');
  faces.box([middle.x + 6, roof + 0.4, middle.y - 6], 0.5, [8, 0.25, 17], WHITE, WATER);
  faces.box([middle.x - 14, roof, middle.y + 10], 0.5, [9, 3.4, 16], WHITE, '#cfc8b8');
}

const inward = (p: THREE.Vector2, middle: THREE.Vector2, metres: number): [x: number, z: number] => {
  const at = p.clone().add(middle.clone().sub(p).setLength(metres));
  return [at.x, at.y];
};

/** Auditorium Rainier III: a flat hexagon by the sea, with Vasarely's coloured tiles on its roof. */
export function auditorium(faces: FlatBuilder, outline: readonly number[], heightAt: HeightAt, sea: number): void {
  const ring = ringOf(outline);
  const base = Math.max(...ring.map((p) => heightAt(p.x, p.y)), 6);
  const roof = Math.max(base + 3, 13.5);
  block(faces, ring, sea - 1, roof, '#e6e0d3', '#cfc8ba');
  const middle = middleOf(ring);
  const TILES = ['#3f6fb0', '#e0a73a', '#4d9a6a', '#c9543f', '#86b6d8', '#efe3c2'];
  const SIZE = 3.1;
  for (let q = -4; q <= 4; q++)
    for (let r = Math.max(-4, -q - 4); r <= Math.min(4, 4 - q); r++) {
      const [x, z] = [middle.x + SIZE * 1.5 * q, middle.y + SIZE * Math.sqrt(3) * (r + q / 2)];
      const far = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
      const corner = (i: number): V3 => [x + Math.cos((i / 3) * Math.PI) * SIZE * 0.95, roof + 0.15, z + Math.sin((i / 3) * Math.PI) * SIZE * 0.95];
      // Three shades of a colour make each tile look like a cube.
      for (let i = 0; i < 6; i++) {
        const c = new THREE.Color(TILES[(far + (q > r ? 2 : 0)) % TILES.length]!).offsetHSL(0, 0, [0.08, 0, -0.09][Math.floor(i / 2)]!);
        faces.tri([x, roof + 0.15, z], corner(i + 1), corner(i), c);
      }
    }
}

/** The Casino de Monte-Carlo: two towers and a clock towards its square, two more towards the sea, under copper domes. */
export function casino(faces: FlatBuilder, { casino: outlines, 'casino roof': roofs }: Record<string, number[][]>, heightAt: HeightAt): void {
  const ring = ringOf(outlines![0]!);
  const heights = ring.map((p) => heightAt(p.x, p.y));
  const [foot, base] = [Math.min(...heights) - 0.5, Math.max(...heights)];
  const HIGH = 13;
  block(faces, ring, foot, base + 0.8, STONE, null);
  block(faces, ring, base + 0.8, base + HIGH, CREAM, '#cdbf9f');
  // Pilasters, tall arched windows between them, and a cornice.
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]!;
    const long = p.distanceTo(q);
    if (long < 5) return;
    const way = q.clone().sub(p).divideScalar(long);
    const out = new THREE.Vector2(way.y, -way.x);
    // Which side is outside depends on the way the outline runs: the map's go one way round.
    const sign = THREE.ShapeUtils.area(ring) > 0 ? 1 : -1;
    const at = (d: number, off: number, y: number): V3 => [p.x + way.x * d + out.x * off * sign, base + y, p.y + way.y * d + out.y * off * sign];
    const bays = Math.max(1, Math.round(long / 5.2));
    const bay = long / bays;
    for (let k = 0; k < bays; k++) {
      const [a, b, m] = [k * bay + bay * 0.24, (k + 1) * bay - bay * 0.24, (k + 0.5) * bay];
      faces.quad(at(a, 0.12, 1.6), at(b, 0.12, 1.6), at(b, 0.12, 7.4), at(a, 0.12, 7.4), GLASS);
      const r = (b - a) / 2;
      for (let n = 0; n < 4; n++) {
        const round = (step: number) => at(m + Math.cos((step / 4) * Math.PI) * r, 0.12, 7.4 + Math.sin((step / 4) * Math.PI) * r);
        faces.tri(at(m, 0.12, 7.4), round(n), round(n + 1), GLASS);
      }
    }
    for (const [y, h, off] of [[9.8, 0.6, 0.5], [HIGH - 0.2, 0.7, 0.8]] as const) {
      faces.quad(at(0, off, y), at(long, off, y), at(long, off, y + h), at(0, off, y + h), WHITE);
      faces.quad(at(0, off, y + h), at(long, off, y + h), at(long, 0, y + h), at(0, 0, y + h), WHITE);
      faces.quad(at(0, off, y), at(long, off, y), at(long, 0, y), at(0, 0, y), STONE);
    }
  });
  for (const roof of roofs!) block(faces, ringOf(roof), base + HIGH, base + HIGH + 4.5, SLATE, COPPER);

  const tower = (x: number, z: number, yaw: number, wide: number, high: number) => {
    faces.box([x, foot, z], yaw, [wide, base - foot + high, wide], CREAM);
    faces.box([x, base + high - 5, z], yaw, [wide + 0.25, 2.8, wide * 0.45], GLASS);
    faces.box([x, base + high - 5, z], yaw, [wide * 0.45, 2.8, wide + 0.25], GLASS);
    faces.box([x, base + high, z], yaw, [wide + 1.2, 0.7, wide + 1.2], WHITE);
    turned(faces, x, z, base + high + 0.7, [[wide * 0.52, 0], [wide * 0.5, wide * 0.3], [wide * 0.3, wide * 0.62], [wide * 0.12, wide * 0.8], [wide * 0.1, wide * 1.05], [0, wide * 1.5]], 8, COPPER);
  };
  /** A pair of towers at the ends of a front from one point to another, set back `into` metres. */
  const front = (from: V3, to: V3, wide: number, high: number) => {
    const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
    const yaw = Math.atan2(dx, dz);
    for (const [x, , z] of [from, to]) tower(x, z, yaw, wide, high);
    return { yaw, x: (from[0] + to[0]) / 2, z: (from[2] + to[2]) / 2 };
  };
  // Towards the Place du Casino.
  const square = front([536.5, 0, -424], [552.5, 0, -444.5], 6, 21);
  faces.box([square.x, foot, square.z], square.yaw, [5, base - foot + 17.5, 21], CREAM, SLATE);
  // The square lies to the west: the way there, square to the front.
  const [wx, wz] = [-Math.cos(square.yaw), Math.sin(square.yaw)];
  const [ax, az] = [Math.sin(square.yaw), Math.cos(square.yaw)];
  const west = (along: number, out: number, y: number): V3 => [square.x + ax * along + wx * out, base + y, square.z + az * along + wz * out];
  for (const along of [-6.5, 0, 6.5]) faces.quad(west(along - 1.8, 2.7, 1), west(along + 1.8, 2.7, 1), west(along + 1.8, 2.7, 9), west(along - 1.8, 2.7, 9), GLASS);
  for (let i = 0; i < 10; i++) {
    const hand = (k: number): V3 => west(Math.cos((k / 10) * Math.PI * 2) * 1.7, 2.75, 14 + Math.sin((k / 10) * Math.PI * 2) * 1.7);
    faces.tri(west(0, 2.75, 14), hand(i), hand(i + 1), '#fbf8ee');
  }
  faces.quad(west(-0.12, 2.85, 14), west(0.12, 2.85, 14), west(0.12, 2.85, 15.4), west(-0.12, 2.85, 15.4), '#2b2b2b');
  faces.quad(west(0, 2.85, 13.9), west(1, 2.85, 13.9), west(1, 2.85, 14.1), west(0, 2.85, 14.1), '#2b2b2b');
  // A glass awning over the steps.
  faces.quad(west(-8, 2.6, 5), west(8, 2.6, 5), west(8, 7, 4.4), west(-8, 7, 4.4), '#9dbcc4');

  // The round lawn and the fountain in the square.
  const [lawnX, lawnZ] = [511, -458];
  const lawn = Math.max(...[[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]].map(([dx, dz]) => heightAt(lawnX + dx!, lawnZ + dz!)));
  turned(faces, lawnX, lawnZ, lawn, [[9.6, -1.5], [9.6, 0.35], [8.9, 0.35]], 16, WHITE);
  turned(faces, lawnX, lawnZ, lawn, [[8.9, 0.3], [0, 0.45]], 16, '#6f9a4a');
  turned(faces, lawnX, lawnZ, lawn, [[3.6, 0.3], [3.6, 0.9], [3.1, 0.9]], 12, WHITE);
  turned(faces, lawnX, lawnZ, lawn, [[3.1, 0.8], [0, 0.8]], 12, WATER);
  turned(faces, lawnX, lawnZ, lawn, [[0.7, 0.8], [0.35, 2.2], [1.6, 2.7], [0, 2.9]], 8, WHITE);

  // Towards the sea: the opera.
  front([560, 0, -391], [574, 0, -388.5], 5, 24);
  turned(faces, 562, -409, base + HIGH + 4.4, [[8.5, 0], [8.3, 2.2], [6.4, 4.8], [3.2, 6.6], [1.3, 7.1], [1.2, 9], [0, 11]], 12, COPPER);
}

/** The pool of the Stade Nautique Rainier III, inside the Piscine corners: 50 m, with a diving tower. */
export function pool(faces: FlatBuilder, heightAt: HeightAt): void {
  const [ox, oz] = [62.9, 74.4];
  const yaw = 0.1838;
  const [LONG, WIDE] = [49, 19.3];
  const at = (across: number, along: number, y: number): V3 => [
    ox + Math.cos(yaw) * across + Math.sin(yaw) * along,
    y,
    oz - Math.sin(yaw) * across + Math.cos(yaw) * along,
  ];
  let ground = -Infinity;
  for (let a = -WIDE / 2 - 3; a <= WIDE / 2 + 3; a += 4)
    for (let b = -LONG / 2 - 3; b <= LONG / 2 + 3; b += 4) {
      const [x, , z] = at(a, b, 0);
      ground = Math.max(ground, heightAt(x, z));
    }
  const [level, deck] = [ground + 0.12, ground + 0.4];
  const [w, l, e] = [WIDE / 2, LONG / 2, 2.2];
  const flat = (a0: number, a1: number, b0: number, b1: number, y: number, colour: string) =>
    faces.quad(at(a0, b0, y), at(a0, b1, y), at(a1, b1, y), at(a1, b0, y), colour);
  flat(-w, w, -l, l, level, WATER);
  flat(-w - e, -w, -l - e, l + e, deck, WHITE);
  flat(w, w + e, -l - e, l + e, deck, WHITE);
  flat(-w, w, -l - e, -l, deck, WHITE);
  flat(-w, w, l, l + e, deck, WHITE);
  const edge = (a: number, b: number) => new THREE.Vector2(...([at(a, b, 0)[0], at(a, b, 0)[2]] as const));
  for (const [a, b] of [[w, l], [w + e, l + e]] as const) block(faces, [edge(-a, -b), edge(a, -b), edge(a, b), edge(-a, b)], ground - 1.5, deck, '#d9e4e6', null);
  for (let k = 1; k < 8; k++) flat(-w + (k * WIDE) / 8 - 0.1, -w + (k * WIDE) / 8 + 0.1, -l, l, level + 0.05, k === 4 ? '#e0533f' : '#f3f6f4');
  for (let k = 0; k < 8; k++) faces.box(at(-w + ((k + 0.5) * WIDE) / 8, -l - 0.6, deck), yaw, [0.6, 0.6, 0.7], '#2f6fae');
  // The diving tower, at the far end.
  faces.box(at(0, l + 1.6, deck), yaw, [2.6, 10, 0.7], WHITE);
  for (const [y, out] of [[3, 3], [5, 3.6], [7.5, 4.2], [10, 5]] as const) faces.box(at(0, l + 1.6 - out / 2, deck + y), yaw, [2.6, 0.3, out], '#e7eef0', '#2f6fae');
  // Changing rooms.
  faces.box(at(0, -l - 8, ground - 1), yaw, [WIDE, 5, 6], WHITE, '#2f6fae');
  faces.box(at(0, -l - 8, ground + 1.4), yaw, [WIDE - 2, 1.5, 6.2], GLASS);
}

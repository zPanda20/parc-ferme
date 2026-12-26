/**
 * Parque O'Higgins around Santiago's circuit: the reviewing stand of the parade ground beside the start line, the
 * roller coasters of Fantasilandia over the trees, and the lakes. Places and outlines are OpenStreetMap's. The stand
 * follows photos. The coasters are where the map has them, but how they run, their heights and most colours are ours.
 */
import * as THREE from 'three';
import { FlatBuilder, hash2, type Frame, type Site, type V3 } from './build';
import type { Paints } from './city';
import { ringOf, turned, type HeightAt } from './landmarks';

type Rng = () => number;

const pair = (a: string, b: string) => [new THREE.Color(a), new THREE.Color(b)] as const;
/** The ground: the streets of the city, lawns, the floor of the woods, and the asphalt of the parade ground. */
export const PARQUE = {
  plain: '#b3ada0',
  covers: [pair('#aaa598', '#b9b3a6'), pair('#7f9450', '#90a25c'), pair('#6f7f48', '#7d8a50'), pair('#85868a', '#8f9093')],
};

/** Low houses and blocks of flats, in the pale and earthen colours of the city. */
export const BLOCKS: Paints = {
  walls: ['#e4dccd', '#d9cdb9', '#cfa98c', '#e9e4da', '#c9c3b8', '#dcb79a'],
  tall: ['#e3ddd0', '#d2ccc0', '#c3c4c2', '#d9c2a8'],
  roofs: ['#b5b0a6', '#a6a19a', '#c0bab0'],
  tiles: ['#a96f55', '#9a9790', '#b27c60', '#8f8c87'],
  houses: 9,
};

const CONCRETE = '#e2dac8';
const STEPS = '#d3cab7';
const BENCH = '#3f5f47';
const SHADE = '#c9b48f';
const PIPE = '#d8d6cf';

/** The stand: where its front starts, and how it runs (m). */
const LONG = 115;
export const ELIPSE = {
  frame: { x: -17.3, z: -79.8, dirX: 0.0592, dirZ: 0.99825 } satisfies Frame,
  long: LONG,
  deep: 27,
};
const ROWS = { count: 9, from: 8, deep: 2, low: 2, rise: 0.62 };
/** The great roof over the middle, on six posts: how wide it is below and above, and where. */
const CANOPY = { half: 14, flare: 3.4, from: 0.6, to: 13, low: 9.6, high: 12.8 };

/** @param people where someone sits */
export function elipse(s: Site, people: V3[], rng: Rng): void {
  const { lo, hi } = s.ground(0, LONG, 0, ELIPSE.deep);
  const middle = LONG / 2;
  // Broad low steps in front, then the parapet.
  for (let i = 0; i < 3; i++) s.box(middle, 2.2 + i * 2, lo - 0.5, [LONG - i * 3, 2, hi - lo + 0.8 + i * 0.32], CONCRETE, STEPS);
  const back = ROWS.from + ROWS.count * ROWS.deep;
  s.box(middle, ROWS.from - 0.5, lo - 0.5, [LONG - 8, 0.6, hi - lo + ROWS.low + 1], CONCRETE);
  for (let k = 0; k < ROWS.count; k++) {
    const y = hi + ROWS.low + k * ROWS.rise;
    const v = ROWS.from + (k + 0.5) * ROWS.deep;
    s.box(middle, v, lo - 0.5, [LONG - 8, ROWS.deep, y - lo + 0.5], CONCRETE, STEPS);
    // Benches in bays, with stairs between.
    const bay = (LONG - 8) / 9;
    for (let b = 0; b < 9; b++) {
      s.box(4 + (b + 0.5) * bay, v + 0.3, y, [bay - 2.2, 0.5, 0.42], BENCH);
      for (let u = 4 + b * bay + 1.4; u < 4 + (b + 1) * bay - 1.4; u += 0.64) if (rng() < 0.62) people.push(s.p(u, v + 0.2, y + 0.1));
    }
  }
  const top = hi + ROWS.low + ROWS.count * ROWS.rise;
  s.box(middle, back + 0.4, lo - 0.5, [LONG - 8, 0.8, top - lo + 1.5], CONCRETE);
  // Walls that step down between the bays.
  for (let b = 0; b <= 9; b += 3) {
    const u = 4 + (b * (LONG - 8)) / 9;
    for (let k = 0; k < ROWS.count; k += 3) s.box(u, ROWS.from + (k + 1.5) * ROWS.deep, lo - 0.5, [0.7, 3 * ROWS.deep, hi - lo + ROWS.low + (k + 2) * ROWS.rise + 1.2], CONCRETE);
  }
  // The boxes for the guests of honour, and the roof over them that opens out to all sides.
  for (const du of [-9.6, 0, 9.6]) s.box(middle + du, 1.5, lo - 0.5, [7.6, 1, hi - lo + 2.4], '#eee8dc');
  const { half, flare, from, to, low, high } = CANOPY;
  const at = (side: number, end: number, up: 0 | 1): V3 =>
    s.p(middle + side * (half + up * flare), end < 0 ? from - up * flare * 0.7 : to + up * flare * 0.4, hi + (up ? high : low));
  const ring = (up: 0 | 1) => [at(-1, -1, up), at(1, -1, up), at(1, 1, up), at(-1, 1, up)] as const;
  const [under, over] = [ring(0), ring(1)];
  under.forEach((p, i) => {
    const j = (i + 1) % 4;
    const parts = i % 2 ? 7 : 16;
    // Ribs in the concrete.
    for (let k = 0; k < parts; k++) {
      const between = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      const [a, b] = [k / parts, (k + 1) / parts];
      s.faces.quad(between(p, under[j]!, a), between(p, under[j]!, b), between(over[i]!, over[j]!, b), between(over[i]!, over[j]!, a), k % 2 ? '#ddd3be' : '#e8dfcc');
    }
  });
  s.faces.quad(...under, SHADE);
  s.faces.quad(...over, '#cdc5b4');
  for (const u of [-10, 0, 10]) for (const v of [3, 10.5]) s.box(middle + u, v, hi, [0.42, 0.42, low], '#a89a80');
  // Its coat of arms, in the colours of the flag.
  for (const [du, colour] of [[-0.8, '#2b4fa0'], [0.8, '#c8342f']] as const) s.box(middle + du, from - flare * 0.4 - 0.75, hi + low + 1, [1.6, 0.3, 1.6], colour);
  // A smaller roof higher up, and two tall flagpoles.
  s.box(middle, 21, hi + low - 0.7, [11, 7, 0.7], CONCRETE, '#cdc5b4');
  for (const u of [-4.5, 4.5]) for (const v of [18.5, 23.5]) s.box(middle + u, v, hi, [0.3, 0.3, low - 0.7], '#a89a80');
  for (const u of [-1, 1]) {
    s.box(middle + u * 25, 1, lo, [0.16, 0.16, 15.5], '#f2f1ec');
    [[0, '#c8342f', 2.6], [0.8, '#f2f1ec', 2.6]].forEach(([up, colour, long]) => s.box(middle + u * 25 + 1.4, 1, hi + 13 + (up as number), [long as number, 0.06, 0.8], colour as string));
    s.box(middle + u * 25 + 0.55, 1, hi + 13.8, [0.9, 0.09, 0.8], '#2b4fa0');
  }
}

/** x, height above the ground, z. */
type Point = readonly [number, number, number];

/** A coaster: a tube with its two rails along a line through `points`, on posts. */
function coaster(faces: FlatBuilder, points: readonly Point[], heightAt: HeightAt, { closed = true, track, posts, every = 9, thick = 0.5 }: { closed?: boolean; track: string; posts: string; every?: number; thick?: number }): void {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, heightAt(x, z) + y, z)), closed, 'centripetal');
  const long = curve.getLength();
  const steps = Math.round(long / 2.6);
  // The way the cars' seats point: carried along, and drawn back upright where the track is nearly level.
  const up = new THREE.Vector3(0, 1, 0);
  const rings: { p: THREE.Vector3; t: THREE.Vector3; side: THREE.Vector3; up: THREE.Vector3 }[] = [];
  for (let i = 0; i <= steps; i++) {
    const [p, t] = [curve.getPointAt(i / steps), curve.getTangentAt(i / steps)];
    up.addScaledVector(t, -up.dot(t)).normalize();
    if (up.y > 0) up.lerp(new THREE.Vector3(0, 1, 0), 0.25 * (1 - Math.abs(t.y))).addScaledVector(t, -up.dot(t)).normalize();
    rings.push({ p, t, side: new THREE.Vector3().crossVectors(t, up).normalize(), up: up.clone() });
  }
  const at = ({ p, side, up: over }: (typeof rings)[number], u: number, v: number): V3 => [p.x + side.x * u + over.x * v, p.y + side.y * u + over.y * v, p.z + side.z * u + over.z * v];
  for (let i = 0; i < steps; i++) {
    const [a, b] = [rings[i]!, rings[i + 1]!];
    const strip = (u0: number, v0: number, u1: number, v1: number, colour: string) => faces.quad(at(a, u0, v0), at(b, u0, v0), at(b, u1, v1), at(a, u1, v1), colour);
    strip(-thick, 0, thick, 0, track);
    strip(-thick, 0, 0, -thick * 1.5, track);
    strip(0, -thick * 1.5, thick, 0, track);
  }
  let since = every;
  for (const { p, up: over } of rings) {
    since += long / steps;
    const ground = heightAt(p.x, p.z);
    if (since < every || over.y < 0.35 || p.y - ground < 1.2) continue;
    since = 0;
    const high = p.y - ground - thick;
    faces.box([p.x, ground - 0.5, p.z], 0.4, [0.42, high + 0.5, 0.42], posts);
    // The tall ones lean on a second leg.
    if (high > 13) faces.wall([p.x + 5, ground - 0.5, p.z + 3], [p.x, p.y - thick - 1.5, p.z], 0.4, 0.4, posts);
  }
}

/** Where each ride stands: x, z, and how far it reaches from there. Nothing grows there. */
export const RIDES: readonly [x: number, z: number, r: number][] = [
  [-186, -272, 24], [-196, -252, 20], [-242, -314, 26], [-220, -211, 15], [-250, -113, 23], [-276, -350, 17], [-152, -413, 10],
];

/** Fantasilandia: its coasters, its flume and its chairs on chains, each about where the map has it. */
function fantasilandia(faces: FlatBuilder, heightAt: HeightAt): void {
  // Raptor, which hangs under its rails: green posts and pale rails, as in a photo from the parade ground.
  coaster(faces, [
    [-176, 5, -240], [-181, 15, -257], [-187, 28, -278], [-190, 31, -288], [-197, 29, -295], [-205, 18, -290], [-207, 6, -276], [-203, 16, -262], [-195, 23, -254],
    [-187, 14, -262], [-183, 6, -276], [-176, 12, -290], [-167, 14, -286], [-168, 6, -272], [-178, 9, -262], [-196, 12, -270], [-212, 10, -262], [-212, 6, -246], [-198, 6, -238], [-184, 4, -234],
  ], heightAt, { track: PIPE, posts: '#2f6b4a', every: 8, thick: 0.7 });
  // Boomerang: up a slope backwards, over a knot and through a loop, up the slope beside it, and back.
  const loop = Array.from({ length: 9 }, (_, i): Point => {
    const a = (i / 8) * 2 * Math.PI;
    return [-246 - Math.sin(a) * 8, 3 + (1 - Math.cos(a)) * 8.5, -306 + (i / 8) * 4];
  });
  coaster(faces, [
    [-271, 34, -326], [-262, 21, -325], [-253, 8, -324], [-243, 2.5, -323], [-232, 9, -322], [-224, 18, -320], [-219, 20, -314], [-223, 17, -309], [-232, 7, -307], ...loop, [-256, 6, -301], [-264, 19, -300], [-272, 33, -299],
  ], heightAt, { closed: false, track: '#2f7fc4', posts: '#e8e6df', thick: 0.7 });
  // Wild Mouse: hairpins on a frame, lower and lower.
  const mouse: Point[] = [[-206, 3, -218], [-220, 8, -219], [-234, 12, -218]];
  for (let k = 0; k < 6; k++) {
    const [near, far] = k % 2 ? [-207, -233] : [-233, -207];
    mouse.push([near, 11.5 - k * 1.5, -216 + k * 2.2], [far, 11 - k * 1.5, -216 + k * 2.2]);
  }
  coaster(faces, [...mouse, [-204, 2.5, -205], [-203, 2.5, -212]], heightAt, { track: '#c9372f', posts: '#e7b93c', every: 6 });
  // The mine train, round and over its rocks.
  const rock = (x: number, z: number, r: number, h: number, colour: string) => turned(faces, x, z, heightAt(x, z) - 0.5, [[r, 0], [r * 0.82, h * 0.45], [r * 0.45, h * 0.85], [0, h]], 7, colour);
  rock(-254, -116, 9, 9, '#b0835c');
  rock(-243, -108, 7, 6, '#a27650');
  rock(-262, -106, 5, 4.5, '#bb9069');
  coaster(faces, [[-232, 2, -112], [-236, 5, -124], [-250, 9, -130], [-265, 7, -124], [-270, 4, -111], [-262, 7, -98], [-248, 8.5, -95], [-240, 4, -100], [-250, 10.5, -113], [-244, 5, -120], [-233, 3, -104]], heightAt, { track: '#7d4a2c', posts: '#8c6a48', every: 6 });
  // Tsunami: a slope into a pool.
  const g = heightAt(-276, -350);
  faces.box([-276, g - 0.5, -350], 0, [16, 1.2, 30], '#cfc6b4', '#4aa9cf');
  for (let k = 0; k < 8; k++) faces.box([-276, g + 0.5, -363 + k * 2], 0, [4, 12.5 - k * 1.6, 2], '#6f8f9a', '#58b4d8');
  // Chairs that swing out on chains.
  const [cx, cz] = [-152, -413];
  const foot = heightAt(cx, cz);
  turned(faces, cx, cz, foot - 0.5, [[1.2, 0], [0.8, 12]], 8, '#e9e5da');
  turned(faces, cx, cz, foot + 11, [[5.6, 0], [6, 1.2], [0, 3.6]], 12, '#d8413a');
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * 2 * Math.PI;
    const [ox, oz] = [cx + Math.cos(a) * 5.4, cz + Math.sin(a) * 5.4];
    const [ix, iz] = [cx + Math.cos(a) * 8.6, cz + Math.sin(a) * 8.6];
    faces.tri([ox, foot + 11, oz], [ix, foot + 5, iz], [ix + 0.12, foot + 5, iz + 0.12], '#8d9195');
    faces.box([ix, foot + 4.4, iz], a, [0.8, 0.8, 0.8], ['#f0bd1c', '#1f56a8', '#2f7d46'][k % 3]!);
  }
  // Pointed roofs of its stalls.
  for (const [x, z, r] of [[-168, -330, 6], [-200, -345, 7], [-215, -372, 5], [-182, -372, 5], [-236, -270, 6], [-250, -172, 6], [-226, -165, 5]] as const) {
    const y = heightAt(x, z);
    turned(faces, x, z, y - 0.5, [[r * 0.9, 0], [r * 0.9, 3.7]], 8, '#efe9dc');
    turned(faces, x, z, y + 3.1, [[r * 1.1, 0], [0, r * 0.75]], 8, ['#d8413a', '#e7b93c', '#2f7fc4', '#7a4fa3'][Math.floor(hash2(x, z) * 4)]!);
  }
}

/** The rides in one mesh, and the lakes in another. */
export function parque(pools: readonly number[][], heightAt: HeightAt): [solid: THREE.Mesh, water: THREE.Mesh] {
  const faces = new FlatBuilder();
  fantasilandia(faces, heightAt);
  const lakes = new FlatBuilder();
  for (const flat of pools) {
    const ring = ringOf(flat);
    // Each lies on the slope of the land, so that no bank sticks out.
    const at = (p: THREE.Vector2): V3 => [p.x, heightAt(p.x, p.y) + 0.12, p.y];
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(ring, [])) lakes.tri(at(ring[i!]!), at(ring[k!]!), at(ring[j!]!), '#4f8f9c');
  }
  const solid = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
  solid.name = 'Landmarks';
  solid.castShadow = true;
  const water = new THREE.Mesh(lakes.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, side: THREE.DoubleSide }));
  water.name = 'Pools';
  return [solid, water];
}

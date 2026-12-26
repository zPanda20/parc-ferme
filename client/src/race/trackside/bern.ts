/**
 * Bern's landmarks: the Minster, the clock tower, the Nydegg church, the parliament, the bridges over the Aare, the
 * Bear Pit beside turn 4 and the rose garden above the lap. Outlines and places are from the map (tracks/source/town.py)
 * and the heights of the towers are the published ones. Everything else is our own impression of the real ones.
 */
import * as THREE from 'three';
import { FlatBuilder, Site, type V3 } from './build';
import { block, middleOf, ringOf, turned, type HeightAt } from './landmarks';

/** How it is built, its width, the shares of its arches, and x, height and z of either end. */
export type Bridge = [kind: 'stone' | 'steel', width: number, arches: number[], ...ends: [number, number, number, number, number, number]];

const SANDSTONE = '#bfb596';
const SHADED = '#a69d82';
const TILES = '#8a5b48';
const OLD_TILES = '#7d6250';
const COPPER = '#74a08f';
const GLASS = '#56626a';
const GOLD = '#d9ab3c';
const GIRDER = '#76877f';
const DECK = '#7f7e7d';
const PARAPET = '#b4ae9d';
const FUR = '#5a3b26';

export function bern(faces: FlatBuilder, outlines: Record<string, number[][]>, bridges: readonly Bridge[], heightAt: HeightAt): void {
  minster(faces, heightAt);
  clockTower(faces, heightAt);
  nydegg(faces, heightAt);
  palace(faces, outlines.palace![0]!, heightAt);
  for (const it of bridges) bridge(faces, it, heightAt);
  bears(faces, heightAt);
  roses(faces, heightAt);
}

/** A steep roof with a gable at either end, over a rectangle. */
function gabled(site: Site, [u0, u1]: [number, number], [v0, v1]: [number, number], y: number, h: number, colour: string, wall: string): void {
  const v = (v0 + v1) / 2;
  const [a, b, c, d] = [site.p(u0, v0, y), site.p(u1, v0, y), site.p(u1, v1, y), site.p(u0, v1, y)];
  const [r, s] = [site.p(u0, v, y + h), site.p(u1, v, y + h)];
  site.faces.quad(b, a, r, s, colour);
  site.faces.quad(d, c, s, r, colour);
  site.faces.tri(a, d, r, wall);
  site.faces.tri(c, b, s, wall);
}

/** Tall windows along a wall that runs from u0 to u1 at `v`. */
function windows(site: Site, u0: number, u1: number, v: number, y0: number, y1: number, count: number): void {
  const step = (u1 - u0) / count;
  for (let i = 0; i < count; i++) {
    const u = u0 + (i + 0.5) * step;
    const [a, b] = [u - step * 0.24, u + step * 0.24];
    site.faces.quad(site.p(a, v, y0), site.p(b, v, y0), site.p(b, v, y1 - 1), site.p(a, v, y1 - 1), GLASS);
    site.faces.tri(site.p(a, v, y1 - 1), site.p(b, v, y1 - 1), site.p(u, v, y1 + 0.8), GLASS);
  }
}

/** Late Gothic, 88 m long, with a tower of 100 m at its western end. */
function minster(faces: FlatBuilder, heightAt: HeightAt): void {
  // From the west front to the choir, north side first.
  const site = new Site({ x: -730.9, z: 564, dirX: 0.997, dirZ: -0.084 }, faces, heightAt);
  const [WIDE, END] = [38, 78];
  const { lo, hi: y } = site.ground(0, END, 0, WIDE);
  const mid = WIDE / 2 + 1.5;
  const [south, north] = [mid + 14.5, mid - 14.5];
  const foot = lo - 1;
  // Aisles, and the nave above them.
  site.box(END / 2 + 6, mid, foot, [END - 24, 29, y + 12 - foot], SANDSTONE, OLD_TILES);
  site.box(END / 2 + 8, mid, y + 12, [END - 20, 12, 9], SANDSTONE);
  gabled(site, [16, END - 2], [mid - 6.6, mid + 6.6], y + 21, 10.5, OLD_TILES, SANDSTONE);
  // The choir ends in half an octagon.
  const [cx, cz] = site.at(END - 3, mid);
  turned(faces, cx, cz, foot, [[7.2, 0], [7.2, y + 21 - foot], [7.6, y + 21 - foot], [0, y + 31 - foot]], 8, SANDSTONE);
  for (const [v, out] of [[north, -1], [south, 1]] as const) {
    windows(site, 18, END - 9, v + out * 0.12, y + 2.5, y + 9.5, 9);
    windows(site, 18, END - 6, mid + out * 6.12, y + 14, y + 19, 9);
    for (let i = 0; i <= 9; i++) {
      const u = 18 + (i * (END - 27)) / 9;
      site.box(u, v + out, foot, [1.1, 2, y + 13 - foot], SHADED);
      turned(faces, ...site.at(u, v + out), y + 13, [[0.8, 0], [0, 4]], 4, SHADED);
      // Flying buttresses.
      site.beam([u, v, y + 13.5], [u, mid + out * 6, y + 18], 0.7, SHADED);
    }
  }
  // The tower: a square, an octagon and a spire.
  const at = 9;
  const tower = (wide: number, from: number, to: number, colour: string) => site.box(at, mid, y + from, [wide, wide, to - from], colour);
  tower(17, lo - 1 - y, 24, SANDSTONE);
  tower(17.6, 24, 25, SHADED);
  tower(15.5, 25, 46, SANDSTONE);
  tower(16.6, 46, 47.4, SHADED);
  for (const side of [-1, 1]) {
    windows(site, at - 6, at + 6, mid + side * 8.6, y + 9, y + 21, 2);
    windows(site, at - 6, at + 6, mid + side * 7.87, y + 28, y + 43, 2);
    // The same towards the west and the east.
    const across = new Site({ x: site.at(at + side * 7.87, mid - 6)[0], z: site.at(at + side * 7.87, mid - 6)[1], dirX: 0.084, dirZ: 0.997 }, faces, heightAt);
    windows(across, 0, 12, 0, y + 28, y + 43, 2);
    for (const other of [-1, 1]) {
      const [x, z] = site.at(at + side * 6.9, mid + other * 6.9);
      turned(faces, x, z, y + 47, [[1.3, 0], [1.3, 6], [0, 13]], 5, SHADED);
      // Buttresses up the corners.
      site.box(at + side * 8.6, mid + other * 8.6, foot, [2.4, 2.4, y + 34 - foot], SHADED);
      turned(faces, ...site.at(at + side * 8.6, mid + other * 8.6), y + 34, [[1.5, 0], [0, 6]], 4, SHADED);
    }
  }
  const [x, z] = site.at(at, mid);
  turned(faces, x, z, y + 47, [[6.7, 0], [6.5, 17], [7.3, 17], [7.3, 18.2], [5.4, 18.2], [2.4, 36], [0.5, 50], [0.9, 50.6], [0, 53.6]], 8, SANDSTONE);
  // Three portals in the west front.
  const front = new Site({ x: site.at(-0.1, mid - 12)[0], z: site.at(-0.1, mid - 12)[1], dirX: 0.084, dirZ: 0.997 }, faces, heightAt);
  windows(front, 0, 24, 0, y + 0.2, y + 8.5, 3);
}

/** The Zytglogge: a gate tower under a steep roof, with its great clocks towards both sides of the street. */
function clockTower(faces: FlatBuilder, heightAt: HeightAt): void {
  const site = new Site({ x: -981, z: 497, dirX: 1, dirZ: 0 }, faces, heightAt);
  const [LONG, WIDE] = [13, 11];
  const { lo, hi: y } = site.ground(0, LONG, 0, WIDE);
  site.box(LONG / 2, WIDE / 2, lo - 1, [LONG, WIDE, y + 25 - lo + 1], '#c9c0a4');
  site.box(LONG / 2, WIDE / 2, y + 25, [LONG + 1.2, WIDE + 1.2, 0.8], SHADED);
  const [x, z] = site.at(LONG / 2, WIDE / 2);
  const roof = (r: number, h: number): [number, number] => [r, h];
  // Four-sided: the corners of a turned thing are half a step from the axes.
  turned(faces, x, z, y + 25.8, [roof(9.6, 0), roof(6.4, 5), roof(2.6, 15.5), roof(2, 16)], 4, TILES);
  turned(faces, x, z, y + 41.5, [[1.7, 0], [1.7, 3.4], [2.3, 3.6], [0.4, 7.5], [0.3, 12.5], [0, 12.8]], 6, OLD_TILES);
  for (const [u, out] of [[-0.12, -1], [LONG + 0.12, 1]] as const) {
    const disc = (h: number, r: number, off: number, colour: string) => {
      for (let i = 0; i < 16; i++) {
        const rim = (k: number): V3 => site.p(u + out * off, WIDE / 2 + Math.cos((k / 8) * Math.PI) * r, y + h + Math.sin((k / 8) * Math.PI) * r);
        faces.tri(site.p(u + out * off, WIDE / 2, y + h), rim(i), rim(i + 1), colour);
      }
    };
    disc(17, 3.9, 0, GOLD);
    disc(17, 3.6, 0.05, '#2d3f5e');
    disc(17, 2.2, 0.1, '#b8493a');
    faces.quad(site.p(u, 3.6, y), site.p(u, 7.4, y), site.p(u, 7.4, y + 5.4), site.p(u, 3.6, y + 5.4), '#3a3a38');
    for (const [a, h, l] of [[0.6, 0.35, 3], [2.5, 0.35, 2.1]] as const) {
      const tip = site.p(u + out * 0.16, WIDE / 2 + Math.sin(a) * l, y + 17 + Math.cos(a) * l);
      faces.tri(tip, site.p(u + out * 0.16, WIDE / 2 - Math.cos(a) * h, y + 17 + Math.sin(a) * h), site.p(u + out * 0.16, WIDE / 2 + Math.cos(a) * h, y + 17 - Math.sin(a) * h), GOLD);
    }
  }
}

/** The Nydegg church, above the bridges on the tip of the old town. */
function nydegg(faces: FlatBuilder, heightAt: HeightAt): void {
  const site = new Site({ x: -233.5, z: 405.5, dirX: -0.768, dirZ: 0.64 }, faces, heightAt);
  const { lo, hi: y } = site.ground(0, 27, 0, 14);
  const [from, high] = [lo - 1, y - lo + 1];
  site.box(12, 7, from, [24, 14, high + 9.5], '#cbc3aa');
  gabled(site, [0, 24], [-0.5, 14.5], y + 9.5, 9, TILES, '#cbc3aa');
  const [cx, cz] = site.at(24, 7);
  turned(faces, cx, cz, from, [[6, 0], [6, high + 9.5], [0, high + 17]], 8, '#c2baa0');
  for (const v of [-0.12, 14.12]) windows(site, 2, 22, v, y + 2.5, y + 7.5, 5);
  site.box(-2.5, 7, from, [7, 7, high + 23], '#cbc3aa');
  site.box(-2.5, 7, y + 23, [7.7, 7.7, 0.6], SHADED);
  windows(site, -5, 0, 3.4, y + 16, y + 20.5, 2);
  windows(site, -5, 0, 10.6, y + 16, y + 20.5, 2);
  const [x, z] = site.at(-2.5, 7);
  turned(faces, x, z, y + 23.6, [[5.2, 0], [2.4, 7], [0.3, 21], [0, 22]], 8, TILES);
}

/** The parliament: 64 m to the top of its green dome. */
function palace(faces: FlatBuilder, outline: readonly number[], heightAt: HeightAt): void {
  const ring = ringOf(outline);
  const heights = ring.map((p) => heightAt(p.x, p.y));
  const [foot, y] = [Math.min(...heights) - 0.5, Math.max(...heights)];
  block(faces, ring, foot, y + 22, '#b9b79f', '#7f8f86');
  const { x, y: z } = middleOf(ring);
  turned(faces, x, z, y + 22, [[15, 0], [15, 11]], 4, '#b9b79f');
  turned(faces, x, z, y + 33, [[11, 0], [11, 5], [10.6, 5], [9, 13], [5.5, 19], [2, 22]], 12, COPPER);
  turned(faces, x, z, y + 55, [[1.8, 0], [1.8, 4], [2.4, 4], [0, 9]], 8, GOLD);
  for (const dx of [-26, 26]) turned(faces, x + dx, z + 18, y + 22, [[5, 0], [5, 9], [4.4, 12], [2, 15.5], [0, 20]], 8, COPPER);
}

/** A straight bridge on arches: walls of stone down to them, or uprights on ribs of steel. */
function bridge(faces: FlatBuilder, [kind, wide, arches, x0, y0, z0, x1, y1, z1]: Bridge, heightAt: HeightAt): void {
  const long = Math.hypot(x1 - x0, z1 - z0);
  const [dx, dz] = [(x1 - x0) / long, (z1 - z0) / long];
  /** At `s` metres along, `off` metres to the side. */
  const at = (s: number, off: number, y: number): V3 => [x0 + dx * s - dz * off, y, z0 + dz * s + dx * off];
  const deck = (s: number) => THREE.MathUtils.lerp(y0, y1, s / long) + 0.3;
  const half = wide / 2;
  const [SLAB, STEP, ARCH] = [1.1, 12, 12];
  const stone = kind === 'stone';
  const wall = stone ? SANDSTONE : GIRDER;
  let water = Infinity;
  for (let s = 0; s <= long; s += 5) water = Math.min(water, heightAt(at(s, 0, 0)[0], at(s, 0, 0)[2]));

  // The road goes on a little way into the ground at either end.
  const n = Math.ceil((long + 6) / STEP);
  for (let i = 0; i < n; i++) {
    const [a, b] = [-3 + ((long + 6) * i) / n, -3 + ((long + 6) * (i + 1)) / n];
    const [ya, yb] = [deck(a), deck(b)];
    faces.quad(at(a, half, ya), at(b, half, yb), at(b, -half, yb), at(a, -half, ya), DECK);
    faces.quad(at(a, -half, ya - SLAB), at(b, -half, yb - SLAB), at(b, half, yb - SLAB), at(a, half, ya - SLAB), SHADED);
    for (const side of [-1, 1]) {
      const [o, e] = [side * (half + 0.4), side * half];
      faces.quad(at(a, o, ya - SLAB), at(b, o, yb - SLAB), at(b, o, yb + 1), at(a, o, ya + 1), stone ? PARAPET : GIRDER);
      faces.quad(at(a, e, ya), at(b, e, yb), at(b, e, yb + 1), at(a, e, ya + 1), stone ? PARAPET : GIRDER);
      faces.quad(at(a, e, ya + 1), at(b, e, yb + 1), at(b, o, yb + 1), at(a, o, ya + 1), PARAPET);
    }
  }

  const total = arches.reduce((sum, share) => sum + share, 0);
  const PIER = stone ? 3.2 : 2.6;
  let from = 0;
  arches.forEach((share, k) => {
    const to = from + (long * share) / total;
    const [a, b] = [from + PIER / 2, to - PIER / 2];
    const [middle, r] = [(a + b) / 2, (b - a) / 2];
    const crown = deck(middle) - SLAB - 0.7;
    const rise = Math.min(crown - water - 1.5, stone ? r : r * 0.62);
    const under = (i: number): [s: number, y: number] => {
      const turn = Math.PI * (1 - i / ARCH);
      return [middle + Math.cos(turn) * r, crown - rise + Math.sin(turn) * rise];
    };
    for (let i = 0; i < ARCH; i++) {
      const [[s, y], [t, u]] = [under(i), under(i + 1)];
      const top = (v: number, low: number) => (stone ? deck(v) - SLAB : low + 1.5);
      faces.quad(at(s, -half, y), at(t, -half, u), at(t, half, u), at(s, half, y), SHADED);
      for (const side of [-1, 1]) {
        faces.quad(at(s, side * half, y), at(t, side * half, u), at(t, side * half, top(t, u)), at(s, side * half, top(s, y)), wall);
        if (!stone && i > 0) faces.wall(at(s, side * (half - 0.4), y + 1), at(s + 0.01, side * (half - 0.4), y + 1), Math.max(0.1, deck(s) - SLAB - y - 1), 0.7, GIRDER);
        if (!stone && i > 0) faces.quad(at(s - 0.35, side * half, y + 1), at(s + 0.35, side * half, y + 1), at(s + 0.35, side * half, deck(s) - SLAB), at(s - 0.35, side * half, deck(s) - SLAB), GIRDER);
      }
      if (!stone) faces.quad(at(s, -half, y + 1.5), at(t, -half, u + 1.5), at(t, half, u + 1.5), at(s, half, y + 1.5), GIRDER);
    }
    if (k > 0) {
      const [x, , z] = at(from, 0, 0);
      const foot = Math.min(water, heightAt(x, z)) - 2;
      faces.box([x, foot, z], Math.atan2(dx, dz), [wide + (stone ? 1.2 : 0), deck(from) - SLAB - foot, PIER], SANDSTONE);
    }
    from = to;
  });
}

/** The pit's two round parts, as in tracks/source/land.py, which dug them. */
const PIT = [[-74, 490, 16], [-79, 511, 8]] as const;

/** The rose beds: the middle of the garden, half its length and width, and the way it runs. */
const ROSES = { x: -48, z: 56, long: 42, wide: 22, dirX: 0.51, dirZ: 0.86 };

/** Outlines of what isn't a building, but still no place for a stand. */
export function gardens(): number[][] {
  const { x, z, long, wide, dirX, dirZ } = ROSES;
  const corner = (u: number, v: number) => [x + dirX * u - dirZ * v, z + dirZ * u + dirX * v];
  return [
    [corner(-long, -wide), corner(long, -wide), corner(long, wide), corner(-long, wide)].flat(),
    ...PIT.map(([px, pz, r]) => Array.from({ length: 12 }, (_, i) => [px + Math.cos((i / 6) * Math.PI) * (r + 1), pz + Math.sin((i / 6) * Math.PI) * (r + 1)]).flat()),
  ];
}

function bears(faces: FlatBuilder, heightAt: HeightAt): void {
  // A wall to lean on, all around.
  PIT.forEach(([x, z, r], k) => {
    const [ox, oz, other] = PIT[1 - k]!;
    const sides = Math.round(r * 2);
    for (let i = 0; i < sides; i++) {
      const rim = (n: number, out: number): V3 => {
        const a = (n / sides) * Math.PI * 2;
        const [px, pz] = [x + Math.cos(a) * (r + out), z + Math.sin(a) * (r + out)];
        return [px, heightAt(px, pz), pz];
      };
      const [a, b] = [rim(i, 0.7), rim(i + 1, 0.7)];
      if ([a, b].some(([px, , pz]) => Math.hypot(px - ox, pz - oz) < other + 0.7)) continue;
      const y = Math.min(rim(i, 1.6)[1], rim(i + 1, 1.6)[1]);
      faces.wall([a[0], y - 0.4, a[2]], [b[0], y - 0.4, b[2]], 1.6, 0.7, PARAPET);
    }
  });
  // Something to climb on, rocks and a bath.
  const ground = (x: number, z: number) => heightAt(x, z);
  const tree = ground(-70, 488);
  faces.wall([-70, tree, 488], [-69.6, tree, 488], 7, 0.5, '#7a6248');
  faces.wall([-70, tree + 3.2, 488], [-67, tree + 4.6, 490], 0.35, 0.35, '#7a6248');
  faces.wall([-70, tree + 4.6, 488], [-72.6, tree + 6, 486], 0.35, 0.35, '#7a6248');
  for (const [x, z, r] of [[-80, 484, 2.2], [-77.5, 481.5, 1.5], [-66, 497, 1.8]] as const) turned(faces, x, z, ground(x, z) - 0.3, [[r, 0], [r * 0.8, r * 0.6], [0, r * 0.8]], 5, '#9a968a');
  turned(faces, -80, 494, ground(-80, 494), [[3.4, 0], [3.4, 0.3], [2.9, 0.3]], 9, PARAPET);
  turned(faces, -80, 494, ground(-80, 494) + 0.2, [[2.9, 0], [0, 0.01]], 9, '#5d9b94');
  // Two in the pit, and the others in the park on the bank below, where they live today.
  for (const [x, z, yaw] of [[-68, 482, 2.4], [-74, 499, 0.5], [-111, 520, 1.2], [-106, 556, 4], [-114, 570, 0.2]] as const) bear(faces, x, ground(x, z), z, yaw);
}

/** Bern's animal, 2 m long, walking. */
function bear(faces: FlatBuilder, x: number, y: number, z: number, yaw: number): void {
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  const at = (across: number, along: number, up: number): V3 => [x + c * across + s * along, y + up, z - s * across + c * along];
  for (const [across, along] of [[-0.32, 0.6], [0.32, 0.45], [-0.32, -0.7], [0.32, -0.55]] as const) faces.box(at(across, along, -0.2), yaw, [0.3, 0.8, 0.34], '#4a301f');
  faces.box(at(0, -0.05, 0.5), yaw, [1, 0.8, 1.9], FUR);
  faces.box(at(0, 0.4, 1.1), yaw, [0.8, 0.35, 0.8], FUR);
  faces.box(at(0, 1.2, 0.75), yaw, [0.6, 0.55, 0.6], '#6b4830');
  faces.box(at(0, 1.6, 0.75), yaw, [0.3, 0.28, 0.35], '#8a6546');
}

/** Beds of roses in rows on the terrace above Aargauerstalden, around a pond. */
function roses(faces: FlatBuilder, heightAt: HeightAt): void {
  const { dirX, dirZ, long, wide } = ROSES;
  const site = new Site({ x: ROSES.x - dirX * long + dirZ * wide, z: ROSES.z - dirZ * long - dirX * wide, dirX, dirZ }, faces, heightAt);
  const BLOOMS = ['#c8324a', '#e07a93', '#f0d9dc', '#e2a63f', '#a92740', '#f2ece2'];
  for (let i = 0; i < 7; i++)
    for (let j = 0; j < 5; j++) {
      const [u, v] = [6 + i * 12, 4 + j * 9];
      if (i === 3 && j > 0 && j < 4) continue;
      const y = site.g(u, v) - 0.2;
      site.box(u, v, y, [9, 4.4, 0.75], '#4f6b36', '#5d7a3f');
      for (let k = 0; k < 4; k++) site.box(u - 3.2 + k * 2.15, v, y + 0.7, [1.5, 3.6, 0.35], BLOOMS[(i * 2 + j + (k % 2) * 3) % BLOOMS.length]!);
    }
  const [x, z] = site.at(42, 22);
  const y = heightAt(x, z);
  turned(faces, x, z, y - 0.3, [[8, 0], [8, 0.8], [7.3, 0.8]], 14, PARAPET);
  turned(faces, x, z, y + 0.2, [[7.4, 0], [0, 0.01]], 14, '#6fb0b5');
  turned(faces, x, z, y, [[0.9, 0], [0.5, 1.6], [1.6, 2], [0, 2.1]], 8, PARAPET);
}

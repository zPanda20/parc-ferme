/**
 * What makes the streets around the circuit Paris: Les Invalides with its golden dome, courtyards and dry moat, the Seine with the
 * Pont Alexandre III, the glass roof of the Grand Palais, and the Eiffel Tower over the roofs to the west. Outlines and heights are the
 * national map and laser survey (tracks/source/paris.py), and the well-known heights of the tower (330 m) and the dome (107 m).
 * How many columns, windows and ribs there are, and all colours, are by eye.
 */
import * as THREE from 'three';
import { FlatBuilder, type V3 } from './build';
import type { CityMap, Paints } from './city';
import { block, ringOf, turned, type HeightAt, type Ring } from './landmarks';

/** What tracks/source/paris.py measures. */
export interface ParisMap {
  /** Heights of the gutters and the ridges (m), and how far apart they are; the outline and the yards; and the flat top along the ridges. */
  palaces: { gutter: number; ridge: number; deep: number; walls: number[][]; top: number[][] }[];
  landmarks: Record<'nave' | 'church' | 'dome' | 'grand palais', number[]>;
  moat: number[][];
  river: number[];
  lawns: number[][][];
}

const pair = (a: string, b: string) => [new THREE.Color(a), new THREE.Color(b)] as const;
/** The ground: grey paving, and pale gravel in the parks. The lawns lie on top of it. */
export const PAVING = { plain: '#a19e97', covers: [pair('#a9a69e', '#b2aea5'), pair('#c9bc9c', '#d1c5a7'), pair('#c9bc9c', '#d1c5a7')] };

/** Haussmann's streets: cream limestone, tall narrow windows and zinc roofs. */
export const LIMESTONE: Paints = {
  walls: ['#e6dbc3', '#ded1b6', '#ebe2ce', '#d9ccb2', '#e3d6bd', '#e8dfcc'],
  roofs: ['#818a92', '#8b939a', '#77818a', '#90979c'],
  tiles: ['#7c8894', '#8b949b', '#76818c'],
  houses: 9,
  shops: ['#c9bda4', '#b9ac94', '#8f8a80'],
  windows: [2.9, 1.7],
  courts: '#a9a69e',
};

const STONE = '#e6d9bd';
const PALE = '#efe6d2';
const SHADE = '#cdbf9f';
const JOINT = '#d9ccb0';
const SLATE = '#5d6875';
const RIDGE = '#74808c';
const LEAD = '#8d959b';
const DARK = '#4a545c';
const GOLD = '#e8b63a';
const OLD_GOLD = '#c4932c';
const BRONZE = '#5f7d6e';
const IRON = '#2c3034';
const YEW = '#36502f';
const TOWER = '#8b735a';
const WATER = '#5f7f7a';
const LAWN = [new THREE.Color('#71904a'), new THREE.Color('#7f9c53')] as const;
const BANK = new THREE.Color('#7d9152');

/** The middle of the dome, and the way the axis of Les Invalides runs, from the river to the south. */
const DOME = { x: -64.2, z: 398.3 };
const SOUTH = [-0.0697, 0.9976] as const;
const YAW = Math.atan2(-SOUTH[0], -SOUTH[1]) + Math.PI;
/** A place `south` metres down the axis from the middle of the dome and `east` metres beside it. */
const on = (east: number, south: number): [x: number, z: number] => [DOME.x - east * -SOUTH[1] + south * SOUTH[0], DOME.z - east * SOUTH[0] + south * SOUTH[1]];

/** How deep the moat and the bed of the Seine are (m), and how far below its quays the water lies. */
const MOAT = 2.6;
const BED = 9;
const WATER_LEVEL = 6.5;
/** The bed starts this far from the edge of the water, where the coarse triangles of the ground can't reach the quays any more (m). */
const SHALLOWS = 14;

/** Metres from the edge of an outline to a place inside it, or 0 outside. */
function depthIn(rings: readonly number[][]): (x: number, z: number) => number {
  const boxes = rings.map((ring) => {
    const [xs, zs] = [0, 1].map((k) => ring.filter((_, i) => i % 2 === k)) as [number[], number[]];
    return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] as const;
  });
  return (x, z) => {
    let most = 0;
    rings.forEach((ring, n) => {
      const [x0, z0, x1, z1] = boxes[n]!;
      if (x < x0 || x > x1 || z < z0 || z > z1) return;
      let [inside, near] = [false, Infinity];
      for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
        const [ax, az, bx, bz] = [ring[i]!, ring[i + 1]!, ring[j]!, ring[j + 1]!];
        if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
        const t = THREE.MathUtils.clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1), 0, 1);
        near = Math.min(near, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t));
      }
      if (inside) most = Math.max(most, near);
    });
    return most;
  };
}

/** The moat and the river in the ground. */
export function digging({ moat, river }: ParisMap) {
  const [ditch, water] = [depthIn(moat), depthIn([river])];
  return {
    /** How far the ground lies below the streets (m). */
    down: (x: number, z: number) => Math.max(Math.min(1, ditch(x, z) / 3) * MOAT, water(x, z) > SHALLOWS ? BED : 0),
    /** Is a square of the ground, `half` metres to each side, near the moat? */
    beside: (x: number, z: number, half: number) => [-1, -0.33, 0.33, 1].some((u) => [-1, -0.33, 0.33, 1].some((v) => ditch(x + u * half, z + v * half) > 0)),
    grass: (x: number, z: number) => ditch(x, z) > 0,
    bank: BANK,
  };
}

/** Triangles over an outline with holes. `height` gives that of each corner, counted through all rings. */
function sheet(faces: FlatBuilder, rings: readonly Ring[], height: (at: THREE.Vector2, k: number) => number, colour: THREE.ColorRepresentation): void {
  const [ring, ...holes] = rings;
  const all = rings.flat();
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape([...ring!], holes.map((h) => [...h]))) {
    const p = (n: number): V3 => [all[n]!.x, height(all[n]!, n), all[n]!.y];
    const [a, b, c] = [p(i!), p(j!), p(k!)];
    // Facing up, whichever way the outline runs.
    const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0;
    faces.tri(a, up ? b : c, up ? c : b, colour);
  }
}

const levels = (ring: Ring, heightAt: HeightAt) => {
  const grounds = ring.map(({ x, y }) => heightAt(x, y));
  return { low: Math.min(...grounds) - 1, base: Math.max(...grounds) };
};

type Along = (u: number, y: number, out?: number) => V3;
/** Calls `draw` for each side of an outline: a point `u` metres along it and `out` metres in front of it, and how long it is. */
function sides(ring: Ring, draw: (at: Along, long: number, yaw: number) => void, outside = true): void {
  const way = (THREE.ShapeUtils.area(ring) > 0) === outside ? 1 : -1;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]!;
    const long = p.distanceTo(q);
    if (long < 0.5) return;
    const [wx, wz] = [(q.x - p.x) / long, (q.y - p.y) / long];
    draw((u, y, out = 0) => [p.x + wx * u + wz * out * way, y, p.y + wz * u - wx * out * way], long, Math.atan2(wx, wz));
  });
}

/** Rows of panes: metres above `base` and height of each. */
function windows(faces: FlatBuilder, ring: Ring, base: number, rows: readonly [y: number, high: number][], every: number, wide: number, outside = true): void {
  sides(ring, (at, long) => {
    const bays = Math.floor(long / every);
    for (let k = 0; k < bays; k++)
      for (const [y, high] of rows) {
        const [a, b] = [((k + 0.5) / bays) * long - wide / 2, ((k + 0.5) / bays) * long + wide / 2];
        faces.quad(at(a, base + y, 0.08), at(a, base + y + high, 0.08), at(b, base + y + high, 0.08), at(b, base + y, 0.08), DARK);
      }
  }, outside);
}

/** The wings of Les Invalides around their courtyards, under steep slate roofs with dormers. */
function wings(faces: FlatBuilder, { gutter, ridge, deep, walls, top: ridges }: ParisMap['palaces'][number], heightAt: HeightAt): void {
  const rings = walls.map(ringOf);
  const { low, base } = levels(rings[0]!, heightAt);
  const royal = gutter > 10;
  const [eaves, top] = [base + gutter, base + ridge];
  const yard = Math.max(...rings.slice(1).map((r) => Math.abs(THREE.ShapeUtils.area(r))), 0);
  rings.forEach((ring, k) => {
    block(faces, ring, low, eaves, STONE, null);
    const court = k > 0 && royal && Math.abs(THREE.ShapeUtils.area(ring)) === yard;
    // Two floors of arcades run round the Cour d'honneur.
    if (court) windows(faces, ring, base, [[0.2, 5], [6.6, 4.6]], 4.6, 2.9, false);
    else windows(faces, ring, base, royal ? [[0.9, 2.2], [4.2, 2.4], [7.4, 2], [10.2, 1.8]] : [[0.9, 2.1], [4.3, 2.1]], 4.6, 1.5, k === 0);
    sides(ring, (at, long, yaw) => {
      faces.wall(at(0, eaves - 0.7, 0.1), at(long, eaves - 0.7, 0.1), 0.8, 0.7, PALE);
      if (!royal) return;
      const bays = Math.floor(long / 9.2);
      for (let i = 0; i < bays; i++) {
        const u = ((i + 0.5) / bays) * long;
        faces.box(at(u, eaves + 0.4, -1.3), yaw, [2.6, 3, 1.9], PALE, SLATE);
        faces.quad(at(u - 0.6, eaves + 0.9, 0.1), at(u - 0.6, eaves + 2.8, 0.1), at(u + 0.6, eaves + 2.8, 0.1), at(u + 0.6, eaves + 0.9, 0.1), DARK);
      }
    }, k === 0);
  });
  sheet(faces, ridges.map(ringOf), () => top, RIDGE);
  rings.forEach((ring, k) => {
    const way = (THREE.ShapeUtils.area(ring) > 0) === (k === 0) ? 1 : -1;
    const inner = ring.map((p, i) => {
      const [a, b] = [ring[(i + ring.length - 1) % ring.length]!, ring[(i + 1) % ring.length]!];
      const [m, n] = [p.clone().sub(a).normalize(), b.clone().sub(p).normalize()].map((d) => new THREE.Vector2(-d.y * way, d.x * way));
      return m!.clone().add(n!).multiplyScalar(deep / Math.max(0.4, 1 + m!.dot(n!))).add(p);
    });
    // Each side is a plane of its own: where the wall steps back and forth they run into each other.
    ring.forEach((p, i) => {
      const n = (i + 1) % ring.length;
      const [q, r, s] = [ring[n]!, inner[n]!, inner[i]!];
      faces.quad([p.x, eaves, p.y], [q.x, eaves, q.y], [r.x, top, r.y], [s.x, top, s.y], SLATE);
    });
  });
}

/** The middle of the north front: Louis XIV's great arch over the door, between pilasters. */
function portal(faces: FlatBuilder, heightAt: HeightAt): void {
  const [x, z] = on(0, -226.5);
  const base = heightAt(x, z);
  const p = (east: number, y: number, out: number): V3 => {
    const [px, pz] = on(east, -233.5 - out);
    return [px, base + y, pz];
  };
  faces.box([x, base - 1, z], YAW, [25, 18.6, 13], STONE, RIDGE);
  const N = 12;
  const arc = (i: number, r: number, out: number) => p(Math.cos((i / N) * Math.PI) * r, 16.6 + Math.sin((i / N) * Math.PI) * r * 0.95, out);
  for (let i = 0; i < N; i++) {
    faces.quad(arc(i, 11, 0.7), arc(i, 8.6, 0.7), arc(i + 1, 8.6, 0.7), arc(i + 1, 11, 0.7), PALE);
    faces.quad(arc(i, 11, 0.7), arc(i + 1, 11, 0.7), arc(i + 1, 11, -12), arc(i, 11, -12), SLATE);
    faces.tri(p(0, 16.6, 0.2), arc(i, 8.6, 0.2), arc(i + 1, 8.6, 0.2), JOINT);
    faces.tri(p(0, 16.6, -12), arc(i, 11, -12), arc(i + 1, 11, -12), STONE);
  }
  // The king on his horse, and the door.
  faces.box(p(0, 16.8, 0.6), YAW, [3.4, 3.6, 0.8], SHADE);
  faces.box(p(0, 20.2, 0.6), YAW, [1.1, 2.6, 0.8], SHADE);
  faces.quad(p(-2.8, 0, 0.12), p(-2.8, 8.5, 0.12), p(2.8, 8.5, 0.12), p(2.8, 0, 0.12), DARK);
  for (const e of [-11, -7.6, -4.4, 4.4, 7.6, 11]) faces.box(p(e, 0, 0.3), YAW, [1.3, 16.4, 1], PALE);
}

/** Saint-Louis-des-Invalides: a long nave with aisles, from the Cour d'honneur to the dome. */
function nave(faces: FlatBuilder, outline: Ring, heightAt: HeightAt): void {
  const { low, base } = levels(outline, heightAt);
  block(faces, outline, low, base + 15.5, STONE, LEAD);
  const [from, to] = [-98, -36];
  const [x, z] = on(0, (from + to) / 2);
  faces.box([x, base + 15, z], YAW, [17, 10, to - from], STONE);
  const p = (east: number, south: number, up: number): V3 => {
    const [px, pz] = on(east, south);
    return [px, base + up, pz];
  };
  for (const e of [-9.2, 9.2]) {
    faces.quad(p(e, from, 24.7), p(0, from, 34.6), p(0, to, 34.6), p(e, to, 24.7), SLATE);
    for (let s = from + 5; s < to - 3; s += 7) {
      faces.quad(p(Math.sign(e) * 8.6, s, 17.5), p(Math.sign(e) * 8.6, s, 23), p(Math.sign(e) * 8.6, s + 3, 23), p(Math.sign(e) * 8.6, s + 3, 17.5), DARK);
    }
  }
  for (const s of [from, to]) faces.tri(p(-9.2, s, 24.7), p(0, s, 34.6), p(9.2, s, 24.7), STONE);
}

/** The Dôme des Invalides: a square church under a drum with columns, and Napoleon's golden dome, 107 m to the tip of its spire. */
function dome(faces: FlatBuilder, gold: FlatBuilder, outline: Ring, heightAt: HeightAt): void {
  const { x, z } = DOME;
  const { low, base } = levels(outline, heightAt);
  const p = (east: number, south: number, up: number): V3 => {
    const [px, pz] = on(east, south);
    return [px, base + up, pz];
  };
  // Two storeys with a cornice over each.
  block(faces, outline, low, base + 28.3, STONE, LEAD);
  sides(outline, (at, long) => {
    for (const [y, high, out] of [[13.2, 1.3, 1], [26.2, 2.2, 1.2]] as const) faces.wall(at(-out / 2, base + y, 0.2), at(long + out / 2, base + y, 0.2), high, out, PALE);
  });
  windows(faces, outline, base, [[3, 6.4], [16.6, 6]], 7, 2.6);
  // The south front: columns in two rows, with a pediment over the middle ones.
  for (const [floor, east] of [[0, 14], [14.5, 10]] as const)
    for (const e of [-1, -0.62, -0.27, 0.27, 0.62, 1]) turned(faces, ...on(e * east, 35.2), base + floor, [[0.85, 0], [0.75, 11.8]], 8, PALE);
  faces.box(p(0, 34.4, 12), YAW, [31, 2.4, 4], PALE);
  faces.box(p(0, 34.4, 26.2), YAW, [23, 2.4, 4], PALE);
  faces.box(p(0, 35, -1), YAW, [34, 1.6, 7], SHADE);
  for (const s of [32.4, 36.3]) faces.tri(p(-11.6, s, 28.6), p(0, s, 34.6), p(11.6, s, 28.6), PALE);
  for (const e of [-11.6, 11.6]) faces.quad(p(e, 36.3, 28.6), p(0, 36.3, 34.6), p(0, 20, 34.6), p(e, 20, 28.6), LEAD);
  faces.quad(p(-1.9, 33.9, 0), p(-1.9, 33.9, 8.5), p(1.9, 33.9, 8.5), p(1.9, 33.9, 0), DARK);

  const round = (count: number, r: number, turn: number, draw: (at: V3, yaw: number) => void) => {
    for (let i = 0; i < count; i++) {
      const a = ((i + turn) / count) * Math.PI * 2;
      draw([x + Math.cos(a) * r, 0, z + Math.sin(a) * r], -a + Math.PI / 2);
    }
  };
  // The drum: pairs of columns all round with tall windows between, then an attic with round-headed ones.
  turned(faces, x, z, base, [[19, 28], [19, 30.4], [15.6, 30.4], [15.6, 43], [18.6, 43], [18.9, 45.2], [16.4, 45.2], [16.4, 46.6], [14.6, 46.6], [14.6, 53], [15.8, 53], [15.8, 54.3], [14.2, 54.3]], 36, STONE);
  round(12, 15.75, 0.5, ([px, , pz], yaw) => faces.box([px, base + 32, pz], yaw, [2.7, 8.6, 0.4], DARK));
  for (const turn of [0.13, 0.87]) round(12, 17.4, turn, ([px, , pz], yaw) => faces.box([px, base + 30.4, pz], yaw, [1.15, 12.6, 1.15], PALE));
  round(12, 14.7, 0.5, ([px, , pz], yaw) => faces.box([px, base + 47.4, pz], yaw, [2.3, 4.6, 0.4], DARK));
  round(12, 15.4, 0, ([px, , pz], yaw) => faces.box([px, base + 45.2, pz], yaw, [1.5, 7.8, 2], PALE));

  // Twelve gilded ribs, and gilded trophies on the lead between them.
  const shell: [r: number, y: number][] = [[14.2, 54.3], [14, 56.4], [13.4, 58.9], [12.3, 61.6], [10.6, 64.4], [8.5, 67], [6, 69.1], [4.3, 70]];
  const SIDES = 48;
  const at = (k: number, i: number, out: number): V3 => {
    const [r, y] = shell[k]!;
    const a = ((i - 0.5) / SIDES) * Math.PI * 2;
    return [x + Math.cos(a) * (r + out), base + y, z + Math.sin(a) * (r + out)];
  };
  for (let k = 0; k + 1 < shell.length; k++)
    for (let i = 0; i < SIDES; i++) {
      const rib = i % 4 === 0;
      const plain = !rib && (k === 0 || (k === 6 && i % 4 !== 2));
      const out = rib ? 0.3 : 0;
      (plain ? faces : gold).quad(at(k, i, out), at(k + 1, i, out), at(k + 1, i + 1, out), at(k, i + 1, out), plain ? LEAD : rib ? GOLD : i % 4 === 2 ? '#d9a531' : OLD_GOLD);
    }
  turned(gold, x, z, base, [[4.6, 70], [4.6, 71.2], [2.6, 71.2], [2.6, 78.6], [3.9, 78.6], [3.9, 79.6], [2.5, 81.4], [1.9, 84.4], [1.5, 85.4], [0.35, 103], [0, 104.2]], 12, GOLD);
  round(8, 3.4, 0, ([px, , pz], yaw) => gold.box([px, base + 71.2, pz], yaw, [0.7, 7.4, 0.7], OLD_GOLD));
  round(4, 2.66, 0.5, ([px, , pz], yaw) => faces.box([px, base + 71.8, pz], yaw, [1.7, 5.6, 0.3], DARK));
  gold.box([x, base + 103.6, z], YAW, [0.3, 3.4, 0.3], GOLD);
  gold.box([x, base + 105.3, z], YAW, [1.7, 0.3, 0.3], GOLD);
}

/** The dry moat's walls, the gates and their guardhouses, the old cannons behind the moat, and clipped yews along the lawns. */
function forecourt(faces: FlatBuilder, gold: FlatBuilder, { moat, lawns }: ParisMap, heightAt: HeightAt): void {
  for (const ring of moat.map(ringOf))
    sides(ring, (at, long) => {
      const steps = Math.ceil(long / 12);
      for (let k = 0; k < steps; k++) {
        const [a, b] = [at((k / steps) * long, 0), at(((k + 1) / steps) * long, 0)];
        const y = Math.max(heightAt(a[0], a[2]), heightAt(b[0], b[2])) + 0.8;
        faces.wall([a[0], y - MOAT - 1.6, a[2]], [b[0], y - MOAT - 1.6, b[2]], MOAT + 1.6, 0.7, SHADE);
        faces.wall([a[0], y, a[2]], [b[0], y, b[2]], 0.18, 1, PALE);
      }
    });
  const house = (east: number, south: number) => {
    const [x, z] = on(east, south);
    const y = heightAt(x, z);
    faces.box([x, y - 1, z], YAW, [5.6, 6, 5.6], STONE);
    faces.box([x, y + 5, z], YAW, [6.2, 0.5, 6.2], PALE);
    const corner = (k: number): V3 => {
      const [cx, cz] = on(east + (k === 1 || k === 2 ? 3 : -3), south + (k > 1 ? 3 : -3));
      return [cx, y + 5.5, cz];
    };
    for (let k = 0; k < 4; k++) faces.tri(corner((k + 1) % 4), corner(k), [x, y + 9.2, z], SLATE);
    for (const side of [-2.9, 2.9]) {
      const [wx, wz] = on(east, south + side);
      faces.box([wx, y + 0.3, wz], YAW, [1.5, 3, 0.2], DARK);
    }
  };
  /** Iron bars with gilded tips. */
  const grille = (south: number, from: number, to: number) => {
    const bars = Math.round((to - from) / 1.1);
    const at = (k: number, up: number): V3 => {
      const [x, z] = on(from + ((to - from) * k) / bars, south);
      return [x, heightAt(x, z) + up, z];
    };
    for (let k = 0; k <= bars; k++) {
      faces.box(at(k, 0), YAW, [0.12, 3, 0.12], IRON);
      gold.box(at(k, 3), YAW, [0.2, 0.4, 0.2], GOLD);
    }
    for (const y of [0.5, 2.6]) faces.wall(at(0, y), at(bars, y), 0.1, 0.1, IRON);
  };
  for (const e of [-9, 9]) house(e, -354);
  grille(-354, -6, 6);
  for (const e of [-34, 34]) house(e, 112);
  grille(108, -31, -7);
  grille(108, 7, 31);

  // The Batterie triomphale: bronze cannons that look out over the moat.
  for (let k = 0; k < 9; k++)
    for (const side of [-1, 1]) {
      const [x, z] = on(side * (19 + k * 8.4), -347 + Math.max(0, k * 8.4 - 33) * 0.16);
      const y = heightAt(x, z);
      const p = (back: number, up: number): V3 => [x + SOUTH[0] * back, y + up, z + SOUTH[1] * back];
      faces.wall(p(-1.7, 1), p(1.5, 0.75), 0.42, 0.46, BRONZE);
      faces.wall(p(-0.3, 0), p(2.3, 0), 0.8, 0.7, '#5b5148');
    }

  for (const [ring] of lawns) {
    const outline = ringOf(ring!);
    const middle = outline.reduce((sum, p) => sum.add(p), new THREE.Vector2()).divideScalar(outline.length);
    const south = (middle.y - DOME.z) * SOUTH[1] + (middle.x - DOME.x) * SOUTH[0];
    if (south < -345 || south > -240 || Math.abs(middle.x - DOME.x) > 110 || Math.abs(THREE.ShapeUtils.area(outline)) < 300) continue;
    sides(outline, (at, long) => {
      for (let u = 5; u < long - 2; u += 10) {
        const [x, , z] = at(u, 0, -1.3);
        turned(faces, x, z, heightAt(x, z), [[1, 0], [0.75, 1.5], [0, 3.2]], 5, YEW);
      }
    });
  }
}

/** The Eiffel Tower: four curved legs of open ironwork that meet above the second floor. */
function eiffel(faces: FlatBuilder, heightAt: HeightAt): void {
  const { x, z } = { x: -1389.7, z: 26.4 };
  const base = heightAt(x, z) - 1;
  const turn = (-45 * Math.PI) / 180;
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const at = (u: number, v: number, y: number): V3 => [x + u * c - v * s, base + y, z + u * s + v * c];
  // Height, half the width of the tower, and how thick a leg is there (m).
  const shape: [y: number, half: number, leg: number][] = [
    [0, 62.5, 26], [14, 55.5, 23.5], [28, 48.5, 21], [43, 42, 18.5], [57, 36, 16.5], [72, 30.5, 14.5], [87, 26, 12.8], [102, 22.4, 11.4], [116, 19.6, 10.4],
  ];
  const strut = (a: V3, b: V3, thick: number) => {
    // A flat bar, wide as seen from any side.
    const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize();
    for (const way of Math.abs(d.y) > 0.7 ? [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)] : [new THREE.Vector3(0, 1, 0)]) {
      const n = way.sub(d.clone().multiplyScalar(way.dot(d))).setLength(thick / 2);
      const p = (q: V3, k: number): V3 => [q[0] + n.x * k, q[1] + n.y * k, q[2] + n.z * k];
      faces.quad(p(a, -1), p(a, 1), p(b, 1), p(b, -1), TOWER);
    }
  };
  /** One storey of ironwork between two squares, each four corners. */
  const cage = (low: V3[], high: V3[], thick: number) => {
    for (let k = 0; k < 4; k++) {
      const n = (k + 1) % 4;
      strut(low[k]!, high[k]!, thick * 1.7);
      strut(low[k]!, high[n]!, thick);
      strut(low[n]!, high[k]!, thick);
      strut(high[k]!, high[n]!, thick);
    }
  };
  shape.slice(1).forEach((above, i) => {
    const under = shape[i]!;
    for (const [su, sv] of [[1, 1], [1, -1], [-1, -1], [-1, 1]] as const) {
      const leg = ([y, half, thick]: (typeof shape)[number]) => [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => at(su * (half - a! * thick), sv * (half - b! * thick), y));
      cage(leg(under), leg(above), 1.7 - i * 0.07);
    }
  });
  const spire: [y: number, half: number][] = [[116, 18], [134, 14], [152, 11.4], [170, 9.6], [188, 8.2], [206, 7.1], [224, 6.2], [242, 5.4], [260, 4.8], [276, 4.4]];
  const square = ([y, half]: [number, number]) => [at(-half, -half, y), at(half, -half, y), at(half, half, y), at(-half, half, y)];
  spire.slice(1).forEach((above, i) => cage(square(spire[i]!), square(above), 1.6 - i * 0.05));
  const deck = (y: number, half: number, high: number) => faces.box(at(0, 0, y), -turn, [half * 2, high, half * 2], '#7a644e');
  deck(55, 37.5, 5);
  deck(114, 21, 4.5);
  deck(275, 6.4, 5);
  deck(280, 4, 8);
  deck(288, 2.2, 10);
  faces.box(at(0, 0, 298), -turn, [1.2, 32, 1.2], TOWER);
  // The great arches between the legs.
  for (let side = 0; side < 4; side++) {
    const a = (side * Math.PI) / 2;
    const arch = (i: number, r: number): V3 => {
      const t = (i / 14) * Math.PI;
      const [u, y] = [Math.cos(t) * r, 11 + Math.sin(t) * r * 0.98];
      const v = THREE.MathUtils.lerp(62.5, 36, y / 57);
      return at(u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a), y);
    };
    for (let i = 0; i < 14; i++) faces.quad(arch(i, 36.5), arch(i, 40), arch(i + 1, 40), arch(i + 1, 36.5), TOWER);
  }
}

/** The Seine between its quays, and the bridges over it. */
function seine(faces: FlatBuilder, gold: FlatBuilder, water: FlatBuilder, river: Ring, heightAt: HeightAt): void {
  sheet(water, [river], ({ x, y }) => heightAt(x, y) - WATER_LEVEL, WATER);
  const outwards = THREE.ShapeUtils.area(river) > 0 ? 1 : -1;
  const out = river.map((p, i) => {
    const [a, b] = [river[(i + river.length - 1) % river.length]!, river[(i + 1) % river.length]!];
    const way = b.clone().sub(a).normalize();
    return new THREE.Vector2(p.x + way.y * 24 * outwards, p.y - way.x * 24 * outwards);
  });
  river.forEach((p, i) => {
    const n = (i + 1) % river.length;
    const [q, r, s] = [river[n]!, out[i]!, out[n]!];
    // Not across the ends, where the river goes on.
    if (Math.abs(q.x - p.x) < 1 && Math.abs(q.y - p.y) > 60) return;
    const at = (v: THREE.Vector2, up: number): V3 => [v.x, heightAt(v.x, v.y) + up, v.y];
    faces.quad(at(p, 0.1), at(r, 0.1), at(s, 0.1), at(q, 0.1), '#aba69b');
    faces.quad(at(p, -BED), at(p, 0.1), at(q, 0.1), at(q, -BED), '#c9bea6');
  });

  /** A deck with arches under both of its sides. */
  const bridge = (from: [number, number], to: [number, number], wide: number, arches: number, colour: string) => {
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const long = Math.hypot(dx, dz);
    const at = (t: number, side: number, up: number): V3 => {
      const [x, z] = [from[0] + dx * t, from[1] + dz * t];
      return [x + (-dz / long) * side, heightAt(x, z) + up, z + (dx / long) * side];
    };
    const N = 10 * arches;
    const under = (i: number) => -0.9 - ((((i / 10) % 1) * 2 - 1) ** 2) * 4.6;
    for (let i = 0; i < N; i++) {
      const [a, b] = [i / N, (i + 1) / N];
      const [ya, yb] = [under(i), (i + 1) % 10 === 0 ? -5.5 : under(i + 1)];
      faces.quad(at(a, -wide / 2, 0.35), at(b, -wide / 2, 0.35), at(b, wide / 2, 0.35), at(a, wide / 2, 0.35), '#9b9993');
      for (const e of [-wide / 2, wide / 2]) faces.quad(at(a, e, ya), at(b, e, yb), at(b, e, 1.3), at(a, e, 1.3), colour);
    }
    for (let k = 1; k < arches; k++) faces.wall(at(k / arches, -wide / 2 - 2, -BED), at(k / arches, wide / 2 + 2, -BED), BED - 3, 4, SHADE);
    return at;
  };
  bridge([-220.8, -470], [-227.3, -650], 34, 4, STONE);
  bridge([452, -462], [484, -650], 34, 5, STONE);
  const alexandre = bridge([0.6, -487], [12.2, -634], 40, 1, '#a8b0a8');
  // Pont Alexandre III: gilded garlands and lamps, and at each corner a pillar with a golden horse.
  for (const e of [-20.3, 20.3])
    for (let i = 1; i < 14; i++) {
      gold.box(alexandre(i / 14, e, -0.7), 0, [1.1, 0.8, 0.9], OLD_GOLD);
      if (i % 2) {
        faces.box(alexandre(i / 14, e, 1.3), 0, [0.3, 4.4, 0.3], IRON);
        faces.box(alexandre(i / 14, e, 5.4), 0, [1.6, 0.8, 1.6], '#f4efdf');
      }
    }
  for (const t of [0.02, 0.98])
    for (const e of [-23.5, 23.5]) {
      const [x, y, z] = alexandre(t, e, 0);
      faces.box([x, y - 1, z], 0, [7, 4, 7], SHADE);
      faces.box([x, y + 3, z], 0, [4.6, 11, 4.6], PALE);
      faces.box([x, y + 14, z], 0, [6, 1.4, 6], STONE);
      gold.box([x, y + 15.4, z], 0, [1.3, 2, 3.6], GOLD);
      gold.box([x + 0.2, y + 17.2, z - 1.5], 0, [0.9, 1.9, 1], GOLD);
      gold.box([x - 1.3, y + 15.4, z + 0.4], 0, [0.8, 3.8, 0.8], OLD_GOLD);
      gold.wall([x, y + 17, z + 0.6], [x + 0.2, y + 18.6, z + 2.6], 0.4, 1.8, GOLD);
    }
}

/** The Grand Palais: stone colonnades around a hall of glass, with a dome where its two vaults cross. */
function grandPalais(faces: FlatBuilder, outline: Ring, heightAt: HeightAt): void {
  const { low, base } = levels(outline, heightAt);
  const [GLASS, RIB] = ['#93b3b4', '#7f9c98'];
  block(faces, outline, low, base + 19, STONE, LEAD);
  sides(outline, (at, long, yaw) => {
    faces.wall(at(0, base + 17.4, 0.3), at(long, base + 17.4, 0.3), 2.4, 1.2, PALE);
    if (long < 20) return;
    for (let u = 3; u < long; u += 6.5) {
      faces.quad(at(u, base + 3, 0.1), at(u, base + 14, 0.1), at(u + 3.4, base + 14, 0.1), at(u + 3.4, base + 3, 0.1), DARK);
      faces.box(at(u - 1.5, base + 2, 0.7), yaw, [1.2, 14, 1.2], PALE);
    }
  });
  const vault = (from: [number, number], to: [number, number], half: number, rise: number) => {
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const long = Math.hypot(dx, dz);
    const [S, N] = [8, Math.round(long / 9)];
    const at = (k: number, i: number): V3 => {
      const a = (i / S) * Math.PI;
      const side = Math.cos(a) * half;
      return [from[0] + (dx * k) / N - (dz / long) * side, base + 18.5 + Math.sin(a) * rise, from[1] + (dz * k) / N + (dx / long) * side];
    };
    for (let k = 0; k < N; k++) for (let i = 0; i < S; i++) faces.quad(at(k, i), at(k, i + 1), at(k + 1, i + 1), at(k + 1, i), (k + i) % 2 ? GLASS : RIB);
    for (const k of [0, N]) for (let i = 1; i < S; i++) faces.tri(at(k, 0), at(k, i), at(k, i + 1), GLASS);
  };
  vault([-53, -945], [-70, -733], 24, 15);
  vault([-66, -839], [-176, -845], 20, 13);
  turned(faces, -65, -838.9, base, [[25, 26], [25, 31], [22, 36], [16, 40], [8, 42.6], [3, 43.2], [3, 47], [0, 50]], 20, GLASS);
}

/** The lawns, cut into pieces small enough to follow the ground. */
function lawnsOver(lawns: ParisMap['lawns'], heightAt: HeightAt): THREE.Mesh {
  const faces = new FlatBuilder();
  const LONG = 20;
  const c = new THREE.Color();
  const lay = (a: THREE.Vector2, b: THREE.Vector2, d: THREE.Vector2): void => {
    const [ab, bd, da] = [a.distanceTo(b), b.distanceTo(d), d.distanceTo(a)];
    const longest = Math.max(ab, bd, da);
    if (longest > LONG) {
      const [p, q, r] = longest === ab ? [a, b, d] : longest === bd ? [b, d, a] : [d, a, b];
      const half = p.clone().lerp(q, 0.5);
      lay(p, half, r);
      lay(half, q, r);
      return;
    }
    const at = (p: THREE.Vector2): V3 => [p.x, heightAt(p.x, p.y) + 0.09, p.y];
    const up = (b.y - a.y) * (d.x - a.x) - (b.x - a.x) * (d.y - a.y) > 0;
    // Mown in stripes.
    faces.tri(at(a), at(up ? b : d), at(up ? d : b), c.lerpColors(LAWN[0], LAWN[1], 0.5 + 0.5 * Math.sin((a.x + b.x + d.x) / 40)));
  };
  for (const rings of lawns.map((lawn) => lawn.map(ringOf))) {
    const all = rings.flat();
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(rings[0]!, rings.slice(1))) lay(all[i!]!, all[j!]!, all[k!]!);
  }
  const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  mesh.name = 'Lawns';
  mesh.receiveShadow = true;
  return mesh;
}

/** On the houses beside the track: cornices, iron balconies along the second and the fifth floor, and dormers in the roofs. */
function balconies(faces: FlatBuilder, { buildings }: Pick<CityMap, 'buildings'>, heightAt: HeightAt): void {
  for (const [, top, detail, ...flat] of buildings) {
    if (detail !== 2 || top! < 12) continue;
    const ring = ringOf(flat);
    const { base } = levels(ring, heightAt);
    sides(ring, (at, long, yaw) => {
      if (long < 5) return;
      faces.wall(at(0, base + top! - 0.5, 0.2), at(long, base + top! - 0.5, 0.2), 0.6, 0.8, PALE);
      for (const y of [6.7, Math.floor((top! - 4) / 3.2) * 3.2 + 0.3]) {
        faces.wall(at(0.4, base + y - 0.3, 0.35), at(long - 0.4, base + y - 0.3, 0.35), 0.25, 0.7, PALE);
        faces.wall(at(0.4, base + y, 0.65), at(long - 0.4, base + y, 0.65), 0.8, 0.07, '#5a5d5c');
      }
      const bays = Math.floor(long / 5.8);
      for (let k = 0; k < bays; k++) {
        const u = ((k + 0.5) / bays) * long;
        faces.box(at(u, base + top!, -1.1), yaw, [1.7, 2.7, 1.6], PALE, RIDGE);
        faces.quad(at(u - 0.55, base + top! + 0.4, -0.2), at(u - 0.55, base + top! + 2.2, -0.2), at(u + 0.55, base + top! + 2.2, -0.2), at(u + 0.55, base + top! + 0.4, -0.2), DARK);
      }
      if (long > 14) faces.box(at(long * 0.5, base + top! + 3.5, -4.5), yaw, [5, 3, 1], SHADE, '#b0664a');
    });
  }
}

/** All of it. The first is what cameras can't see through. */
export function paris(map: CityMap & ParisMap, heightAt: HeightAt): [solid: THREE.Mesh, gold: THREE.Mesh, water: THREE.Mesh, lawns: THREE.Mesh] {
  const [faces, gold, water] = [new FlatBuilder(), new FlatBuilder(), new FlatBuilder()];
  const at = (name: keyof ParisMap['landmarks']) => ringOf(map.landmarks[name]);
  for (const wing of map.palaces) wings(faces, wing, heightAt);
  portal(faces, heightAt);
  nave(faces, at('nave'), heightAt);
  dome(faces, gold, at('church'), heightAt);
  forecourt(faces, gold, map, heightAt);
  seine(faces, gold, water, ringOf(map.river), heightAt);
  grandPalais(faces, at('grand palais'), heightAt);
  eiffel(faces, heightAt);
  // The Tour Montparnasse, alone over the roofs to the south.
  faces.box([628.3, heightAt(628.3, 1832.5) - 1, 1832.5], 0.55, [32, 210, 62], '#4b4a4c', '#5a595b');
  balconies(faces, map, heightAt);

  const solid = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, shadowSide: THREE.BackSide }));
  solid.name = 'Landmarks';
  solid.castShadow = solid.receiveShadow = true;
  const gilt = new THREE.Mesh(gold.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.25, emissive: '#6b4a08', emissiveIntensity: 0.45, side: THREE.DoubleSide }));
  gilt.name = 'Gold';
  const river = new THREE.Mesh(water.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 }));
  river.name = 'Water';
  return [solid, gilt, river, lawnsOver(map.lawns, heightAt)];
}

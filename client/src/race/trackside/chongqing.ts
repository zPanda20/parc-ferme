/**
 * Chongqing at night around The Slipstream, an invented circuit: a ridge between two rivers that meet at its tip,
 * crowded with towers whose edges, crowns and signs are lit, a pagoda, the tower the Sky Bowl goes round, lanterns
 * at Lantern Hairpin and a cable-stayed bridge over the Jialing. All of it is made up here from a few numbers:
 * there is no map behind it. tracks/source/chongqing.py has the lap and the same shore.
 */
import { barriersOf, type Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import { runoff } from '../../../../rules/openwheel/runoff';
import type { GroundShape } from '../ground';
import { FlatBuilder, hash2, type V3 } from './build';
import { litWindows } from './shuto';

export const CHONGQING = 'chongqing';

/** The start line on the plan in chongqing.py (metres east and north). The track has it at 0, 0, with north at -z. */
const START = [-457, -130] as const;
const plan = (east: number, north: number): [number, number] => [east - START[0], -(north - START[1])];
/** The peninsula, as SHORE in chongqing.py. */
const SHORE = ([[-520, -1500], [-520, 380], [-470, 580], [-330, 780], [-120, 900], [130, 900], [340, 780], [530, 500], [690, 100], [770, -400], [810, -1500]] as const).map(([e, n]) => plan(e, n));
/** The rivers' surface and bed, from the start line's height (m). */
const WATER = -3.5;
const BED = -8;
const MARGIN = 1000;
/** No building nearer to the middle of the lap or the pit lane than this, and only low ones up to twice as far (m). */
const CLEAR = 44;
const PLOT = 46;

const NEON = ['#ff2f7d', '#19d3e6', '#ffc21a', '#7dff5a', '#ff4a2a', '#b266ff', '#3d7bff'];
const FACADES = ['#23232d', '#2a2a33', '#1e1e27', '#30303a', '#262633', '#33333b', '#2b2530'];
const GROUND = ['#1a1c24', '#1e2029', '#171920', '#21232d'];
const JIALING = '#0b2526';
const YANGTZE = '#231a12';
const LAMP = '#ffe9c4';
const LANTERN = '#ff3a1e';

export interface Chongqing {
  meshes: THREE.Mesh[];
  solids: Solid[];
  ground: GroundShape;
}

/** Metres from a point to the peninsula: 0 on it. */
function offShore(x: number, z: number): number {
  let inside = false;
  let nearest = Infinity;
  for (let i = 0, j = SHORE.length - 1; i < SHORE.length; j = i++) {
    const [ax, az] = SHORE[i]!;
    const [bx, bz] = SHORE[j]!;
    if (az > z !== bz > z && x < ax + ((z - az) * (bx - ax)) / (bz - az)) inside = !inside;
    const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
    nearest = Math.min(nearest, Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)));
  }
  return inside ? 0 : nearest;
}

export function buildChongqing(track: Track): Chongqing | null {
  if (track.def.id !== CHONGQING) return null;
  const { main } = track.paths;
  const pit = track.paths.pit;
  const n = main.count;
  const { xs, zs } = main;
  const barriers = barriersOf(track, runoff.width);
  const sOf = (i: number) => (i * main.length) / n;
  const roadY = Array.from({ length: n }, (_, i) => track.heightOn('main', sOf(i), xs[i]!, zs[i]!));
  const turns = Object.fromEntries(((track.def.data as { turns?: { name: string; s: number }[] }).turns ?? []).map((t) => [t.name, t.s]));

  /** Metres to the nearest point of the lap or the pit lane. */
  const toRoad = (x: number, z: number) => {
    let d2 = Infinity;
    for (let i = 0; i < n; i++) d2 = Math.min(d2, (xs[i]! - x) ** 2 + (zs[i]! - z) ** 2);
    if (pit) for (let i = 0; i < pit.count; i++) d2 = Math.min(d2, (pit.xs[i]! - x) ** 2 + (pit.zs[i]! - z) ** 2);
    return Math.sqrt(d2);
  };

  // The land is the track's own on the peninsula and near the lap. Far from the lap that is only a tilted plane,
  // so there it settles at one height, and off the shore it falls to the river bed.
  const [x0, z0, x1, z1] = track.bounds();
  const FAR = 250;
  const plain = -1.5;
  const heightAt = (x: number, z: number) => {
    const out = Math.max(x0 - x, x - x1, z0 - z, z - z1, 0);
    const own = track.heightAt(x, z);
    const dry = out <= 0 ? own : own + (plain - own) * Math.min(1, out / FAR);
    const wet = Math.min(1, offShore(x, z) / 45);
    return dry + (BED - dry) * wet * wet * (3 - 2 * wet);
  };
  const shade = GROUND.map((c) => new THREE.Color(c));
  const ground: GroundShape = {
    bounds: [x0 - MARGIN, z0 - MARGIN, x1 + MARGIN, z1 + MARGIN],
    heightAt,
    fineAt: () => false,
    farAt: (x, z) => toRoad(x, z) > 120,
    kindAt: () => 0,
    offAt: 1.5,
    colourAt: (x, z, grain, out) => out.copy(shade[Math.floor(hash2(Math.round(x / 30), Math.round(z / 30)) * shade.length)]!).multiplyScalar(0.92 + grain * 0.16),
  };

  const blocks = new FlatBuilder();
  const plainFaces = new FlatBuilder();
  const glow = new FlatBuilder();
  const water = new FlatBuilder();

  // The rivers: the green Jialing to the west and the brown Yangtze to the east meet off the tip.
  const [tipX] = plan(0, 0);
  const [wx0, wz0, wx1, wz1] = [x0 - 5000, z0 - 5000, x1 + 5000, z1 + 5000];
  water.quad([wx0, WATER, wz0], [wx0, WATER, wz1], [tipX, WATER, wz1], [tipX, WATER, wz0], JIALING);
  water.quad([tipX, WATER, wz0], [tipX, WATER, wz1], [wx1, WATER, wz1], [wx1, WATER, wz0], YANGTZE);
  // The city's lights lie on the water in streaks that point away from the shore.
  for (let i = 0, j = SHORE.length - 1; i < SHORE.length; j = i++) {
    const [ax, az] = SHORE[j]!;
    const [bx, bz] = SHORE[i]!;
    const long = Math.hypot(bx - ax, bz - az);
    const [ox, oz] = [-(bz - az) / long, (bx - ax) / long];
    for (let k = 0; k < long / 26; k++) {
      const t = hash2(i * 97 + k, 1);
      const far = 55 + hash2(i * 97 + k, 2) * 60;
      const reach = 14 + hash2(i * 97 + k, 3) * 46;
      const [px, pz] = [ax + (bx - ax) * t + ox * far, az + (bz - az) * t + oz * far];
      if (offShore(px, pz) < 40) continue;
      const colour = new THREE.Color(hash2(i * 97 + k, 4) < 0.45 ? LAMP : NEON[Math.floor(hash2(i * 97 + k, 5) * NEON.length)]!).multiplyScalar(0.3);
      const [sx, sz] = [(bx - ax) / long, (bz - az) / long];
      const y = WATER + 0.05;
      glow.quad([px - sx, y, pz - sz], [px + sx, y, pz + sz], [px + sx + ox * reach, y, pz + sz + oz * reach], [px - sx + ox * reach, y, pz - sz + oz * reach], colour);
    }
  }

  /** A lit sign down a wall: a row of squares, as the characters of a name. */
  const sign = (x: number, z: number, yaw: number, out: number, top: number, count: number, size: number, colour: string) => {
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    for (let k = 0; k < count; k++) glow.box([x + s * out, top - (k + 1) * size * 1.25, z + c * out], yaw, [size, size, 0.5], colour);
  };
  /** Lines of light round the top of a box, and down its corners if `edges`. */
  const crown = (x: number, y: number, z: number, yaw: number, w: number, d: number, h: number, colour: string, edges: boolean) => {
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    const corner = (u: number, v: number, up: number): V3 => {
      const [lx, lz] = [(u * (w + 0.5)) / 2, (v * (d + 0.5)) / 2];
      return [x + lx * c + lz * s, y + up, z - lx * s + lz * c];
    };
    const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
    // A band round the walls, not a lid: the roof stays dark.
    for (const [k, [u, v]] of ring.entries()) {
      const [u2, v2] = ring[(k + 1) % 4]!;
      glow.quad(corner(u, v, h - 1.6), corner(u2, v2, h - 1.6), corner(u2, v2, h + 0.4), corner(u, v, h + 0.4), colour);
      if (edges) glow.box(corner(u, v, 6), yaw, [0.8, h - 6, 0.8], colour);
    }
  };

  /** A tower: one box, or a tall one that steps in twice, with its lights. */
  const tower = (k: number, x: number, z: number, w: number, d: number, yaw: number, h: number) => {
    const y = heightAt(x, z) - 4;
    const face = FACADES[Math.floor(hash2(k, 3) * FACADES.length)]!;
    const colour = NEON[Math.floor(hash2(k, 4) * NEON.length)]!;
    const steps = h > 170 ? [1, 0.78, 0.5] : [1];
    let from = y;
    for (const [level, share] of steps.entries()) {
      const tall = level === 0 ? (h + 4) * (steps.length > 1 ? 0.6 : 1) : (h * 0.4) / (steps.length - 1);
      blocks.box([x, from, z], yaw, [w * share, tall, d * share], face, '#15151b');
      if (steps.length > 1) crown(x, from, z, yaw, w * share, d * share, tall, colour, level === steps.length - 1);
      from += tall;
    }
    const lights = hash2(k, 5);
    if (steps.length === 1 && lights < 0.34) crown(x, y, z, yaw, w, d, h + 4, colour, lights < 0.12);
    if (hash2(k, 6) < 0.3 && h > 30) sign(x, z, yaw + (Math.floor(hash2(k, 7) * 4) * Math.PI) / 2, (hash2(k, 7) * 4) % 2 < 1 ? d / 2 + 0.3 : w / 2 + 0.3, y + h * (0.55 + hash2(k, 8) * 0.4), 4 + Math.floor(hash2(k, 9) * 4), Math.min(7, 2.6 + h / 40), NEON[Math.floor(hash2(k, 10) * NEON.length)]!);
    // A red light for aircraft.
    if (h >= 110) glow.box([x, from, z], yaw, [1.8, 1.4, 1.8], '#ff2a1e');
  };

  // The city: one tower to a plot, taller the higher the ground and the further from the road, none in the way of the lap.
  let count = 0;
  for (let cx = Math.floor((x0 - 700) / PLOT); cx * PLOT < x1 + 700; cx++)
    for (let cz = Math.floor((z0 - 800) / PLOT); cz * PLOT < z1 + 600; cz++) {
      const k = cx * 733 + cz;
      if (hash2(k, 0) < 0.16) continue;
      const [x, z] = [(cx + 0.2 + hash2(k, 1) * 0.6) * PLOT, (cz + 0.2 + hash2(k, 2) * 0.6) * PLOT];
      const road = toRoad(x, z);
      if (road < CLEAR || offShore(x, z) > 0 || offShore(x + 26, z) > 0 || offShore(x - 26, z) > 0 || offShore(x, z + 26) > 0 || offShore(x, z - 26) > 0) continue;
      const up = Math.max(0, heightAt(x, z));
      const pick = hash2(k, 11);
      let h = 34 + pick * 70 + up * 1.3 + (pick > 0.93 ? 90 : 0);
      if (road < CLEAR * 2) h = 12 + pick * 16;
      else if (road < CLEAR * 3.2) h = Math.min(h, 40 + pick * 30);
      const w = 20 + hash2(k, 12) * 12;
      tower(k, x, z, w, h > 60 ? w * (0.7 + hash2(k, 13) * 0.3) : 22 + hash2(k, 13) * 12, hash2(k, 14) * 0.5 - 0.25, h);
      count++;
    }

  const at = (s: number, lateral: number): [number, number] => main.pointAt(main.wrap(s), lateral);
  const roadAt = (s: number) => roadY[main.indexAt(main.wrap(s))]!;

  // The tower the Sky Bowl goes round: eight-sided, with rings of light and a crown.
  if (turns['Sky Bowl'] !== undefined) {
    const s = turns['Sky Bowl'];
    // The bowl turns left, so its middle is to the left of the road.
    const [a, b] = [at(s - 90, 0), at(s + 90, 0)];
    const [mx, mz] = at(s, 0);
    const [cx, cz] = [(a[0] + b[0]) / 2 + ((a[0] + b[0]) / 2 - mx) * 0.9, (a[1] + b[1]) / 2 + ((a[1] + b[1]) / 2 - mz) * 0.9];
    if (toRoad(cx, cz) > 34) {
      const y = heightAt(cx, cz) - 4;
      const high = 250;
      for (const turn of [0, Math.PI / 4]) blocks.box([cx, y, cz], turn, [30, high, 30], '#262633', '#15151b');
      for (let up = 28; up < high; up += 24) for (const turn of [0, Math.PI / 4]) glow.box([cx, y + up, cz], turn, [30.8, 1.1, 30.8], up % 48 < 24 ? NEON[1]! : NEON[0]!);
      for (const turn of [0, Math.PI / 4]) {
        blocks.box([cx, y + high, cz], turn, [38, 9, 38], '#30303a', '#15151b');
        glow.box([cx, y + high + 3.5, cz], turn, [38.8, 1.6, 38.8], NEON[2]!);
      }
      blocks.box([cx, y + high + 9, cz], 0, [5, 60, 5], '#3a3a44');
      glow.box([cx, y + high + 69, cz], 0, [2.4, 2, 2.4], '#ff2a1e');
    }
  }

  // The pagoda outside Pagoda corner: seven storeys, each with a roof whose eaves are lit.
  if (turns['Pagoda'] !== undefined) {
    const s = turns['Pagoda'];
    const [px, pz] = at(s, -62);
    const [x, z] = toRoad(px, pz) > 40 ? [px, pz] : at(s, 62);
    const y = heightAt(x, z) - 2;
    let up = y;
    blocks.box([x, up, z], 0, [30, 5, 30], '#3a2f33', '#2a2226');
    up += 5;
    for (let storey = 0; storey < 7; storey++) {
      const wide = 20 - storey * 2;
      blocks.box([x, up, z], 0, [wide, 6.5, wide], '#5a1f1c', '#2a1512');
      glow.box([x, up + 1.2, z], 0, [wide + 0.3, 2.6, wide + 0.3], '#ffb05a');
      blocks.box([x, up + 6.5, z], 0, [wide + 8, 1.1, wide + 8], '#1d1a1c', '#1d1a1c');
      glow.box([x, up + 6.2, z], 0, [wide + 8.4, 0.45, wide + 8.4], NEON[2]!);
      up += 7.6;
    }
    blocks.box([x, up, z], 0, [1.6, 12, 1.6], '#c9a13a');
    glow.box([x, up + 12, z], 0, [1.2, 1.2, 1.2], NEON[2]!);
  }

  // Lamps along the lap, on one wall and then the other, and strings of red lanterns round Lantern Hairpin.
  const every = Math.max(1, Math.round(38 / (main.length / n)));
  const lantern = turns['Lantern Hairpin'];
  for (let i = 0, q = 0; i < n; i += every, q++) {
    const s = sOf(i);
    const side = q % 2 ? -1 : 1;
    const edge = side < 0 ? -(barriers.left[i]! + 0.6) : barriers.right[i]! + 0.6;
    const [x, z] = at(s, edge);
    const y = roadY[i]!;
    plainFaces.box([x, y, z], 0, [0.3, 11, 0.3], '#5d5f66');
    const [hx, hz] = at(s, edge - side * 2.6);
    plainFaces.wall([x, y + 11, z], [hx, y + 11, hz], 0.2, 0.2, '#5d5f66');
    glow.box([hx, y + 10.7, hz], 0, [1, 0.25, 1], q % 3 ? LAMP : '#ffb964');
  }
  if (lantern !== undefined)
    for (let s = lantern - 150; s < lantern + 110; s += 7) {
      for (const side of [-1, 1]) {
        const i = main.indexAt(main.wrap(s));
        const edge = side < 0 ? -(barriers.left[i]! + 1.2) : barriers.right[i]! + 1.2;
        const [x, z] = at(s, edge);
        const y = roadAt(s) + 6.2 + Math.sin(s / 3.5) * 0.5;
        glow.box([x, y, z], 0, [1.1, 1.5, 1.1], LANTERN);
        glow.box([x, y + 1.5, z], 0, [0.5, 0.3, 0.5], NEON[2]!);
        if (Math.round(s / 7) % 4 === 0) plainFaces.box([x, roadAt(s), z], 0, [0.25, 8.4, 0.25], '#3a2a2a');
      }
    }

  // A cable-stayed bridge over the Jialing, north of the pits: two pylons, a lit deck and fans of cables.
  {
    const [bx, bz] = plan(-520, 250);
    const deckY = 14;
    const long = 760;
    plainFaces.box([bx - long / 2, deckY - 2.5, bz], 0, [long, 2.5, 22], '#3a3d44', '#2c2e34');
    for (const side of [-1, 1]) glow.box([bx - long / 2, deckY, bz + side * 11], 0, [long, 0.5, 0.4], LAMP);
    for (const px of [bx - 190, bx - 570]) {
      for (const side of [-1, 1]) plainFaces.box([px, BED, bz + side * 13], 0, [7, 150 - BED, 5], '#8d8f95', '#8d8f95');
      plainFaces.box([px, 118, bz], 0, [7, 6, 30], '#8d8f95');
      glow.box([px, 150, bz], 0, [8, 1.5, 32], NEON[1]!);
      for (let c = 1; c <= 9; c++)
        for (const way of [-1, 1])
          for (const side of [-1, 1]) {
            const top = new THREE.Vector3(px, 150 - c * 6, bz + side * 13);
            const foot = new THREE.Vector3(px + way * c * 19, deckY, bz + side * 11);
            const across = new THREE.Vector3(0, 0, 0.22);
            const p = (v: THREE.Vector3, w: number): V3 => [v.x, v.y, v.z + across.z * w];
            glow.quad(p(top, -1), p(top, 1), p(foot, 1), p(foot, -1), c % 2 ? NEON[1]! : '#bfefff');
          }
    }
  }

  const standard = (name: string, faces: FlatBuilder, more: THREE.MeshStandardMaterialParameters = {}) => {
    const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, ...more }));
    mesh.name = name;
    mesh.receiveShadow = true;
    return mesh;
  };
  const town = standard(`Chongqing (${count} towers)`, blocks);
  town.material.onBeforeCompile = litWindows;
  const things = standard('Lamp posts and the bridge', plainFaces, { side: THREE.DoubleSide });
  const lights = new THREE.Mesh(glow.build(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }));
  lights.name = 'Lights';
  const rivers = new THREE.Mesh(water.build(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  rivers.name = 'Rivers';
  const solid = (mesh: THREE.Mesh): Solid => ({ positions: mesh.geometry.attributes.position!.array as Float32Array, index: null });
  return { meshes: [town, things, lights, rivers], solids: [solid(town), solid(things)], ground };
}

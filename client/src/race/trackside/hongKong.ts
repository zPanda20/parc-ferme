/**
 * What people know Central and its harbour by: the two tallest towers on either side of the water, Jardine House with its
 * round windows, the Bank of China, the Star Ferry's pier with its clock tower, City Hall, the barracks, the government's
 * open door and the big wheel. Outlines, places and heights are from the map (tracks/source/town.py), the shapes are our
 * own impression of the real ones. All other buildings are plain blocks (town.ts).
 */
import * as THREE from 'three';
import { ferrisWheel } from './around';
import { FlatBuilder, Site, type Frame, type V3 } from './build';
import { block, middleOf, ringOf, shrunk, turned, type HeightAt, type Ring } from './landmarks';

export type Outlines = Record<string, number[][]>;

const WHITE = '#f1f1ec';
const CREAM = '#efe6cf';
const SILVER = '#c9d3d8';
const GLASS = '#5f7f92';
const DARK = '#2f3c47';
const GREEN = '#2f6b52';

/** The start line on the map of tracks/source (metres east and north of the middle of its box). */
const START = [188.5, -163.3] as const;
/** Such a place, in the game. */
export const place = (east: number, north: number): [x: number, z: number] => [east - START[0], START[1] - north];

/** The wheel by the ferry piers: 60 m high, and seen in full from the harbour. */
const WHEEL = { middle: place(107, 112), across: 56, way: [0.958, -0.287] as const };

/** The landmarks near the circuit and far from it, as one plain mesh each, and Jardine House. */
export function hongKong(outlines: Outlines, heightAt: HeightAt, sea: number): THREE.Mesh[] {
  const faces = new FlatBuilder();
  const base = (ring: Ring) => Math.max(...ring.map((p) => heightAt(p.x, p.y)));
  const tower = (name: string) => {
    const ring = ringOf(outlines[name]![0]!);
    return { ring, y: base(ring) };
  };
  ifc(faces, tower('ifc'));
  icc(faces);
  bankOfChina(faces, tower('bank of china'));
  barracks(faces, tower('pla building'));
  government(faces, heightAt);
  const far = plain(faces, 'City');

  const close = new FlatBuilder();
  cityHall(close, tower('city hall').ring, 20, 5);
  cityHall(close, tower('city hall tower').ring, 56, 3.6);
  ferryPiers(close, outlines['ferry piers']!.map(ringOf));
  wheel(close, heightAt);
  for (const [east, north, yaw] of [[150, 262, -2.9], [420, 640, 0.35], [250, 1130, 3.4], [700, 380, 1.4]] as const) starFerry(close, place(east, north), sea, yaw);
  junk(close, place(300, 330), sea, 1.9);
  junk(close, place(880, 700), sea, -1.2);
  const near = plain(close, 'City');
  near.castShadow = near.receiveShadow = true;
  return [far, near, jardineHouse(tower('jardine house'))];
}

function plain(faces: FlatBuilder, name: string): THREE.Mesh {
  const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }));
  mesh.name = name;
  return mesh;
}

type Tower = { ring: Ring; y: number };

/** Dark bands of windows round a tower, `share` of every `step` metres. */
function bands(faces: FlatBuilder, ring: Ring, from: number, to: number, step: number, colour = GLASS, share = 0.5): void {
  const out = shrunk(ring, -0.006);
  for (let y = from; y + step * share < to; y += step) block(faces, out, y, y + step * share, colour, null);
}

/** Two IFC, 412 m: a silver shaft that steps in towards the top, under a crown of claws. */
function ifc(faces: FlatBuilder, { ring, y }: Tower): void {
  const steps = [[0, 215, 0], [215, 290, 0.05], [290, 345, 0.1], [345, 380, 0.17]] as const;
  for (const [from, to, share] of steps) {
    const part = shrunk(ring, share);
    block(faces, part, from ? y + from : y - 2, y + to, SILVER, '#b4bfc5');
    bands(faces, part, y + from + (from ? 3 : 24), y + to - 2, 7.2, '#8fa7b4', 0.42);
  }
  const middle = middleOf(ring);
  const core = shrunk(ring, 0.3);
  block(faces, core, y + 380, y + 398, GLASS, '#9aa7ae');
  // The claws lean in over the roof.
  const claws = 28;
  const reach = Math.min(...ring.map((p) => p.distanceTo(middle))) * 0.92;
  for (let i = 0; i < claws; i++) {
    const a = (i / claws) * Math.PI * 2;
    const at = (r: number, h: number, side: number): V3 => [middle.x + Math.cos(a + side) * r, y + h, middle.y + Math.sin(a + side) * r];
    faces.quad(at(reach, 378, -0.075), at(reach, 378, 0.075), at(reach * 0.95, 400, 0.065), at(reach * 0.95, 400, -0.065), WHITE);
    faces.tri(at(reach * 0.95, 400, -0.065), at(reach * 0.95, 400, 0.065), at(reach * 0.76, 412, 0), WHITE);
  }
}

/** The ICC across the harbour, 484 m: glass that flares at the foot. */
function icc(faces: FlatBuilder): void {
  const [x, z] = place(-80, 2091);
  const ring = (half: number): Ring => {
    const cut = half * 0.72;
    const turn = 0.39;
    return ([[-half, -cut], [-cut, -half], [cut, -half], [half, -cut], [half, cut], [cut, half], [-cut, half], [-half, cut]] as const)
      .map(([a, b]) => new THREE.Vector2(x + a * Math.cos(turn) - b * Math.sin(turn), z + a * Math.sin(turn) + b * Math.cos(turn)));
  };
  const sides = [[0, 44], [22, 37], [60, 34], [330, 32.5], [470, 28.5], [484, 28]] as const;
  sides.slice(1).forEach(([to, half], i) => {
    const [from, below] = sides[i]!;
    const [low, high] = [ring(below), ring(half)];
    low.forEach((p, k) => {
      const j = (k + 1) % low.length;
      faces.quad([p.x, from, p.y], [high[k]!.x, to, high[k]!.y], [high[j]!.x, to, high[j]!.y], [low[j]!.x, from, low[j]!.y], k % 2 ? '#7f9dae' : '#93afbd');
    });
  });
  block(faces, ring(28), 478, 484, SILVER, SILVER);
  for (const y of [118, 236, 354]) block(faces, ring(34), y, y + 6, '#5c7787', null);
}

/** The Bank of China, 315 m and 367 m with its masts: a square cut into four by its diagonals, each quarter a different height. */
function bankOfChina(faces: FlatBuilder, { ring, y }: Tower): void {
  const middle = middleOf(ring);
  const HIGH = [160, 110, 210, 305];
  // The map's quarters: the one towards the harbour is the lowest, then west, east and the hill.
  const order = ring.map((p, i) => ({ i, way: Math.atan2(...(p.clone().add(ring[(i + 1) % 4]!).multiplyScalar(0.5).sub(middle).toArray() as [number, number])) }));
  const heightOf = (way: number) => (Math.abs(way) > 2.3 ? HIGH[1]! : Math.abs(way) < 0.8 ? HIGH[3]! : way < 0 ? HIGH[0]! : HIGH[2]!);
  const at = (p: THREE.Vector2, h: number, out = 0): V3 => {
    const q = p.clone().lerp(middle, -out);
    return [q.x, y + h, q.y];
  };
  const band = (p: THREE.Vector2, h0: number, q: THREE.Vector2, h1: number) => faces.quad(at(p, h0 - 1.6, 0.008), at(q, h1 - 1.6, 0.008), at(q, h1 + 1.6, 0.008), at(p, h0 + 1.6, 0.008), WHITE);
  for (const { i, way } of order) {
    const [p, q] = [ring[i]!, ring[(i + 1) % 4]!];
    const high = heightOf(way);
    faces.quad(at(p, -3), at(q, -3), at(q, high), at(p, high), i % 2 ? '#7f9fb3' : '#8eacbd');
    for (const r of [p, q]) faces.quad(at(r, -3), at(middle, -3), at(middle, high + 17), at(r, high), '#88a6b8');
    faces.tri(at(p, high), at(q, high), at(middle, high + 17), '#a5bdc9');
    for (let h = 0; h + 50 <= high; h += 50) {
      band(p, h, q, h + 50);
      band(q, h, p, h + 50);
      band(p, h + 50, q, h + 50);
    }
    for (const r of [p, q]) {
      const s = r.clone().lerp(r === p ? q : p, 0.045);
      faces.quad(at(r, 0, 0.009), at(s, 0, 0.009), at(s, high, 0.009), at(r, high, 0.009), WHITE);
    }
  }
  for (const [dx, dz] of [[-4, 3], [4, 6]] as const) turned(faces, middle.x + dx, middle.y + dz, y, [[0.9, 300], [0.9, 340], [0.2, 363]], 5, WHITE);
}

/** The barracks by the water: a tower on a narrow foot, like a bottle on its head. */
function barracks(faces: FlatBuilder, { ring, y }: Tower): void {
  const foot = shrunk(ring, 0.5);
  block(faces, shrunk(ring, -0.1), y - 1, y + 5, '#cfccc2', '#bab7ad');
  block(faces, foot, y + 4, y + 20, '#c2beb2', null);
  const low = shrunk(ring, 0);
  foot.forEach((p, i) => {
    const j = (i + 1) % foot.length;
    faces.quad([p.x, y + 18, p.y], [low[i]!.x, y + 30, low[i]!.y], [low[j]!.x, y + 30, low[j]!.y], [foot[j]!.x, y + 18, foot[j]!.y], '#b3afa3');
  });
  block(faces, low, y + 30, y + 109, '#dedacf', '#c4c0b5');
  bands(faces, low, y + 33, y + 106, 4, '#77878f', 0.45);
}

/** The government's offices at Tamar: two wings joined at the top, an open door towards the harbour. */
function government(faces: FlatBuilder, heightAt: HeightAt): void {
  const [x, z] = place(395, -392);
  const s = new Site({ x, z, dirX: 0.966, dirZ: 0.259 }, faces, heightAt);
  const [long, deep, high, wing] = [112, 30, 83, 33];
  const y = heightAt(x, z);
  for (const u of [wing / 2, long - wing / 2]) {
    s.box(u, deep / 2, y - 2, [wing, deep, high + 2], '#cbd6d9', '#b2bcbf');
    for (let h = 4; h < high - 3; h += 4.4) s.box(u, deep / 2, y + h, [wing + 0.4, deep + 0.4, 2.2], GLASS);
  }
  s.box(long / 2, deep / 2, y + high - 21, [long - 2 * wing + 0.2, deep, 21], '#cbd6d9', '#b2bcbf');
  for (let h = high - 18; h < high - 3; h += 4.4) s.box(long / 2, deep / 2, y + h, [long - 2 * wing, deep + 0.4, 2.2], GLASS);
  // The lawn runs down through the door.
  s.box(long / 2, -16, y - 1, [long - 2 * wing - 4, 90, 1.25], '#7c9a55');
}

/** City Hall of 1962: plain white concrete with long windows. */
function cityHall(faces: FlatBuilder, ring: Ring, high: number, step: number): void {
  block(faces, ring, -1, high, WHITE, '#cfcdc5');
  bands(faces, ring, 1.2, high - 0.8, step, '#687f8a', 0.55);
}

/** The Star Ferry's pier: a cream arcade under green roofs, built in 2006 after the pier of 1912, with a clock tower. */
function ferryPiers(faces: FlatBuilder, rings: Ring[]): void {
  for (const ring of rings) {
    block(faces, ring, -1, 11, CREAM, null);
    block(faces, shrunk(ring, -0.012), 5.2, 5.8, WHITE, null);
    block(faces, shrunk(ring, -0.02), 10.4, 11.3, WHITE, '#c8c4b6');
    block(faces, shrunk(ring, 0.12), 11.3, 13.4, CREAM, GREEN);
    const sign = THREE.ShapeUtils.area(ring) > 0 ? 1 : -1;
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length]!;
      const long = p.distanceTo(q);
      if (long < 7) return;
      const way = q.clone().sub(p).divideScalar(long);
      const at = (d: number, y: number): V3 => [p.x + way.x * d + way.y * 0.12 * sign, y, p.y + way.y * d - way.x * 0.12 * sign];
      const bays = Math.round(long / 4.6);
      for (let k = 0; k < bays; k++) {
        const [a, b] = [((k + 0.2) * long) / bays, ((k + 0.8) * long) / bays];
        faces.quad(at(a, 0.2), at(b, 0.2), at(b, 4), at(a, 4), DARK);
        faces.tri(at(a, 4), at(b, 4), at((a + b) / 2, 4.9), DARK);
        faces.quad(at(a, 6.6), at(b, 6.6), at(b, 9.6), at(a, 9.6), GLASS);
      }
    });
  }
  const [x, z] = place(43, 203);
  const yaw = Math.atan2(0.923, 0.385);
  const box = (y: number, wide: number, high: number, colour: string, top = colour) => faces.box([x, y, z], yaw, [wide, high, wide], colour, top);
  box(0, 7, 24, CREAM);
  box(12.5, 7.6, 0.7, WHITE);
  box(23.6, 8, 0.8, WHITE);
  box(24.4, 5.6, 3.4, CREAM);
  box(27.8, 6.2, 0.5, WHITE);
  turned(faces, x, z, 28.3, [[2.7, 0], [2.4, 1.6], [1.3, 2.9], [0.4, 3.4], [0.15, 6.4], [0, 6.6]], 8, GREEN);
  const s = new Site({ x, z, dirX: Math.sin(yaw), dirZ: Math.cos(yaw) }, faces, () => 0);
  for (let side = 0; side < 4; side++) {
    const a = (side * Math.PI) / 2;
    const on = (r: number, up: number, out: number): V3 => s.p(Math.cos(a) * out - Math.sin(a) * r, Math.sin(a) * out + Math.cos(a) * r, 19.6 + up);
    for (let k = 0; k < 12; k++) {
      const [c0, c1] = [(k / 12) * Math.PI * 2, ((k + 1) / 12) * Math.PI * 2];
      faces.tri(on(0, 0, 3.56), on(Math.cos(c0) * 2.5, Math.sin(c0) * 2.5, 3.56), on(Math.cos(c1) * 2.5, Math.sin(c1) * 2.5, 3.56), DARK);
      faces.tri(on(0, 0, 3.62), on(Math.cos(c0) * 2.2, Math.sin(c0) * 2.2, 3.62), on(Math.cos(c1) * 2.2, Math.sin(c1) * 2.2, 3.62), '#fbf8ee');
    }
    faces.quad(on(-0.13, 0, 3.68), on(0.13, 0, 3.68), on(0.13, 1.8, 3.68), on(-0.13, 1.8, 3.68), DARK);
    faces.quad(on(0, -0.13, 3.68), on(1.3, -0.13, 3.68), on(1.3, 0.13, 3.68), on(0, 0.13, 3.68), DARK);
  }
}

function wheel(faces: FlatBuilder, heightAt: HeightAt): void {
  const { middle: [x, z], across, way: [dirX, dirZ] } = WHEEL;
  const frame: Frame = { x: x - (dirX * across) / 2, z: z - (dirZ * across) / 2, dirX, dirZ };
  ferrisWheel(new Site(frame, faces, heightAt), across);
}

/** Green below, white above, with a black funnel, and pointed at both ends. */
function starFerry(faces: FlatBuilder, [x, z]: [number, number], sea: number, yaw: number): void {
  const s = new Site({ x, z, dirX: Math.sin(yaw), dirZ: Math.cos(yaw) }, faces, () => sea);
  const HULL = [[-17, 0.4], [-13, 3], [-7, 4.3], [7, 4.3], [13, 3], [17, 0.4]] as const;
  const tier = (low: number, high: number, share: number, colour: string, deck: string) =>
    HULL.slice(1).forEach(([u1, w1], i) => {
      const [u0, w0] = HULL[i]!;
      const p = (u: number, w: number, y: number): V3 => s.p(u * share, w * (share > 0.95 ? 1 : 0.94), sea + y);
      for (const side of [-1, 1]) faces.quad(p(u0, w0 * side, low), p(u1, w1 * side, low), p(u1, w1 * side, high), p(u0, w0 * side, high), colour);
      faces.quad(p(u0, -w0, high), p(u1, -w1, high), p(u1, w1, high), p(u0, w0, high), deck);
    });
  tier(-0.5, 2.6, 1, GREEN, '#8b7a5c');
  tier(2.6, 3.4, 0.94, WHITE, WHITE);
  tier(3.4, 4.6, 0.9, DARK, DARK);
  tier(4.6, 5.2, 0.94, WHITE, '#d9d5c6');
  tier(5.2, 6.4, 0.72, DARK, DARK);
  tier(6.4, 6.8, 0.78, WHITE, '#d9d5c6');
  for (const u of [-9.5, 9.5]) s.box(u, 0, sea + 5.2, [2.4, 2.8, 2.4], WHITE);
  s.box(0, 0, sea + 6.8, [1.8, 1.5, 3.6], '#26292c');
}

/** An old sailing junk for the visitors: a dark wooden hull with a high stern, and three red sails with battens. */
function junk(faces: FlatBuilder, [x, z]: [number, number], sea: number, yaw: number): void {
  const s = new Site({ x, z, dirX: Math.sin(yaw), dirZ: Math.cos(yaw) }, faces, () => sea);
  const HULL = [[-11, 2.4, 5], [-7, 3, 3.4], [0, 3.2, 2.2], [7, 2.4, 2.5], [11.5, 0.8, 3.7]] as const;
  HULL.slice(1).forEach(([u1, w1, h1], i) => {
    const [u0, w0, h0] = HULL[i]!;
    for (const side of [-1, 1]) faces.quad(s.p(u0, w0 * side * 0.7, sea - 0.5), s.p(u1, w1 * side * 0.7, sea - 0.5), s.p(u1, w1 * side, sea + h1), s.p(u0, w0 * side, sea + h0), '#5d3a24');
    faces.quad(s.p(u0, -w0, sea + h0), s.p(u1, -w1, sea + h1), s.p(u1, w1, sea + h1), s.p(u0, w0, sea + h0), '#a07a4c');
  });
  faces.quad(s.p(-11, -1.7, sea - 0.5), s.p(-11, 1.7, sea - 0.5), s.p(-11, 2.4, sea + 5), s.p(-11, -2.4, sea + 5), '#6d472d');
  s.box(-7.5, 0, sea + 3.4, [5, 4, 2], '#7a5232', '#c9b48a');
  for (const [u, high, wide] of [[-7.5, 11, 4.5], [0, 17, 8], [7.5, 13, 6]] as const) {
    s.box(u, 0, sea + 2, [0.3, 0.3, high + 1], '#6b4a2e');
    // Fuller towards the stern, with a peak that slopes up to the mast.
    const N = 5;
    for (let k = 0; k < N; k++) {
      const row = (t: number): [V3, V3] => [s.p(u + wide * 0.22, 0.2, sea + 4 + (high - 2) * t * 0.94), s.p(u - wide * (0.78 - 0.45 * t * t), 0.9, sea + 3.6 + (high - 2) * t)];
      const [[a, b], [c, d]] = [row(k / N), row((k + 1) / N - 0.015)];
      faces.quad(a, b, d, c, k % 2 ? '#b3261f' : '#c43127');
    }
  }
}

/** Jardine House, 1973: the first tall one in town, with nearly 1,800 round windows, worked out per pixel. */
function jardineHouse({ ring, y }: Tower): THREE.Mesh {
  const HIGH = 178.5;
  /** From one window to the next, across and up (m). */
  const STEP = 3.45;
  const [positions, places, uvs]: [number[], number[], number[]] = [[], [], []];
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]!;
    const long = p.distanceTo(q);
    // Whole windows only, and none on the cut corners.
    const across = long > 12 ? Math.round(long / STEP) : 0;
    const add = (at: THREE.Vector2, h: number, u: number) => {
      positions.push(at.x, y + h, at.y);
      uvs.push(across ? u * across : -1, h / STEP);
      places.push(across ? 1 : 0);
    };
    for (const [at, h, u] of [[p, -2, 0], [q, HIGH, 1], [q, -2, 1], [p, -2, 0], [p, HIGH, 0], [q, HIGH, 1]] as const) add(at, h, u);
  });
  for (const face of THREE.ShapeUtils.triangulateShape(ring, []))
    for (const n of [...face].reverse()) {
      positions.push(ring[n]!.x, y + HIGH, ring[n]!.y);
      uvs.push(-1, 0);
      places.push(0);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('windows', new THREE.Float32BufferAttribute(places, 1));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: '#dcdad1', roughness: 0.6, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float windows;\nvarying vec3 vRound;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRound = vec3(uv, windows);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRound;')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        if (vRound.z > 0.5 && vRound.y > 3.0 && vRound.y < 51.0) {
          float wide = max(fwidth(vRound.x), fwidth(vRound.y));
          float pane = clamp((0.29 - length(fract(vRound.xy) - 0.5)) / max(wide, 1e-4) + 0.5, 0.0, 1.0);
          // Far away they run into one even shade.
          pane = mix(pane, 0.264, smoothstep(0.25, 0.7, wide));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.19, 0.24), pane * 0.85);
        }`,
      );
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'City';
  return mesh;
}

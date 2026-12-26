/**
 * What stands on the horizon: hills, snowy peaks, a volcano or a city. It comes along with the
 * camera, so it is always as far away. After RallyX Manager (src/track/backdrop.ts, city.ts, mexico.ts).
 */
import * as THREE from 'three';
import { createRng } from '../../../../shared/rng';
import { FlatBuilder, hash2, type V3 } from './build';
import type { Horizon, Look } from './looks';
import { towardsSun } from './sunset';

const SUN = new THREE.Vector3(-0.55, 0.75, 0.4).normalize();
const TURN = Math.PI * 2;
/** Feet of the hills lie this far under the lowest ground, and are hidden in the haze (m). */
const FOOT = -60;

/** `bearing` in degrees from north, clockwise. North is -z. */
const towards = (bearing: number, distance: number): [x: number, z: number] => {
  const a = (bearing / 360) * TURN;
  return [Math.sin(a) * distance, -Math.cos(a) * distance];
};

export function buildHorizon({ palette, horizon = {}, evening }: Look): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const faces = new FlatBuilder();
  if (horizon.volcano !== undefined) volcano(faces, towards(horizon.volcano, 3300));
  if (horizon.peaks) peaks(faces, horizon.peaks);
  if (horizon.tvTower !== undefined) tvTower(faces, towards(horizon.tvTower, 2300));
  if (horizon.minaret !== undefined) minaret(faces, towards(horizon.minaret, 2300));
  if (horizon.city) city(faces, horizon.city);
  if (palette.relief > 0) hills(faces, palette.hills, palette.relief, horizon.hills);

  const geometry = faces.build();
  bake(geometry, new THREE.Color(palette.sky), evening ? new THREE.Vector3(...towardsSun(evening)) : SUN);
  // Lit and hazed already: it has to end up in exactly the colour of the sky.
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    fog: false,
    toneMapped: false,
    transparent: true,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Horizon';
  // Before anything else that is see-through, such as the clouds when it rains.
  mesh.renderOrder = -4;
  mesh.frustumCulled = false;
  return mesh;
}

/** Works out the light on every face, and lets it fade into the sky towards the ground. */
function bake(geometry: THREE.BufferGeometry, sky: THREE.Color, sun: THREE.Vector3): void {
  const { position, normal, color } = geometry.attributes as Record<string, THREE.BufferAttribute>;
  const c = new THREE.Color();
  const n = new THREE.Vector3();
  for (let i = 0; i < position!.count; i++) {
    n.fromBufferAttribute(normal!, i);
    if (n.y < 0) n.negate();
    c.fromBufferAttribute(color!, i).multiplyScalar(0.72 + 0.42 * Math.max(0, n.dot(sun)));
    const angle = position!.getY(i) / Math.hypot(position!.getX(i), position!.getZ(i));
    c.lerp(sky, THREE.MathUtils.lerp(0.95, 0.3, THREE.MathUtils.smoothstep(angle, 0, 0.1)));
    color!.setXYZ(i, c.r, c.g, c.b);
  }
}

function hills(faces: FlatBuilder, colours: readonly string[], relief: number, only: Horizon['hills']): void {
  const rng = createRng(11);
  const COUNT = 30;
  for (let i = 0; i < COUNT; i++) {
    const a = (i / COUNT) * TURN + rng() * 0.2;
    const d = 2100 + rng() * 800;
    const h = (160 + rng() * 300) * relief;
    const r = 420 + rng() * 380;
    const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
    const bearing = ((a / TURN) * 360 + 90) % 360;
    // From 290 to 70 goes round by the north.
    if (only && (only.from < only.to ? bearing < only.from || bearing > only.to : bearing < only.from && bearing > only.to)) continue;
    const [px, pz] = [x + (rng() - 0.5) * 120, z + (rng() - 0.5) * 120];
    // A foot, a rounded shoulder and a top.
    const N = 9;
    const ring = (k: number, f: number, y: number): V3 => {
      const b = ((k % N) / N) * TURN;
      const q = r * f * (0.75 + hash2(i, k % N) * 0.5);
      return [px + (x - px) * f + Math.cos(b) * q, y, pz + (z - pz) * f + Math.sin(b) * q];
    };
    for (let k = 0; k < N; k++) {
      const shade = new THREE.Color(colours[i % colours.length]).offsetHSL(0, 0, (hash2(i, k + 9) - 0.5) * 0.05);
      const up = (j: number) => h * (0.55 + hash2(i, (j % N) + 20) * 0.2);
      faces.quad(ring(k + 1, 1, FOOT), ring(k, 1, FOOT), ring(k, 0.5, up(k)), ring(k + 1, 0.5, up(k + 1)), shade);
      faces.tri(ring(k + 1, 0.5, up(k + 1)), ring(k, 0.5, up(k)), [px, h, pz], shade);
    }
  }
}

function peaks(faces: FlatBuilder, { height, from, to, apart = 18 }: NonNullable<Horizon['peaks']>): void {
  const rng = createRng(1811);
  const [rock, wood, snow] = ['#6d7a8c', '#5a7568', '#f7fafd'];
  const count = Math.max(3, Math.round((to - from) / apart));
  for (const [distance, share] of [
    [3700, 1],
    [3100, 0.62],
  ] as const)
    for (let i = 0; i < count; i++) {
      const seed = i + distance;
      const [px, pz] = towards(from + ((i + 0.5 + (rng() - 0.5) * 0.7) / count) * (to - from), distance);
      const h = height * share * (0.6 + 0.4 * rng());
      const r = height * 0.95 * (0.8 + rng() * 0.45);
      const N = 9;
      // Ridges stand out from the peak and gullies cut in, in turn.
      const at = (k: number, f: number, y: number): V3 => {
        const b = ((k % N) / N) * TURN + seed;
        const q = r * f * (k % N % 2 ? 0.74 : 1.12) * (0.85 + hash2(seed, k % N) * 0.3);
        return [px + Math.cos(b) * q, y + (f < 1 ? (hash2(seed + 7, k % N) - 0.5) * h * 0.13 : 0), pz + Math.sin(b) * q];
      };
      const bands = [
        [1, FOOT],
        [0.55, h * 0.3],
        [0.27, h * 0.63],
        [0.1, h * 0.87],
      ] as const;
      const colour = (y: number, k: number) => {
        const line = height * (0.3 + 0.14 * hash2(seed, k + 30));
        const base = y > line ? (hash2(seed, k + 60) < 0.13 ? rock : snow) : y > height * 0.14 ? rock : wood;
        return new THREE.Color(base).offsetHSL(0, 0, (hash2(seed, k + 90) - 0.5) * 0.05);
      };
      for (let k = 0; k < N; k++) {
        for (let b = 0; b + 1 < bands.length; b++) {
          const [[f0, y0], [f1, y1]] = [bands[b]!, bands[b + 1]!];
          faces.quad(at(k + 1, f0, y0), at(k, f0, y0), at(k, f1, y1), at(k + 1, f1, y1), colour((y0 + y1) / 2, k * 4 + b));
        }
        const [f, y] = bands[3];
        faces.tri(at(k + 1, f, y), at(k, f, y), [px, h, pz], colour(h, k * 4 + 3));
      }
    }
}

/** A snow-capped volcano. */
function volcano(faces: FlatBuilder, [cx, cz]: [number, number]): void {
  const [H, R, N] = [760, 1700, 34];
  const profile = [
    [1, 0],
    [0.74, 0.12],
    [0.5, 0.32],
    [0.3, 0.6],
    [0.16, 0.85],
    [0.085, 1],
    [0.05, 0.97],
  ] as const;
  const at = (k: number, r: number): V3 => {
    const a = ((k % N) / N) * TURN;
    const [f, h] = profile[r]!;
    const q = R * f * (0.93 + hash2(k % N, 5) * 0.14);
    const rough = r > 0 ? 1 + (hash2(k % N, r + 9) - 0.5) * 0.05 : 1;
    return [cx + Math.cos(a) * q, FOOT + h * H * rough, cz + Math.sin(a) * q];
  };
  const bands = ['#7f98a6', '#6f8898', '#5f7688', '#e6ecf1', '#f4f7fa', '#c9d2da'];
  for (let k = 0; k < N; k++)
    for (let r = 0; r + 1 < profile.length; r++) {
      // The snow ends in tongues.
      const bare = r === 3 && hash2(k, 21) > 0.55;
      const c = new THREE.Color(bare ? '#6b7f90' : bands[r]).offsetHSL(0, 0, (hash2(k, r + 30) - 0.5) * 0.035);
      faces.quad(at(k + 1, r), at(k, r), at(k, r + 1), at(k + 1, r + 1), c);
    }
}

/** As high as it looks from 4.8 km away: a thin concrete shaft, a steel ball, and a red and white mast. */
function tvTower(faces: FlatBuilder, [cx, cz]: [number, number]): void {
  const H = (368 * 2300) / 4800;
  const N = 8;
  const profile = [[0.044, -0.3, '#a9adad'], [0.02, 0.2, '#a9adad'], [0.013, 0.54, '#b4b8b8'], [0.045, 0.565, '#8d979d'], [0.045, 0.6, '#aab4b9'], [0.012, 0.63, '#8d979d'], [0.009, 0.7, '#c95a4c'], [0.007, 0.8, '#e6e6e2'], [0.005, 0.9, '#c95a4c'], [0.002, 1, '#e6e6e2']] as const;
  const at = (k: number, r: number, y: number): V3 => [cx + Math.cos((k / N) * TURN) * r * H, y * H, cz + Math.sin((k / N) * TURN) * r * H];
  profile.slice(1).forEach(([r1, y1, colour], i) => {
    const [r0, y0] = profile[i]!;
    for (let k = 0; k < N; k++) faces.quad(at(k + 1, r0, y0), at(k, r0, y0), at(k, r1, y1), at(k + 1, r1, y1), colour);
  });
}

/** The Koutoubia, 77 m high and 4.9 km away, over the roofs of the old town: a square tower, a smaller one on it and three copper balls. */
function minaret(faces: FlatBuilder, [x, z]: [number, number]): void {
  const M = 2300 / 4870;
  const stage = (from: number, to: number, wide: number, colour: string) => faces.box([x, from * M, z], 0.2, [wide * M, (to - from) * M, wide * M], colour);
  stage(-30, 57, 12.8, '#b9825f');
  stage(50, 54, 13.2, '#5f9a92');
  stage(57, 69, 6.8, '#b9825f');
  stage(69, 77, 1.6, '#c89a4a');
}

function city(
  faces: FlatBuilder,
  { bearing, spread, towers, height }: { bearing: number; spread: number; towers: number; height: number },
): void {
  const paints = ['#8f9aa6', '#a7afb6', '#7f8c99', '#b3b1aa', '#6f8296', '#9a948c'];
  for (let i = 0; i < towers; i++) {
    // Most of them, and the highest, near the middle.
    const off = (hash2(i, 1) + hash2(i, 2) - 1) * spread;
    const [x, z] = towards(bearing + off, 2300 + hash2(i, 3) * 500);
    const tall = height * (0.3 + 0.7 * hash2(i, 4)) * (1 - 0.6 * Math.abs(off / spread));
    const [w, d] = [28 + hash2(i, 5) * 34, 28 + hash2(i, 6) * 34];
    const colour = paints[i % paints.length]!;
    const block = (from: number, to: number, share: number) =>
      faces.box([x, from, z], hash2(i, 7) * 3, [w * share, to - from, d * share], colour, '#c4c8ca');
    block(FOOT, tall * 0.8, 1);
    if (hash2(i, 8) > 0.4) block(tall * 0.8, tall, 0.7);
    if (hash2(i, 9) > 0.8) block(tall, tall * 1.18, 0.08);
  }
}

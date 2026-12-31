/**
 * Black Rocks Valley, an invented circuit among the Pedras Negras de Pungo Andongo in Angola: dark round
 * monoliths that stand up out of the savanna, and the red, fluted earth of a gully round the Queda.
 * Where each rock stands is our own choice, given as a place on the lap and metres to its right.
 */
import * as THREE from 'three';
import type { Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import { FlatBuilder, hash2, type V3 } from './build';

const ROCK = ['#3a3532', '#35302d', '#3f3935', '#38332f'];
/** Where rain runs down them, and their sunlit tops. */
const STREAK = '#4f4842';
const CAP = '#57514a';
const SCRUB = ['#4f6a35', '#5d7a3d', '#6f8444'];
const EARTH = ['#9c4428', '#b65a33', '#cb8250', '#e3c99c'];
/** A rock stays this far from the middle of the lap (m): behind the barrier, with room for the people there. */
const CLEAR = 34;

/** A rock: metres from the start line, metres right of the lap there, its radius and its height. */
type Rock = [s: number, right: number, radius: number, height: number];

const ROCKS: Rock[] = [
  // The Olho da Agulha: the road climbs between two of them.
  [1010, -62, 30, 78],
  [1090, 66, 34, 96],
  [1150, -74, 26, 58],
  [1200, 96, 22, 44],
  // Pedra Grande, inside the lap between the needle and the Miradouro.
  [1120, 190, 95, 150],
  [1010, 250, 60, 105],
  [1230, 250, 55, 88],
  // North of the needle, the range runs on.
  [1050, -170, 70, 120],
  [900, -150, 42, 70],
  [1210, -190, 52, 92],
  [1330, -160, 36, 60],
  // Behind Turn 1 and its wide run-off.
  [660, -150, 58, 96],
  [730, -120, 34, 52],
  [560, -210, 44, 74],
  // Round the Espinhaço, where the road goes over the crests between them.
  [1560, 70, 24, 40],
  [1700, -64, 22, 36],
  [1850, 68, 26, 46],
  [1960, -120, 48, 82],
  [1640, -150, 40, 66],
  // Over the Planalto and above the Queda.
  [2300, -110, 46, 76],
  [2480, -150, 62, 104],
  [2250, 120, 30, 48],
  // Behind the terraces of the Anfiteatro.
  [3330, -190, 66, 100],
  [3180, -160, 38, 58],
  [3520, -170, 44, 70],
  // The Miradouro looks out past this one.
  [3960, -110, 40, 72],
  // Along the Descida and behind the Fundo.
  [4500, 130, 44, 70],
  [4380, -120, 30, 46],
  [4990, -170, 60, 98],
  [5080, -110, 30, 44],
  // The Curva da Rainha turns round the last of them.
  [5200, 165, 46, 84],
  [5600, 150, 36, 56],
  [5450, -200, 52, 80],
];

export interface PedrasNegras {
  meshes: THREE.Mesh[];
  solids: Solid[];
}

export function buildPedrasNegras(track: Track): PedrasNegras | null {
  if (track.def.id !== 'pedras-negras') return null;
  const { main } = track.paths;
  const roads = [...track.routes.map((id) => track.paths[id]!), ...Object.values(track.otherRoads)];
  /** How far a place is from the nearest road (m). */
  const away = (x: number, z: number) => Math.min(...roads.map((road) => road.project(x, z).dist));
  const rocks = new FlatBuilder();
  const earth = new FlatBuilder();

  const place = (s: number, right: number): [number, number] => main.pointAt(main.wrap(s), right);
  /** One lobe of rock. It is as big as asked, or as big as fits beside the road. */
  const lobe = (x: number, z: number, radius: number, height: number, seed: number) => {
    const fits = Math.min(radius, away(x, z) - CLEAR);
    if (fits < 8) return;
    const high = height * 1.25 * (fits / radius) ** 0.6;
    const y = track.heightAt(x, z) - 5;
    const [SIDES, RINGS] = [12, 7];
    const phase = [0, 1, 2, 3].map((k) => hash2(seed, k) * Math.PI * 2);
    /** Round shoulders and a flat dome, with a few bulges and a lean. */
    const at = (ring: number, i: number): V3 => {
      const t = ring / RINGS;
      const a = (i / SIDES) * Math.PI * 2;
      const bulge = 1 + 0.16 * Math.sin(2 * a + phase[0]!) + 0.1 * Math.sin(3 * a + phase[1]! + t * 2) + 0.06 * Math.sin(5 * a + phase[2]!);
      const rough = 0.93 + 0.14 * hash2(seed * 17 + ring, i % SIDES);
      const r = fits * Math.cos(t ** 2.4 * Math.PI * 0.5) ** 0.5 * (1.1 - 0.14 * t) * bulge * rough;
      const lean = (t * fits * 0.18);
      return [x + Math.cos(a) * r + Math.cos(phase[3]!) * lean, y + high * t ** 0.85 + 5 * t, z + Math.sin(a) * r + Math.sin(phase[3]!) * lean];
    };
    const top: V3 = [x + Math.cos(phase[3]!) * fits * 0.18, y + high + 5, z + Math.sin(phase[3]!) * fits * 0.18];
    for (let ring = 0; ring < RINGS - 1; ring++)
      for (let i = 0; i < SIDES; i++) {
        // Streaks run down a whole side; the shoulders catch the light.
        const colour = hash2(seed * 31, i) > 0.78 ? STREAK : ring >= RINGS - 2 && hash2(seed * 5 + ring, i) < 0.45 ? CAP : ROCK[Math.floor(hash2(seed + i, ring * 7) * ROCK.length)]!;
        rocks.quad(at(ring, i), at(ring + 1, i), at(ring + 1, i + 1), at(ring, i + 1), colour);
      }
    for (let i = 0; i < SIDES; i++) rocks.tri(at(RINGS - 1, i), top, at(RINGS - 1, i + 1), hash2(seed, i + 40) < 0.5 ? CAP : ROCK[2]!);
    // Bush at its foot.
    const bushes = Math.round(fits / 5);
    for (let k = 0; k < bushes; k++) {
      const a = (k + hash2(seed, k + 60)) * ((Math.PI * 2) / bushes);
      const [bx, bz] = [x + Math.cos(a) * fits * 1.12, z + Math.sin(a) * fits * 1.12];
      if (away(bx, bz) < CLEAR - 6) continue;
      const size = 2.5 + hash2(seed, k + 80) * 3.5;
      cone(rocks, bx, track.heightAt(bx, bz) - 0.5, bz, size, size * 1.3, 5, [SCRUB[k % SCRUB.length]!], seed + k);
    }
  };
  ROCKS.forEach(([s, right, radius, height], n) => {
    const [x, z] = place(s, right);
    lobe(x, z, radius, height, n + 1);
    // A big one is a massif: shoulders beside the dome.
    const more = radius > 50 ? 3 : radius > 32 ? 2 : radius > 24 ? 1 : 0;
    for (let k = 0; k < more; k++) {
      const a = hash2(n, k + 5) * Math.PI * 2;
      const share = 0.45 + hash2(n, k + 9) * 0.3;
      lobe(x + Math.cos(a) * radius * 0.85, z + Math.sin(a) * radius * 0.85, radius * share, height * (share - 0.1), n * 13 + k + 100);
    }
  });
  // Boulders that rolled off them, all over the valley.
  const [x0, z0, x1, z1] = track.bounds();
  for (let n = 0; n < 260; n++) {
    const [x, z] = [x0 - 500 + hash2(n, 1) * (x1 - x0 + 1000), z0 - 500 + hash2(n, 2) * (z1 - z0 + 1000)];
    const far = away(x, z);
    if (far < CLEAR + 4) continue;
    const big = far > 320 && hash2(n, 3) < 0.3;
    const radius = big ? 40 + hash2(n, 4) * 70 : 3 + hash2(n, 4) ** 2 * 11;
    lobe(x, z, radius, radius * (big ? 1.3 + hash2(n, 5) * 0.5 : 0.9 + hash2(n, 5) * 0.7), n + 500);
  }

  // The gully: fins of red earth with pale tops, worn into flutes, on both sides of the drop and round the bowl.
  for (let s = 2540; s < 3260; s += 9)
    for (const side of [-1, 1])
      for (let row = 0; row < 3; row++) {
        const n = Math.round(s) * 3 + row;
        const right = side * (CLEAR + 6 + row * 13 + hash2(n, side + 2) * 9);
        const [x, z] = place(s + hash2(n, 7) * 6, right);
        if (away(x, z) < CLEAR) continue;
        // Gaps in it, and it runs out at both ends.
        const ends = Math.min(1, (s - 2540) / 90, (3260 - s) / 90);
        if (hash2(n, 9) > 0.35 + 0.5 * ends) continue;
        const high = (4 + row * 4 + hash2(n, 11) * 8) * (0.5 + 0.5 * ends);
        cone(earth, x, track.heightAt(x, z) - 1.5, z, 7 + row * 2 + hash2(n, 13) * 5, high, 4, EARTH, n);
      }

  const meshOf = (faces: FlatBuilder, name: string, roughness: number) => {
    const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness, flatShading: true, side: THREE.DoubleSide }));
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };
  const meshes = [meshOf(rocks, 'BlackRocks', 0.92), meshOf(earth, 'RedEarth', 1)];
  return { meshes, solids: meshes.map((mesh) => ({ positions: (mesh.geometry.attributes.position as THREE.BufferAttribute).array, index: null })) };
}

/** A pointed heap with a few sides, in bands of colour from the ground up. */
function cone(faces: FlatBuilder, x: number, y: number, z: number, radius: number, height: number, sides: number, colours: readonly string[], seed: number): void {
  const turn = hash2(seed, 21) * Math.PI;
  const at = (band: number, i: number): V3 => {
    const t = band / colours.length;
    const a = turn + (i / sides) * Math.PI * 2;
    const r = radius * (1 - t) ** 0.6 * (0.7 + 0.6 * hash2(seed + (i % sides), 23 + band));
    return [x + Math.cos(a) * r, y + height * t, z + Math.sin(a) * r];
  };
  colours.forEach((colour, band) => {
    for (let i = 0; i < sides; i++) {
      if (band === colours.length - 1) faces.tri(at(band, i), [x, y + height, z], at(band, i + 1), colour);
      else faces.quad(at(band, i), at(band + 1, i), at(band + 1, i + 1), at(band, i + 1), colour);
    }
  });
}

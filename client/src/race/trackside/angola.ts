/**
 * What makes Black Rocks Valley Angolan, beside its rocks: the Cuca bar as the VIP lounge (after the one at RallyX
 * Manager's Angola track, src/track/luandaStreet.ts there, built again for this place), baobabs, round thatched
 * jangos, samakaka cloth on the walls of the big stops, the flag, blue and white minibus taxis, and a giant sable
 * antelope, which lives only here in Malanje. Cuca is a real beer brand; its label is drawn in code.
 */
import * as THREE from 'three';
import { barriersOf, type Track } from 'race-manager-3d-engine';
import { runoff } from '../../../../rules/openwheel/runoff';
import { FlatBuilder, hash2, Site, type V3 } from './build';
import { turned } from './landmarks';
import type { Room } from './room';

const BAR_YELLOW = '#f4b81a';
const BAR_YELLOW_DEEP = '#dda312';
const MAROON = '#7c1a1c';
const THATCH = ['#b89a5a', '#a88a4e', '#c4a566'];
const SKIN = ['#5a3a28', '#6b4630', '#4a2f20', '#7a5238'];
const CLOTHES = ['#cc092f', '#ffcb00', '#f3efe4', '#1d1d1f', '#2f7d46', '#1f56a8', '#e2762c'];

/** A board that angolaPaint.ts paints, by its name, where there is a page to draw on. Corners: bottom left, bottom right, top right, top left, as you read it. */
function board(name: string, [a, b, c, d]: [V3, V3, V3, V3], _later: null, cutOut = false): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: cutOut ? '#e3a81f' : BAR_YELLOW, roughness: 0.85, side: THREE.DoubleSide, alphaTest: cutOut ? 0.5 : 0 }));
  mesh.name = name;
  mesh.receiveShadow = true;
  return mesh;
}

/** @param room where things stand: what is built here is taken out of it, so that no tree or stand comes there */
export function buildAngola(track: Track, room: Room): THREE.Object3D[] {
  if (track.def.id !== 'pedras-negras') return [];
  const { main } = track.paths;
  const faces = new FlatBuilder();
  const boards: THREE.Mesh[] = [];
  const heightAt = (x: number, z: number) => track.heightAt(x, z);
  const roads = [...track.routes.map((id) => track.paths[id]!), ...Object.values(track.otherRoads)];
  const away = (x: number, z: number) => Math.min(...roads.map((road) => road.project(x, z).dist));

  /** A site beside the lap: its front runs along the road, `gap` m right of its middle, and it is `long` m. Its depth goes away from the road. */
  const siteAt = (s: number, right: number, long: number): Site => {
    const side = Math.sign(right);
    const [ax, az] = main.pointAt(main.wrap(s - (side * long) / 2), right);
    const [bx, bz] = main.pointAt(main.wrap(s + (side * long) / 2), right);
    const l = Math.hypot(bx - ax, bz - az);
    return new Site({ x: ax, z: az, dirX: (bx - ax) / l, dirZ: (bz - az) / l }, faces, heightAt);
  };

  /** Someone standing there. */
  const person = (x: number, y: number, z: number, n: number) => {
    faces.box([x, y, z], hash2(n, 1) * 6, [0.42, 0.78, 0.3], '#2b2b30');
    faces.box([x, y + 0.78, z], hash2(n, 1) * 6, [0.5, 0.62, 0.32], CLOTHES[Math.floor(hash2(n, 2) * CLOTHES.length)]!);
    faces.box([x, y + 1.4, z], hash2(n, 1) * 6, [0.24, 0.26, 0.24], SKIN[Math.floor(hash2(n, 3) * SKIN.length)]!);
  };

  /** A baobab: a swollen grey trunk, a few thick arms and little leaf. */
  const baobab = (x: number, z: number, high: number, n: number) => {
    room.take(x, z, high * 0.45);
    const y = heightAt(x, z) - 0.5;
    const r = high * 0.17;
    turned(faces, x, z, y, [[r * 1.25, 0], [r * 1.05, high * 0.12], [r, high * 0.4], [r * 0.82, high * 0.58], [r * 0.5, high * 0.68], [0, high * 0.72]], 8, hash2(n, 4) < 0.5 ? '#8d8378' : '#978c7f');
    const arms = 5 + Math.floor(hash2(n, 5) * 3);
    for (let k = 0; k < arms; k++) {
      const a = ((k + hash2(n, k + 6) * 0.6) / arms) * Math.PI * 2;
      const reach = high * (0.28 + 0.14 * hash2(n, k + 20));
      const from: V3 = [x + Math.cos(a) * r * 0.5, y + high * 0.6, z + Math.sin(a) * r * 0.5];
      const to: V3 = [x + Math.cos(a) * reach, y + high * (0.82 + 0.16 * hash2(n, k + 30)), z + Math.sin(a) * reach];
      limb(faces, from, to, r * 0.3, '#857b70');
      turned(faces, to[0], to[2], to[1] - high * 0.03, [[high * 0.02, 0], [high * 0.1, high * 0.04], [high * 0.07, high * 0.1], [0, high * 0.13]], 5, k % 2 ? '#5d7a3d' : '#6f8444');
    }
  };

  /** A jango: the round, open meeting house under a pointed thatched roof. */
  const jango = (x: number, z: number, r: number, n: number) => {
    room.take(x, z, r * 1.3 + 3);
    const y = heightAt(x, z);
    turned(faces, x, z, y - 0.6, [[r + 0.5, 0], [r + 0.5, 0.85], [0, 0.85]], 12, '#b9a98d');
    turned(faces, x, z, y + 0.25, [[r * 0.98, 0], [r * 0.98, 0.9], [r * 0.9, 0.9]], 12, '#d9c7a2');
    for (let k = 0; k < 8; k++) {
      const a = ((k + 0.5) / 8) * Math.PI * 2;
      faces.box([x + Math.cos(a) * r * 0.94, y + 0.25, z + Math.sin(a) * r * 0.94], -a, [0.28, 3, 0.28], '#6b4a2e');
    }
    turned(faces, x, z, y + 3, [[r * 1.3, 0], [r * 0.75, r * 0.55], [r * 0.25, r * 1.05], [0, r * 1.45]], 12, THATCH[n % THATCH.length]!);
    turned(faces, x, z, y + 3 + r * 1.05, [[r * 0.32, 0], [r * 0.2, r * 0.12], [0, r * 0.5]], 6, '#8f7440');
    for (let k = 0; k < 5; k++) {
      const a = hash2(n, k + 40) * Math.PI * 2;
      person(x + Math.cos(a) * r * 0.5, y + 0.25, z + Math.sin(a) * r * 0.5, n * 9 + k);
    }
  };

  /** A candongueiro: the blue and white minibus taxi. */
  const minibus = (site: Site, u: number, v: number, y: number) => {
    site.box(u, v, y + 0.35, [2, 5, 0.95], '#2f8fd0');
    site.box(u, v, y + 1.3, [2, 5, 0.85], '#f3f1ea', '#e7e4da');
    site.box(u, v - 2.52, y + 1.35, [1.7, 0.06, 0.6], '#2a3138');
    for (const side of [-1.02, 1.02]) site.box(u + side, v + 0.2, y + 1.4, [0.06, 3.6, 0.5], '#2a3138');
    for (const du of [-0.9, 0.9]) for (const dv of [-1.6, 1.6]) site.box(u + du, v + dv, y, [0.3, 0.75, 0.75], '#1b1b1d');
  };

  /** A flag on a pole, flying downwind along +x. */
  const flagOn = (x: number, z: number, high: number, wide: number) => {
    const y = heightAt(x, z);
    faces.box([x, y - 0.5, z], 0, [wide * 0.04 + 0.12, high + 0.5, wide * 0.04 + 0.12], '#d8d8d4');
    const [top, low] = [y + high - 0.2, y + high - 0.2 - wide * 0.66];
    boards.push(board('AngolaFlag', [[x + 0.1, low, z], [x + 0.1 + wide, low, z + wide * 0.12], [x + 0.1 + wide, top, z + wide * 0.12], [x + 0.1, top, z]], null));
  };

  // --- The Cuca bar: the VIP lounge inside the Curva da Rainha, looking at the stop for the Fundo and the run onto the straight.
  const [LONG, DEEP] = [36, 23];
  const bar = siteAt(5150, 34, LONG);
  room.takeRect({ ...bar.frame, x: bar.at(-4, -6)[0], z: bar.at(-4, -6)[1] }, LONG + 8, DEEP + 22, 3);
  cucaBar(bar, LONG, DEEP, faces, boards, person);
  // Its car park: minibus taxis in a row behind it, and two jangos for shade beside it.
  const lot = bar.ground(-2, LONG + 2, DEEP + 3, DEEP + 12).hi;
  bar.box(LONG / 2, DEEP + 8, lot - 0.7, [LONG + 6, 12, 0.76], '#8d7a60', '#a08a6a');
  for (let k = 0; k < 9; k++) if (k !== 4) minibus(bar, 3 + k * 3.7, DEEP + 7.5 + hash2(k, 50) * 0.8, lot + 0.06);
  jango(...bar.at(-10, 9), 4.6, 1);
  jango(...bar.at(LONG + 10, 9), 4.6, 2);

  // The flags of Angola in a row before the bar, and a very big one on the hill of the Miradouro.
  // They stand on the terrace's own front edge, behind the barrier: a row before the bar stood on the run-off of the bend.
  for (let k = 0; k < 4; k++) flagOn(...bar.at(k * (LONG / 3), 0.4), 12, 4.8);
  const [mx, mz] = main.pointAt(3964, 60);
  if (away(mx, mz) > 30) flagOn(mx, mz, 42, 15);

  // The palanca negra gigante, cut out of steel plate, beside the Descida: it stands across the road's way, so the cars drive at it.
  {
    const [from, to] = [main.pointAt(4712, 32), main.pointAt(4712, 56)];
    const s = new Site({ x: to[0], z: to[1], dirX: (from[0] - to[0]) / 24, dirZ: (from[1] - to[1]) / 24 }, faces, heightAt);
    const y = s.ground(0, 24, -3, 3).hi;
    room.takeRect({ ...s.frame, x: s.at(0, -6)[0], z: s.at(0, -6)[1] }, 24, 12, 4);
    s.box(12, 0, y - 1.5, [24, 5, 3.4], '#d9c7a2', '#e6d7b6');
    boards.push(board('Palanca', [s.p(23, 0, y + 0.1), s.p(1, 0, y + 0.1), s.p(1, 0, y + 22.1), s.p(23, 0, y + 22.1)], null, true));
  }

  // Jangos where people watch: above the bowl, at the Miradouro and by the Queda.
  const spots: [number, number][] = [[3360, -46], [3440, -50], [3900, 44], [2600, 44], [1330, -44], [4930, 46]];
  spots.forEach(([s, right], n) => {
    const [x, z] = main.pointAt(s, right);
    if (away(x, z) > 30) jango(x, z, 4 + hash2(n, 60) * 1.5, n + 3);
  });

  // Baobabs: a very old one inside the Miradouro, and others alone on the plain.
  {
    const [x, z] = main.pointAt(3990, 95);
    if (away(x, z) > 40) baobab(x, z, 26, 0);
  }
  const [x0, z0, x1, z1] = track.bounds();
  for (let n = 1, grown = 0; n < 400 && grown < 34; n++) {
    const [x, z] = [x0 - 150 + hash2(n, 71) * (x1 - x0 + 300), z0 - 150 + hash2(n, 72) * (z1 - z0 + 300)];
    if (away(x, z) < 42) continue;
    baobab(x, z, 11 + hash2(n, 73) * 9, n);
    grown++;
  }

  // Samakaka cloth on the wall at the outside of the four big stops.
  const barriers = barriersOf(track, runoff.width);
  const cloth: number[] = [];
  const clothUv: number[] = [];
  for (const [from, to, side] of [[560, 760, -1], [2560, 2740, -1], [4860, 5060, -1], [1290, 1420, 1]] as const) {
    const at = side > 0 ? barriers.right : barriers.left;
    const corner = (s: number, up: number): V3 => {
      const [x, z] = main.pointAt(main.wrap(s), side * (at[main.indexAt(main.wrap(s))]! - 0.06));
      return [x, track.heightOn('main', main.wrap(s), x, z) + up, z];
    };
    for (let s = from; s < to; s += 6) {
      // Read from the road: on the left wall the lap runs from right to left.
      const [a, b] = side < 0 ? [s + 6, s] : [s, s + 6];
      const [p, q, r, t] = [corner(a, 0.08), corner(b, 0.08), corner(b, 0.92), corner(a, 0.92)];
      cloth.push(...p, ...q, ...r, ...p, ...r, ...t);
      clothUv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
    }
  }

  const walls = new THREE.BufferGeometry();
  walls.setAttribute('position', new THREE.Float32BufferAttribute(cloth, 3));
  walls.setAttribute('uv', new THREE.Float32BufferAttribute(clothUv, 2));
  walls.computeVertexNormals();
  const hung = new THREE.Mesh(walls, new THREE.MeshStandardMaterial({ color: '#c4161c', roughness: 0.9, side: THREE.DoubleSide }));
  hung.name = 'Samakaka';
  boards.push(hung);

  const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true, side: THREE.DoubleSide }));
  mesh.name = 'Angola';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return [mesh, ...boards];
}

/** A tapering arm from one point to another. */
function limb(faces: FlatBuilder, from: V3, to: V3, thick: number, colour: string): void {
  const SIDES = 5;
  const ring = (p: V3, r: number, i: number): V3 => {
    const a = (i / SIDES) * Math.PI * 2;
    return [p[0] + Math.cos(a) * r, p[1] + (i % 2 ? r * 0.3 : -r * 0.3), p[2] + Math.sin(a) * r];
  };
  for (let i = 0; i < SIDES; i++) faces.quad(ring(from, thick, i), ring(to, thick * 0.45, i), ring(to, thick * 0.45, i + 1), ring(from, thick, i + 1), colour);
}

/** The VIP lounge: a walled terrace of tables and parasols in front, and the open-fronted bar behind under its long yellow sign. */
function cucaBar(s: Site, length: number, depth: number, fb: FlatBuilder, boards: THREE.Mesh[], person: (x: number, y: number, z: number, n: number) => void): void {
  const g = s.ground(0, length, 0, depth);
  const y = g.hi + 0.25;
  const bar = depth - 10; // where the building starts
  s.box(length / 2, depth / 2, g.lo - 0.6, [length, depth, y - g.lo + 0.6], '#b8b0a2', '#c9bfae');

  // The wall to the track and its two returns: yellow, a hedge along the top, posts with lamps.
  const gate = [length - 7, length - 3.6] as const;
  const H = 1.75;
  const wall = (u0: number, v0: number, u1: number, v1: number) => {
    const [um, vm, du, dv] = [(u0 + u1) / 2, (v0 + v1) / 2, Math.abs(u1 - u0), Math.abs(v1 - v0)];
    s.box(um, vm, g.lo - 0.4, [du + 0.4, dv + 0.4, y - g.lo + 0.4 + H], BAR_YELLOW, BAR_YELLOW_DEEP);
    s.box(um, vm, y + H, [Math.max(0.55, du - 0.4), Math.max(0.55, dv - 0.4), 0.55], '#41602f', '#557a3b');
    const n = Math.max(1, Math.round(Math.max(du, dv) / 5));
    for (let k = 0; k <= n; k++) {
      const [u, v] = [u0 + ((u1 - u0) * k) / n, v0 + ((v1 - v0) * k) / n];
      s.box(u, v, y + H, [0.4, 0.4, 1.25], BAR_YELLOW, BAR_YELLOW_DEEP);
      s.box(u, v, y + H + 1.25, [0.55, 0.55, 0.55], '#fbf6e2');
    }
  };
  wall(0, 0, gate[0], 0);
  wall(gate[1], 0, length, 0);
  wall(0, 0, 0, bar - 0.5);
  wall(length, 0, length, bar - 0.5);
  const low = y + 0.12;
  boards.push(board('CucaWall', [s.p(gate[0] - 0.5, -0.22, low), s.p(0.5, -0.22, low), s.p(0.5, -0.22, y + H - 0.08), s.p(gate[0] - 0.5, -0.22, y + H - 0.08)], null));
  boards.push(board('CucaWallSide', [s.p(-0.22, 0.6, low), s.p(-0.22, bar - 1, low), s.p(-0.22, bar - 1, y + H - 0.08), s.p(-0.22, 0.6, y + H - 0.08)], null));
  boards.push(board('CucaWallSide', [s.p(length + 0.22, bar - 1, low), s.p(length + 0.22, 0.6, low), s.p(length + 0.22, 0.6, y + H - 0.08), s.p(length + 0.22, bar - 1, y + H - 0.08)], null));

  // The bar: open at the front on yellow posts, a counter with bottles inside, a long sign on the roof edge.
  const [b0, b1] = [bar, depth - 0.4];
  const eaves = y + 3.7;
  s.box(length / 2, b1 - 0.2, y, [length - 1, 0.4, 3.7], '#e9e0cc');
  for (const u of [0.7, length - 0.7]) s.box(u, (b0 + b1) / 2, y, [0.4, b1 - b0, 3.7], BAR_YELLOW);
  s.box(length / 2, b1 - 0.5, y + 0.9, [length - 3, 0.2, 2.4], '#3a2219');
  for (const h of [1.3, 2, 2.7]) {
    s.box(length / 2, b1 - 0.75, y + h, [length - 4, 0.35, 0.07], '#8a5a34');
    for (let u = 2.6; u < length - 2.5; u += 0.42) if (hash2(Math.round(u * 10), Math.round(h * 10)) > 0.25) s.box(u, b1 - 0.78, y + h + 0.07, [0.15, 0.15, 0.4], ['#a63a1e', '#3f7a3a', '#e0b13a', '#7c1a1c'][Math.floor(hash2(Math.round(u * 10), 3) * 4)]!);
  }
  s.box(length / 2, b1 - 3, y, [length * 0.6, 0.8, 1.1], MAROON, '#e2c08a');
  for (let k = 0; k <= 6; k++) s.box(0.8 + (k * (length - 1.6)) / 6, b0 + 0.2, y, [0.3, 0.3, 3.7], BAR_YELLOW);
  s.box(length / 2, (b0 + b1) / 2 - 0.4, eaves, [length + 0.6, b1 - b0 + 1.6, 0.22], '#5d5a55', '#8d8a83');
  const sign: [number, number] = [eaves - 0.15, eaves + 2.75];
  s.box(length / 2, b0 - 1.05, sign[0], [length + 0.6, 0.25, sign[1] - sign[0]], '#f7cf2c');
  boards.push(
    board(
      'CucaSign',
      [s.p(length + 0.3, b0 - 1.2, sign[0]), s.p(-0.3, b0 - 1.2, sign[0]), s.p(-0.3, b0 - 1.2, sign[1]), s.p(length + 0.3, b0 - 1.2, sign[1])],
      null,
    ),
  );

  // The terrace: tables under yellow and maroon parasols, plastic chairs, guests, and lamps strung overhead.
  let guest = 0;
  for (let i = 0, u = 4; u < length - 3; u += 5.6, i++)
    for (const v of [3.6, 8.8]) {
      if (v < 5 && u > gate[0] - 2 && u < gate[1] + 2) continue;
      const [x, z] = s.at(u, v);
      s.box(u, v, y, [0.12, 0.12, 2.7], '#e8e6df');
      s.box(u, v, y + 0.72, [1.3, 1.3, 0.08], '#f3efe4');
      const paint = (i + (v > 5 ? 1 : 0)) % 2 ? MAROON : '#f7c51f';
      for (let k = 0; k < 8; k++) {
        const rim = (j: number): V3 => [x + Math.cos((j / 8) * Math.PI * 2) * 1.9, y + 2.35, z + Math.sin((j / 8) * Math.PI * 2) * 1.9];
        fb.tri(rim(k + 1), rim(k), [x, y + 3.05, z], k % 2 ? paint : new THREE.Color(paint).multiplyScalar(0.88));
      }
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + 0.5;
        const [cu, cv] = [u + Math.cos(a) * 1.25, v + Math.sin(a) * 1.25];
        s.box(cu, cv, y, [0.5, 0.5, 0.45], k % 2 ? '#c8262c' : '#f7c51f');
        if (hash2(i * 8 + k, Math.round(v)) < 0.7) person(...s.p(cu + Math.cos(a) * 0.35, cv + Math.sin(a) * 0.35, y + 0.05), guest++);
      }
    }
  // Guests at the wall, watching, and at the counter.
  for (let i = 0; i < 30; i++) {
    const [u, v] = [1.4 + hash2(i, 90) * (gate[0] - 3), i < 18 ? 0.9 + hash2(i, 91) * 0.6 : b0 + 0.8 + hash2(i, 92) * 4];
    person(...s.p(u, v, y), guest++);
  }
  for (const v of [1.2, 6.2, 11.2]) {
    if (v > b0 - 1.5) continue;
    for (let u = 0; u < length - 0.5; u += 2) {
      const sag = (t: number) => y + 4.1 - 0.7 * (1 - ((2 * (t % 8)) / 8 - 1) ** 2);
      s.beam([u, v, sag(u)], [u + 2, v, sag(u + 2 - 1e-6)], 0.035, '#33302c');
      s.box(u + 1, v, sag(u + 1) - 0.26, [0.18, 0.18, 0.24], '#fff0b8');
    }
    for (let u = 0; u <= length; u += 8) s.box(u, v, y, [0.1, 0.1, 4.1], '#33302c');
  }
}

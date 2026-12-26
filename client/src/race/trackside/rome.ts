/**
 * What makes the district around the circuit Rome's EUR: the white palaces of 1938 to 1942 with their colonnades and
 * arches, the Marconi obelisk, and Fuksas' glass box with a cloud in it. Outlines and heights are the region's survey
 * (tracks/source/rome-buildings.csv). How many columns and windows there are, and how thick, is by eye, but for what
 * is well known of them: the Palazzo della Civiltà has six rows of nine arches on each side.
 */
import * as THREE from 'three';
import { FlatBuilder, type V3 } from './build';
import type { Paints } from './city';
import { block, middleOf, ringOf, turned, type HeightAt, type Ring } from './landmarks';

/** Outlines, as x, z of each corner. The walls behind the colonnades have names of their own. */
export type EurOutlines = Record<
  | 'nuvola' | 'lama' | 'congressi' | 'hall' | 'civilta' | 'basilica' | 'palasport'
  | 'arti' | 'arti wall' | 'preistoria' | 'preistoria wall'
  | 'exedra west' | 'exedra west wall' | 'exedra east' | 'exedra east wall',
  number[]
>;

const pair = (a: string, b: string) => [new THREE.Color(a), new THREE.Color(b)] as const;
/** The ground: pale paving, lawns under the pines, and the sand of playgrounds. */
export const PIAZZA = {
  plain: '#8f9670',
  covers: [pair('#b4b0a6', '#bdb9af'), pair('#77894d', '#849457'), pair('#cbb98f', '#c2ae84')],
};

/** Travertine and pale plaster, with rows of plain square windows. */
export const TRAVERTINE: Paints = {
  walls: ['#e6decb', '#ded4be', '#ebe4d4', '#d8cbb2', '#e3d3b8', '#dcd6c8'],
  tall: ['#d9d6cd', '#c9cdce', '#b4bcc1', '#dfd7c6'],
  roofs: ['#c3bba9', '#b9b2a3', '#cbc4b4'],
  tiles: ['#b98363', '#c3bba9', '#b57a5a'],
  houses: 11,
  shops: ['#cfc5b0', '#bdb3a0'],
  windows: [3.6, 2],
};

const STONE = '#ebe4d4';
const JOINT = '#ddd3bf';
const SHADE = '#c6baa3';
const ROOF = '#cdc6b7';
const DARK = '#5f686d';
const MARBLE = '#f1eee6';
const RELIEF = '#d8d3c7';
const LAWN = '#7a9150';
const SLATE = '#7c868b';
const STEEL = '#eef1f2';
const BLACK = '#23292e';
const FLOOR = '#33414a';

/** The way Via Cristoforo Colombo runs, and all of the district with it. */
const COLOMBO = [0.3749, -0.927] as const;
/** The obelisk stands in a flower bed on the oval Piazza Guglielmo Marconi: its middle, and half its length and width (m). */
const PIAZZA_MARCONI = { x: -192, z: 95, long: 31, wide: 18 };
/** Nothing else stands on its lawn: x, z of each corner. */
export const OBELISK_LAWN: number[] = Array.from({ length: 16 }, (_, i) => {
  const { x, z, long, wide } = PIAZZA_MARCONI;
  const [u, v] = [Math.cos((i / 8) * Math.PI) * wide, Math.sin((i / 8) * Math.PI) * long];
  return [x + u * COLOMBO[1] + v * COLOMBO[0], z - u * COLOMBO[0] + v * COLOMBO[1]];
}).flat();

const levels = (ring: Ring, heightAt: HeightAt) => {
  const grounds = ring.map(({ x, y }) => heightAt(x, y));
  return { low: Math.min(...grounds) - 1, base: Math.max(...grounds) };
};

/** Calls `draw` for each edge of an outline: a point `u` metres along it and `out` metres in front of it, its length and the way it runs. */
function edges(ring: Ring, draw: (at: (u: number, y: number, out?: number) => V3, long: number, yaw: number) => void): void {
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]!;
    const long = p.distanceTo(q);
    if (long < 0.5) return;
    const [wx, wz] = [(q.x - p.x) / long, (q.y - p.y) / long];
    draw((u, y, out = 0) => [p.x + wx * u + wz * out, y, p.y + wz * u - wx * out], long, Math.atan2(wx, wz));
  });
}

/** Rows of panes on the walls over an outline. */
function windows(faces: FlatBuilder, ring: Ring, rows: readonly number[], [every, wide, high]: V3, colour = DARK): void {
  edges(ring, (at, long) => {
    const bays = Math.floor(long / every);
    for (let k = 0; k < bays; k++)
      for (const y of rows) {
        const [a, b] = [((k + 0.5) / bays) * long - wide / 2, ((k + 0.5) / bays) * long + wide / 2];
        faces.quad(at(a, y, 0.07), at(a, y + high, 0.07), at(b, y + high, 0.07), at(b, y, 0.07), colour);
      }
  });
}

interface Order {
  /** From the ground to the roof, and to the top of the columns (m). */
  high: number;
  columns: number;
  /** From one column to the next, and how thick they are (m). */
  every: number;
  thick: number;
  /** Rows of windows over them. */
  floors: number;
}

/** A palace on a podium behind square columns all round. */
function palace(faces: FlatBuilder, outline: Ring, wall: Ring, heightAt: HeightAt, { high, columns, every, thick, floors }: Order): void {
  const { low, base } = levels(outline, heightAt);
  const floor = base + 0.6;
  const under = base + columns;
  const roof = base + high;
  block(faces, outline, low, floor, SHADE, JOINT);
  block(faces, wall, floor, under, JOINT, null);
  windows(faces, wall, [floor + 0.4], [every, every * 0.42, (under - floor) * 0.72]);
  // The ceiling behind the columns, and what they carry.
  block(faces, outline, under, under, STONE, STONE);
  block(faces, outline, under, roof, STONE, ROOF);
  edges(outline, (at, long, yaw) => {
    const bays = Math.max(1, Math.round(long / every));
    for (let k = 0; k < bays; k++) faces.box(at((k / bays) * long, floor, -thick / 2), yaw, [thick, under - floor, thick], STONE);
  });
  if (floors > 0) {
    const storey = (high - columns - 0.8) / floors;
    windows(faces, outline, Array.from({ length: floors }, (_, i) => under + 0.7 + i * storey), [every, every * 0.38, storey * 0.56]);
  }
}

/** Palazzo dei Congressi: a long low palace with columns on its front, and a cube with a cross vault rising from its middle. */
function congressi(faces: FlatBuilder, outline: Ring, hall: Ring, heightAt: HeightAt): void {
  const [HIGH, CUBE, VAULT] = [16, 36.8, 5.5];
  const { low, base } = levels(outline, heightAt);
  block(faces, outline, low, base + 1, SHADE, JOINT);
  block(faces, outline, base + 1, base + HIGH, STONE, ROOF);
  windows(faces, outline, [base + 11.6], [4.6, 2.2, 2.2]);
  // The front looks west, across the finish straight.
  edges(outline, (at, long, yaw) => {
    if (long > 100 || at(long / 2, 0)[0] > middleOf(outline).x) return;
    const [from, to, top] = [6, long - 6, base + 12.5];
    faces.quad(at(from, base + 1, 0.05), at(from, top, 0.05), at(to, top, 0.05), at(to, base + 1, 0.05), DARK);
    faces.wall(at(from - 1.5, top, 2.2), at(to + 1.5, top, 2.2), base + HIGH + 0.6 - top, 4.6, STONE);
    faces.wall(at(from - 1.5, low, 3), at(to + 1.5, low, 3), base + 1 - low, 6, SHADE);
    for (let k = 0; k < 14; k++) faces.box(at(from + ((to - from) * k) / 13, base + 1, 3.4), yaw, [1.3, top - base - 1, 1.3], MARBLE);
  });

  const spring = base + CUBE - VAULT;
  block(faces, hall, base + HIGH - 0.5, spring, STONE, null);
  const [a, b, , d] = hall as [THREE.Vector2, THREE.Vector2, THREE.Vector2, THREE.Vector2];
  /** Two barrels through each other: at each place the higher one. */
  const top = (u: number, v: number): V3 => {
    const bow = (t: number) => 1 - (2 * t - 1) ** 2;
    return [a.x + (b.x - a.x) * u + (d.x - a.x) * v, spring + VAULT * Math.max(bow(u), bow(v)), a.y + (b.y - a.y) * u + (d.y - a.y) * v];
  };
  const N = 12;
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) faces.quad(top(i / N, j / N), top(i / N, (j + 1) / N), top((i + 1) / N, (j + 1) / N), top((i + 1) / N, j / N), '#c9cdc9');
  // A window as wide as the wall under each end of the vault.
  edges(hall, (at, long) => {
    for (let i = 0; i < N; i++) {
      const y = (t: number) => spring + VAULT * (1 - (2 * t - 1) ** 2);
      const [s, t] = [i / N, (i + 1) / N];
      faces.quad(at(s * long, spring, -0.05), at(s * long, y(s), -0.05), at(t * long, y(t), -0.05), at(t * long, spring, -0.05), DARK);
    }
    faces.wall(at(0, spring - 0.8, 0.3), at(long, spring - 0.8, 0.3), 0.8, 0.9, MARBLE);
  });
}

/** Palazzo della Civiltà Italiana, the Square Colosseum: six rows of nine arches on each side, with a gallery behind them, on a podium with steps. */
function civilta(faces: FlatBuilder, outline: Ring, heightAt: HeightAt): void {
  const [ROWS, BAYS, PODIUM, HIGH, DEEP] = [6, 9, 9, 58, 4.5];
  const middle = middleOf(outline);
  const grown = (m: number) => outline.map((p) => p.clone().add(p.clone().sub(middle).setLength(m * Math.SQRT2)));
  const { low, base } = levels(grown(14), heightAt);
  for (const [out, from, to] of [[14, low, base + 3], [11, base + 3, base + 6], [8, base + 6, base + PODIUM]] as const) block(faces, grown(out), from, to, SHADE, JOINT);
  const foot = base + PODIUM;
  const roof = foot + HIGH;
  const inner = grown(-DEEP);
  block(faces, inner, foot, roof, SHADE, null);
  block(faces, outline, roof, roof, STONE, ROOF);
  const storey = (HIGH - 5) / ROWS;
  for (let row = 0; row <= ROWS; row++) block(faces, outline, foot + 1 + row * storey - 0.5, foot + 1 + row * storey - 0.5, SHADE, JOINT);
  windows(faces, inner, Array.from({ length: ROWS }, (_, i) => foot + 1.4 + i * storey), [4.6, 2.6, 5.4]);

  edges(outline, (at, long, yaw) => {
    const bay = (long - 3) / BAYS;
    const [half, straight] = [bay * 0.36, storey * 0.86 - bay * 0.36];
    const wall = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(long, 0), new THREE.Vector2(long, HIGH), new THREE.Vector2(0, HIGH)]);
    for (let row = 0; row < ROWS; row++)
      for (let k = 0; k < BAYS; k++) {
        const [u, y] = [1.5 + (k + 0.5) * bay, 1 + row * storey];
        const arch = [new THREE.Vector2(u - half, y), ...Array.from({ length: 9 }, (_, i) => new THREE.Vector2(u - Math.cos((i / 8) * Math.PI) * half, y + straight + Math.sin((i / 8) * Math.PI) * half)), new THREE.Vector2(u + half, y)];
        wall.holes.push(new THREE.Path(arch));
        // The thickness of the wall, as seen from below and beside.
        arch.slice(1).forEach((q, i) => {
          const p = arch[i]!;
          faces.quad(at(p.x, foot + p.y), at(q.x, foot + q.y), at(q.x, foot + q.y, -1.2), at(p.x, foot + p.y, -1.2), JOINT);
        });
        // Statues of the arts and trades stand under the lowest arches, seven on each side.
        if (row === 0 && k !== 1 && k !== 7) {
          faces.box(at(u, foot, 0.4), yaw, [1.2, 1.6, 1.2], STONE);
          faces.box(at(u, foot + 1.6, 0.4), yaw, [0.7, 3.2, 0.9], MARBLE);
        }
      }
    const { shape, holes } = wall.extractPoints(1);
    const all = [...shape, ...holes.flat()];
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(shape, holes)) {
      const p = (n: number) => at(all[n]!.x, foot + all[n]!.y);
      faces.tri(p(i!), p(j!), p(k!), STONE);
    }
  });
}

/** The stele to Guglielmo Marconi: 45 m of marble with four rows of reliefs on each side, in a flower bed. */
function obelisk(faces: FlatBuilder, heightAt: HeightAt): void {
  const { x, z, long, wide } = PIAZZA_MARCONI;
  const [HIGH, FOOT, TIP, SIDES] = [45, 2.7, 1.7, 24];
  const yaw = Math.atan2(COLOMBO[0], COLOMBO[1]);
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const place = (u: number, v: number): [number, number] => [x + u * c + v * s, z - u * s + v * c];
  const on = (u: number, v: number, up: number): V3 => {
    const [px, pz] = place(u, v);
    return [px, heightAt(px, pz) + up, pz];
  };
  const oval = (i: number, share: number, up: number): V3 => {
    const a = (i / SIDES) * Math.PI * 2;
    return on(Math.cos(a) * wide * share, Math.sin(a) * long * share, up);
  };
  for (let i = 0; i < SIDES; i++) {
    faces.wall(oval(i, 1, -0.6), oval(i + 1, 1, -0.6), 1.05, 0.5, STONE);
    for (const [from, to] of [[1, 0.6], [0.6, 0.25]] as const) faces.quad(oval(i, from, 0.35), oval(i, to, 0.35), oval(i + 1, to, 0.35), oval(i + 1, from, 0.35), LAWN);
    faces.tri(oval(i, 0.25, 0.35), oval(0, 0, 0.35), oval(i + 1, 0.25, 0.35), LAWN);
  }
  const y = heightAt(x, z);
  faces.box([x, y - 1, z], yaw, [11, 2, 11], JOINT);
  faces.box([x, y + 1, z], yaw, [8, 1, 8], STONE);
  const foot = y + 2;
  const size = (up: number) => FOOT + ((TIP - FOOT) * up) / HIGH;
  const corner = (k: number, up: number, out = 0): V3 => {
    const r = size(up) + out;
    const [u, v] = [[-r, -r], [r, -r], [r, r], [-r, r]][k % 4] as [number, number];
    const [px, pz] = place(u, v);
    return [px, foot + up, pz];
  };
  const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  for (let k = 0; k < 4; k++) {
    faces.quad(corner(k, 0), corner(k, HIGH), corner(k + 1, HIGH), corner(k + 1, 0), MARBLE);
    faces.tri(corner(k, HIGH), [x, foot + HIGH + 0.8, z], corner(k + 1, HIGH), MARBLE);
    // Reliefs: panels with a plain band between the rows.
    for (let row = 0; row < 4; row++)
      for (let part = 0; part < 5; part++) {
        const [from, to] = [1.2 + row * 11 + part * 2, 2.8 + row * 11 + part * 2];
        const [a, b, d, e] = [corner(k, from, 0.08), corner(k, to, 0.08), corner(k + 1, to, 0.08), corner(k + 1, from, 0.08)];
        faces.quad(mix(a, e, 0.12), mix(b, d, 0.12), mix(d, b, 0.12), mix(e, a, 0.12), part % 2 ? RELIEF : '#cbc5b8');
      }
  }
}

/** The basilica of Saints Peter and Paul, over the roofs to the west. */
function basilica(faces: FlatBuilder, body: Ring, heightAt: HeightAt): void {
  const { x, y: z } = middleOf(body);
  const { low, base } = levels(body, heightAt);
  block(faces, body, low, base + 28.7, STONE, ROOF);
  edges(body, (at, long, yaw) => {
    faces.box(at(long / 2, low, 7), yaw, [14, base + 21.7 - low, 16], STONE, ROOF);
  });
  turned(faces, x, z, base + 28, [[16.6, 0], [16.6, 19], [17.4, 19], [17.4, 20.5], [15.8, 20.5]], 16, STONE);
  turned(faces, x, z, base + 48.5, [[15.8, 0], [14.6, 6], [11.2, 11], [6.4, 14], [3.6, 14.8]], 16, SLATE);
  turned(faces, x, z, base + 63, [[3.4, 0], [3.4, 5], [0, 9]], 8, STONE);
}

/** Palazzo dello Sport, Nervi's round hall behind the lake: a glass ring under a shallow dome. */
function palasport(faces: FlatBuilder, outline: Ring, heightAt: HeightAt): void {
  const { x, y: z } = middleOf(outline);
  const { low, base } = levels(outline, heightAt);
  turned(faces, x, z, low, [[61, 0], [61, base + 14 - low]], 32, '#7f98a3');
  turned(faces, x, z, base, [[62, 14], [62, 17], [44, 22.8], [22, 28.5], [9, 30], [9, 32.4], [0, 33]], 32, STONE);
}

/** The hotel beside La Nuvola, called the blade: two thin slabs of black glass. */
function blade(faces: FlatBuilder, outline: Ring, heightAt: HeightAt): void {
  const { low, base } = levels(outline, heightAt);
  const [a, b, c, d] = outline as [THREE.Vector2, THREE.Vector2, THREE.Vector2, THREE.Vector2];
  // A slit along the middle of its length parts them. One is a floor lower.
  const [from, to] = [a.clone().lerp(b, 0.5), d.clone().lerp(c, 0.5)];
  const apart = b.clone().sub(a).setLength(0.7);
  const slabs: [Ring, high: number][] = [
    [[a, from.clone().sub(apart), to.clone().sub(apart), d], 57.6],
    [[from.clone().add(apart), b, c, to.clone().add(apart)], 54.2],
  ];
  for (const [ring, high] of slabs) {
    block(faces, ring, low, base + high, BLACK, '#3a4247');
    edges(ring, (at, long) => {
      for (let y = base + 3.4; y < base + high - 1; y += 3.4) faces.quad(at(0, y, 0.06), at(0, y + 0.45, 0.06), at(long, y + 0.45, 0.06), at(long, y, 0.06), '#46525a');
    });
  }
}

/** The Rome Convention Centre: a box of glass and steel 176 by 70 m, and in it a cloud of white cloth, as big as the hall allows. */
function nuvola(solid: FlatBuilder, glass: FlatBuilder, outline: Ring, heightAt: HeightAt): THREE.BufferGeometry {
  const HIGH = 37.7;
  const { low, base } = levels(outline, heightAt);
  const floor = base + 0.8;
  const roof = base + HIGH;
  block(solid, outline, low, floor, STONE, FLOOR);
  block(glass, outline, floor, roof - 0.4, '#a9c4d0', '#c2d4db');
  edges(outline, (at, long, yaw) => {
    const bays = Math.round(long / 9);
    for (let k = 0; k <= bays; k++) {
      const u = 0.4 + ((long - 0.8) * k) / bays;
      solid.box(at(u, floor, -0.4), yaw, [0.7, roof - floor, 0.7], STEEL);
    }
    for (const y of [floor + 9, floor + 18, floor + 27, roof - 1]) solid.wall(at(0, y, -0.25), at(long, y, -0.25), y > roof - 2 ? 1 : 0.35, 0.5, STEEL);
  });
  const [a, b, c, d] = outline as [THREE.Vector2, THREE.Vector2, THREE.Vector2, THREE.Vector2];
  const across = (p: THREE.Vector2, q: THREE.Vector2, r: THREE.Vector2, s: THREE.Vector2, bays: number) => {
    for (let k = 1; k < bays; k++) {
      const [from, to] = [p.clone().lerp(q, k / bays), s.clone().lerp(r, k / bays)];
      solid.wall([from.x, roof - 0.9, from.y], [to.x, roof - 0.9, to.y], 0.8, 0.5, STEEL);
    }
  };
  // The first two corners are one of the short ends or one of the long sides: beams go over both ways.
  across(a, b, c, d, Math.round(a.distanceTo(b) / 9));
  across(b, c, d, a, Math.round(b.distanceTo(c) / 9));

  const middle = middleOf(outline);
  const [p, q] = a.distanceTo(b) > b.distanceTo(c) ? [a, b] : [b, c];
  const yaw = Math.atan2(q.x - p.x, q.y - p.y);
  // Along the hall, across it, up from the floor (m), and half the size of each lump.
  const lumps: [u: number, v: number, y: number, long: number, wide: number, high: number][] = [
    [0, 0, 19, 34, 21, 12], [-30, 4, 20, 24, 19, 11], [30, -4, 18, 26, 19, 11], [-50, -2, 17, 17, 15, 9], [52, 2, 20, 18, 16, 10],
    [-14, -10, 25, 18, 14, 8.5], [14, 9, 26, 19, 14, 8], [-38, 11, 13, 14, 11, 7], [40, 10, 12, 14, 12, 7], [6, -12, 12, 20, 12, 6.5],
  ];
  const cloud: number[] = [];
  const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
  for (const [u, v, y, long, wide, high] of lumps) {
    const { array } = new THREE.IcosahedronGeometry(1, 2).attributes.position!;
    for (let i = 0; i < array.length; i += 3) {
      const [across, up, along] = [array[i]! * wide + v, array[i + 1]! * high + y, array[i + 2]! * long + u];
      cloud.push(middle.x + across * cos + along * sin, floor + up, middle.y - across * sin + along * cos);
    }
  }
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(cloud, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** All of it: what is solid, the glass of La Nuvola, and the cloud in it. */
export function eur(outlines: EurOutlines, heightAt: HeightAt): [solid: THREE.Mesh, glass: THREE.Mesh, cloud: THREE.Mesh] {
  const faces = new FlatBuilder();
  const glazing = new FlatBuilder();
  const at = (name: keyof EurOutlines) => ringOf(outlines[name]);

  const museum = { columns: 14.5, every: 5.4, thick: 1.5, floors: 0 };
  palace(faces, at('arti'), at('arti wall'), heightAt, { ...museum, high: 20 });
  palace(faces, at('preistoria'), at('preistoria wall'), heightAt, { ...museum, high: 20 });
  const exedra = { columns: 9, every: 4.6, thick: 1.2, floors: 3, high: 21 };
  palace(faces, at('exedra west'), at('exedra west wall'), heightAt, exedra);
  palace(faces, at('exedra east'), at('exedra east wall'), heightAt, { ...exedra, high: 22 });
  congressi(faces, at('congressi'), at('hall'), heightAt);
  civilta(faces, at('civilta'), heightAt);
  obelisk(faces, heightAt);
  basilica(faces, at('basilica'), heightAt);
  palasport(faces, at('palasport'), heightAt);
  blade(faces, at('lama'), heightAt);
  const lumps = nuvola(faces, glazing, at('nuvola'), heightAt);

  const solid = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, shadowSide: THREE.BackSide }));
  solid.name = 'Landmarks';
  solid.castShadow = solid.receiveShadow = true;
  const glass = new THREE.Mesh(glazing.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide }));
  glass.name = 'Glass';
  const cloud = new THREE.Mesh(lumps, new THREE.MeshStandardMaterial({ color: '#f7f6f1', emissive: '#8d9296', emissiveIntensity: 0.45, roughness: 1, flatShading: true }));
  cloud.name = 'Cloud';
  return [solid, glass, cloud];
}

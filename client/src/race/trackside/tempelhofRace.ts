/**
 * What is built on the apron of Berlin Tempelhof for the race: garages and paddock, stands, marquees, gantries, painted
 * run-off, and the old transport plane that always stands there. Places and outlines are read off the city's aerial
 * photo of race week in April 2023, to about a metre; heights and looks come from photos. No sponsors, only names.
 */
import type { Track } from 'race-manager-3d-engine';
import { roadLift } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import { AIRFIELD, buildAirfield, flatArea, layer } from './airfield';
import { FlatBuilder, hash2, Site, type Frame, type V3 } from './build';
import { hull, strokes } from './burke';
import { inside } from './apron';
import type { OwnPits } from './imolaPits';
import { lookOf } from './looks';
import { screen } from './stands';
import { place, radarTower, slabs, terminal } from './tempelhof';

/** Metres east and north on the map of tracks/source. */
type Point = readonly [east: number, north: number];
type Lot = { frame: Frame; long: number; deep: number };

const WHITE = '#f1f2ef';
const TENT = '#f6f6f3';
const FOLD = '#e3e5e4';
const STEEL = '#8d9297';
const DARK = '#23272d';
const GLASS = '#4a6070';
const BLUE = '#1c5fc0';
const NAVY = '#1c2f63';
const RED = '#c8352f';
const TURF = '#5b8f46';

/** A rectangle by the ends of its front. It lies to the right of whoever walks from the first to the second. */
const lot = (from: Point, to: Point, deep: number): Lot => {
  const [[x, z], [x1, z1]] = [place(...from), place(...to)];
  const long = Math.hypot(x1 - x, z1 - z);
  return { frame: { x, z, dirX: (x1 - x) / long, dirZ: (z1 - z) / long }, long, deep };
};
/** One by its middle, and which way its long side runs, in degrees from east to north. */
const about = ([e, n]: Point, long: number, deep: number, degrees: number): Lot => {
  const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  const from: Point = [e - (c * long) / 2 - (s * deep) / 2, n - (s * long) / 2 + (c * deep) / 2];
  return lot(from, [from[0] + c * long, from[1] + s * long], deep);
};

const GARAGES = [lot([-455, 208], [-404, 264.5], 14), lot([-402, 268.5], [-341, 337], 15.5), lot([-338.6, 336], [-324, 353.4], 12)];
const HALLS = [
  { lot: about([-486, 103], 36, 26, -40), high: 7, door: true },
  { lot: about([-460, 89], 29, 26, -40), high: 7, door: false },
  { lot: about([-430.5, 105], 36, 26, -40), high: 8, door: true },
];
/** White tents and cabins with a low roof. */
const TENTS = [
  about([-412.5, 199.5], 37, 16, 47), about([-582, 10], 41, 11.5, 86), about([-478, 162], 15, 12, 48),
  ...([[-381, 242], [-372, 252], [-363.5, 262], [-361, 239.5], [-349.5, 253.5], [-339.5, 268.5]] as const).map((p) => about(p, 11, 11, 48)),
  about([-376, 227], 22, 10, 48),
  about([-438, 164], 20, 7, 55), about([-428.5, 155], 18, 7, 55),
  about([-300, 351], 10, 8, 75), about([-301, 338], 11, 7, 65), about([-317, 341.5], 8, 7, 48),
  about([-160, 401], 38, 8, 26), about([-156.5, 392.5], 36, 8, 26), about([-155, 379], 27, 13, 26), about([-142, 373.5], 11, 8, 26), about([-133, 383], 24, 8, -64), about([-155, 365], 11, 8, 26),
  about([-456, 196], 9, 8, 48), about([-446, 191], 9, 7, 40),
];
/** Round tops, east of the apron, as the circus there had in 2023. */
const CIRCUS: { at: Point; r: number; colours: [string, string] }[] = [{ at: [352, 432], r: 14, colours: ['#e8b93a', '#f3efe2'] }, { at: [331, 390], r: 10, colours: ['#d9793a', '#f3efe2'] }, { at: [371, 401], r: 12, colours: ['#d0602e', '#efc25a'] }];

const SEATS = '#6f9ec4';
const stand = (from: Point, to: Point, rows: number) => {
  const { frame, long } = lot(from, to, 0);
  return { frame, long, rows, seats: SEATS };
};
const STANDS = [
  // Opposite the pits, then around turn 9, then at the far hairpin.
  stand([-468, 264], [-491, 230], 12), stand([-440.5, 296.5], [-467, 265], 11), stand([-411.5, 329.5], [-439.5, 297.5], 11), stand([-361, 376], [-391.5, 347.5], 12),
  stand([-259.5, 424.5], [-299.5, 415.5], 12), stand([-266.5, 334.5], [-248.5, 369], 11), stand([37.5, 470.6], [-4, 474], 11),
];

/** Over the road, from post to post. */
const GANTRIES: { from: Point; to: Point; colour: string; word?: string }[] = [
  { from: [-332, 265], to: [-316, 255], colour: RED },
  { from: [-245.5, 301], to: [-231, 289], colour: BLUE, word: 'BERLIN' },
  { from: [-172, 317], to: [-160, 302], colour: WHITE },
  { from: [-167.5, 462.5], to: [-161, 440], colour: BLUE, word: 'BERLIN' },
  { from: [-424, 28], to: [-428, 10], colour: NAVY, word: 'BERLIN' },
];
/** The big one before the start, over the road and the way into the pits. The board hangs over its middle part. */
const ARCH = { from: [-513, 218] as Point, to: [-459, 184] as Point, board: [9, 47] as const };

/** White on the ground, about its middle and turned (degrees from east to north, as it is read). */
const WORDS: { at: Point; turn: number; high: number; word: string; colour: string }[] = [
  { at: [-530, -19], turn: -22, high: 5, word: 'BERLIN', colour: RED },
  { at: [-283, 383], turn: 20, high: 4, word: 'BERLIN', colour: NAVY },
  { at: [-22.5, 421], turn: 90, high: 3.2, word: 'BERLIN', colour: NAVY },
];
const HELIPAD = { at: [-81, 401] as Point, r: 6.8 };
/** From nose to tail. */
const PLANE = { nose: [-30.5, 414.5] as Point, tail: [-57.5, 419] as Point };

export const TEMPELHOF: OwnPits = {
  taken: [
    ...GARAGES.map(({ frame, long, deep }) => ({ frame, long, deep: deep + 6 })), ...HALLS.map((h) => h.lot), ...TENTS,
    about([-44, 416.5], 28, 36, -10), about([-310, 449], 18, 16, 80), about([-466.5, 107], 10, 8, 50),
    // Nobody stands on the painted run-off.
    about([-530, -12], 44, 48, 0), about([-290, 383], 50, 30, 10), about([-16, 423], 30, 40, 0), about([-398, 140], 40, 34, 45),
  ],
  stands: STANDS,
  trucks: [
    about([-196, 503], 50, 14, 192), about([-118, 512], 60, 14, 186), about([-30, 512], 60, 14, 179), about([-560, 205], 42, 14, 240),
    about([-589, 120], 50, 14, 254), about([75, 385], 46, 14, 290), about([-480, 62], 26, 14, 142),
  ],
  tents: [
    about([-350, 397], 27, 13, 40), about([-331, 416], 27, 13, 27), about([-250, 486], 40, 13, 200), about([-572, 92], 33, 13, 256), about([-425, 377], 27, 13, 225),
  ],
  cars: [
    about([-172, 360], 20, 5, -68), about([-165, 348], 14, 5, 26), about([62, 425], 40, 5, 60), about([100, 420], 44, 5, 62), about([112, 414], 44, 5, 62), about([88, 372], 40, 5, 292),
    about([44, 366], 24, 5, 268), about([-470, 146], 20, 5, 48), about([-420, 395], 34, 5, 40), about([-530, 262], 30, 5, 57), about([48, 484], 20, 5, 0), about([-552, -92], 40, 5, 3),
  ],
  // The standing places behind the fences.
  crowds: [
    [[-505, 215], [-530, 170], [-549, 120]], [[-385, 340], [-345, 372], [-325, 392]], [[-190, 466], [-140, 474], [-60, 479], [-12, 474]],
    [[-575, 60], [-577, 45]], [[-405, 90], [-425, 60]], [[-545, -78], [-505, -68]],
  ].map((line) => line.map(([e, n]) => place(e!, n!))),
};

export function tempelhof(track: Track): { group: THREE.Group; solids: Solid[] } {
  const near = new FlatBuilder();
  const site = ({ frame }: { frame: Frame }) => new Site(frame, near, () => 0);
  garages(track, GARAGES.map((g) => ({ s: site(g), ...g })));
  for (const { lot: l, high, door } of HALLS) hall(site(l), l.long, l.deep, high, door);
  TENTS.forEach((t, i) => {
    const s = site(t);
    const high = 2.6 + hash2(i, 1) * 0.8;
    s.box(t.long / 2, t.deep / 2, -0.5, [t.long, t.deep, high + 0.5], FOLD);
    if (t.deep > 8.5) s.hipRoof([-0.2, t.long + 0.2], [-0.2, t.deep + 0.2], high, t.deep * 0.16, Math.max(0, t.long - t.deep * 0.4), TENT);
    else s.box(t.long / 2, t.deep / 2, high, [t.long + 0.3, t.deep + 0.3, 0.2], TENT);
    // A door or a window in each bay.
    for (let u = 2.5; u < t.long - 1; u += 5) for (const v of [-0.05, t.deep + 0.05]) s.box(u, v, 0.2, [2.4, 0.1, 2], GLASS);
  });
  for (const g of GANTRIES) gantry(near, g.from, g.to, g.colour, g.word);
  arch(near);
  stage(site(about([-310, 449], 18, 16, 80)));
  screen(site(about([-466.5, 107], 9, 2, 50)), 9, 2);
  circus(near);
  transport(near);

  const far = new FlatBuilder();
  terminal(far);
  radarTower(far);

  const floor = new FlatBuilder();
  const yellow = new FlatBuilder();
  const ring = track.def.data!.apron as [number, number][];
  slabs(floor, yellow, (x, z) => inside(ring, x, z));

  const paint = new FlatBuilder();
  const Y = roadLift('main') - 0.012;
  for (const [colour, ...area] of AIRFIELD.paint) flatArea(paint, area, Y, colour);
  const lines = new FlatBuilder();
  for (const { at, turn, high, word, colour } of WORDS) write(lines, at, turn, high, word, colour, Y + 0.004);
  helipad(lines, Y);
  runways(lines, 0.05);

  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  const group = new THREE.Group();
  group.name = 'Tempelhof';
  for (const [name, faces] of [['Paddock', near], ['Terminal', far]] as const) {
    const mesh = new THREE.Mesh(faces.build(), material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  const city = buildAirfield(AIRFIELD, lookOf(track.def.id).palette);
  group.add(...city.meshes, layer(floor, 'Slabs', 2, true), layer(yellow, 'Markings', 3, true), layer(paint, 'Paint', 2), layer(lines, 'Markings', 4));
  return { group, solids: [...[near, far].map((faces) => ({ positions: new Float32Array(faces.positions), index: null })), ...city.solids] };
}

/** White halls, open to the pit lane. Behind them a strip of green carpet with small white tents. */
function garages(track: Track, halls: readonly (Lot & { s: Site })[]): void {
  const HIGH = 4.8;
  const colours = lookOf(track.def.id).colours;
  let team = 0;
  for (const { s, long, deep } of halls) {
    const bays = Math.round(long / 7.6);
    const bay = long / bays;
    s.box(long / 2, deep / 2 + 0.6, -0.5, [long, deep - 1.2, HIGH + 0.5], FOLD, WHITE);
    s.box(long / 2, deep / 2, HIGH, [long + 0.4, deep + 0.6, 0.3], WHITE);
    for (let i = 0; i < bays; i++, team++) {
      const u = (i + 0.5) * bay;
      s.box(u, 1.15, 0, [bay - 0.7, 0.14, 3.3], DARK);
      // Half of them have a car's nose or a wall of tools to show.
      if (hash2(i, team) > 0.4) s.box(u - 1.2, 1.05, 0, [1.6, 0.12, 1.4], colours[(team >> 1) % colours.length]!);
      s.box(u, 0.55, 3.4, [bay - 0.15, 0.5, 1.1], ['#1c5fc0', '#23272d', '#c8352f', '#e9eaea', '#2f7d5a', '#7d4aa0', '#e08a2c'][(team >> 1) % 7]!);
      s.box(i * bay, 0.6, -0.5, [0.3, 1.2, HIGH + 0.5], WHITE);
      s.box(u, deep + 0.03, 0, [2.4, 0.1, 2.3], GLASS);
      s.box(u, deep / 2, HIGH + 0.3, [0.25, deep, 0.12], '#d6d9d8');
    }
    s.box(long / 2, deep + 3, -0.5, [long, 4.6, 0.56], TURF);
    for (let u = 7; u < long - 3; u += 14.5) {
      s.box(u, deep + 3.4, 0.06, [2.8, 2.8, 2.4], WHITE);
      s.hipRoof([u - 1.7, u + 1.7], [deep + 1.7, deep + 5.1], 2.4, 0.9, 0, TENT);
    }
  }
}

/** A big marquee: white cloth over arches, and a half round door at the end. */
function hall(s: Site, long: number, deep: number, high: number, door: boolean): void {
  const N = 6;
  const rib = (i: number): [v: number, y: number] => [(deep * i) / N, high * (0.55 + 0.45 * Math.sin((Math.PI * i) / N))];
  for (let i = 0; i < N; i++) {
    const [[v0, y0], [v1, y1]] = [rib(i), rib(i + 1)];
    s.faces.quad(s.p(0, v0, y0), s.p(long, v0, y0), s.p(long, v1, y1), s.p(0, v1, y1), i % 2 ? TENT : '#eeefed');
    for (const u of [0, long]) s.faces.quad(s.p(u, v0, -0.5), s.p(u, v1, -0.5), s.p(u, v1, y1), s.p(u, v0, y0), FOLD);
  }
  for (const v of [0, deep]) {
    s.faces.quad(s.p(0, v, -0.5), s.p(long, v, -0.5), s.p(long, v, rib(0)[1]), s.p(0, v, rib(0)[1]), FOLD);
    for (let u = 0; u <= long; u += long / 6) s.box(u, v, -0.5, [0.25, 0.25, rib(0)[1] + 0.5], WHITE);
  }
  if (!door) return;
  for (const u of [-0.08, long + 0.08])
    for (let i = 0; i < 6; i++) {
      const p = (k: number): V3 => s.p(u, deep / 2 + Math.cos((k / 6) * Math.PI) * 3.4, 0.6 + Math.sin((k / 6) * Math.PI) * 3.8);
      const q = (k: number): V3 => { const [x, , z] = p(k); return [x, 0, z]; };
      s.faces.quad(q(i), q(i + 1), p(i + 1), p(i), DARK);
    }
}

/** A frame for something that runs from one place to another: `u` along it. */
function span(faces: FlatBuilder, from: Point, to: Point): { s: Site; long: number } {
  const { frame, long } = lot(from, to, 0);
  return { s: new Site(frame, faces, () => 0), long };
}

/** Letters on both sides of a board, about (u, y). */
function board(s: Site, word: string, u: number, y: number, high: number, half: number, colour: string): void {
  for (const way of [-1, 1])
    strokes(word, high, (a, b) => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [nx, ny] = [((a[1] - b[1]) / l) * high * 0.09, ((b[0] - a[0]) / l) * high * 0.09];
      // Seen from the front, `u` runs to the left.
      const p = ([right, up]: readonly [number, number], side: number): V3 => s.p(u + way * (right + nx * side), way * half, y - high / 2 + up + ny * side);
      s.faces.quad(p(a, 1), p(b, 1), p(b, -1), p(a, -1), colour);
    });
}

function gantry(faces: FlatBuilder, from: Point, to: Point, colour: string, word?: string): void {
  const { s, long } = span(faces, from, to);
  for (const u of [0, long]) s.box(u, 0, -0.5, [1.1, 1.5, 6.4], colour);
  s.box(long / 2, 0, 5.6, [long + 1.1, 1.5, 2], colour);
  if (word) board(s, word, long / 2, 6.6, 1.2, 0.77, colour === WHITE ? NAVY : WHITE);
}

/** On towers of scaffolding, with blue cloth over the road. */
function arch(faces: FlatBuilder): void {
  const { s, long } = span(faces, ARCH.from, ARCH.to);
  const [low, high, half] = [6.4, 9.6, 1.7];
  for (const u of [0, 3.4, long - 3.4, long]) for (const v of [-half, half]) s.box(u, v, -0.5, [0.24, 0.24, high + 0.5], STEEL);
  for (const v of [-half, half]) {
    for (const y of [low, high]) s.box(long / 2, v, y, [long, 0.2, 0.2], STEEL);
    const bays = Math.round(long / 3);
    for (let k = 0; k < bays; k++) s.beam([(k * long) / bays, v, k % 2 ? low : high], [((k + 1) * long) / bays, v, k % 2 ? high : low], 0.12, STEEL);
    for (const u of [0, long - 3.4]) for (let y = 0; y < low; y += 2.2) s.beam([u, v, y], [u + 3.4, v, y + 2.2], 0.1, STEEL);
  }
  const [a, b] = ARCH.board;
  s.box((a + b) / 2, 0, low - 0.2, [b - a, half * 2 + 0.3, high - low + 0.6], BLUE);
  board(s, 'BERLIN', (a + b) / 2, (low + high) / 2, 2.2, half + 0.18, WHITE);
}

/** A stage for the shows between the races. */
function stage(s: Site): void {
  s.box(9, 8, -0.5, [18, 16, 1.7], BLUE);
  s.box(9, 14.5, 1.2, [16, 1, 6], DARK);
  s.box(9, 13.9, 2.2, [11, 0.2, 4.4], '#9fc3e8');
  for (const u of [0.6, 17.4]) for (const v of [5, 15.4]) s.box(u, v, 1.2, [0.4, 0.4, 7], STEEL);
  s.box(9, 10, 8.2, [18.4, 11.6, 0.5], DARK);
}

function circus(faces: FlatBuilder): void {
  for (const { at, r, colours } of CIRCUS) {
    const [x, z] = place(...at);
    const N = 12;
    const p = (k: number, f: number, y: number): V3 => [x + Math.cos((k / N) * 2 * Math.PI) * r * f, y, z + Math.sin((k / N) * 2 * Math.PI) * r * f];
    for (let k = 0; k < N; k++) {
      const colour = colours[k % 2]!;
      faces.quad(p(k, 1, -1), p(k + 1, 1, -1), p(k + 1, 1, 3.4), p(k, 1, 3.4), colour);
      faces.quad(p(k, 1, 3.4), p(k + 1, 1, 3.4), p(k + 1, 0.4, 6), p(k, 0.4, 6), colour);
      faces.tri(p(k, 0.4, 6), p(k + 1, 0.4, 6), [x, r * 0.85, z], colour);
    }
  }
}

/** A Douglas C-54 of the airlift of 1948: bare metal, four propellers, 28.6 m long and 35.8 m wide. */
function transport(target: FlatBuilder): void {
  const f = new FlatBuilder();
  const [METAL, SHADE, STRIPE] = ['#cfd4d6', '#b5bcc0', '#3c5f8c'];
  // Its nose is at +z, 14.3 m from the middle.
  hull(f, [[14.3, 0.3, 2.2, 2.9], [13.2, 1, 1.7, 3.7], [11, 1.45, 1.45, 4.6], [6, 1.6, 1.4, 4.75], [-4, 1.6, 1.4, 4.75], [-9, 1.1, 2.3, 4.7], [-14.2, 0.2, 3.9, 4.5]], METAL, STRIPE);
  for (const side of [-1, 1]) {
    const p = (x: number, y: number, z: number): V3 => [side * x, y, z];
    // The wing, above and below, rising to its tip.
    for (const [y, colour] of [[0.16, METAL], [-0.16, SHADE]] as const) {
      f.quad(p(1.2, 2 + y, 4.6), p(9, 2.55 + y, 3.7), p(9, 2.55 + y, -0.2), p(1.2, 2 + y, -0.7), colour);
      f.quad(p(9, 2.55 + y, 3.7), p(17.9, 3.3, 2.3), p(17.9, 3.3, 0.4), p(9, 2.55 + y, -0.2), colour);
    }
    for (const [x, y] of [[4.8, 2.2], [9.2, 2.5]] as const) {
      hull2(f, side * x, [[6.6, 0.55, y - 0.55, y + 0.55], [5.8, 0.75, y - 0.75, y + 0.75], [3.6, 0.7, y - 0.8, y + 0.65], [0.5, 0.1, y - 0.2, y + 0.3]], METAL, SHADE);
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * 2 * Math.PI + x;
        const [c, d] = [Math.cos(a), Math.sin(a)];
        const q = (r: number, w: number): V3 => [side * x + c * r - d * w, y + d * r + c * w, 6.75];
        f.quad(q(0.2, -0.12), q(1.95, -0.14), q(1.95, 0.14), q(0.2, 0.12), DARK);
      }
    }
    f.quad(p(0.3, 4.3, -10.6), p(6, 4.6, -11.8), p(6, 4.6, -13.4), p(0.3, 4.3, -13.8), METAL);
    f.box(p(4.8, 0, 2.6), 0, [0.5, 1.1, 1.1], DARK);
    f.box(p(4.8, 0.9, 2.6), 0, [0.25, 1.1, 0.25], STEEL);
    // Cabin windows.
    for (let k = 0; k < 8; k++) f.quad(p(1.62, 3.35, 6 - k * 1.5), p(1.62, 3.35, 5.4 - k * 1.5), p(1.58, 3.85, 5.4 - k * 1.5), p(1.58, 3.85, 6 - k * 1.5), GLASS);
  }
  f.quad([0.08, 4.6, -9.2], [0.08, 8.4, -12.2], [0.08, 8.4, -13.8], [0.08, 4.2, -14.2], METAL);
  f.quad([0.1, 6.6, -10.9], [0.1, 7.6, -11.6], [0.1, 7.6, -13.9], [0.1, 6.6, -14], STRIPE);
  f.quad([1.05, 3.85, 12.75], [-1.05, 3.85, 12.75], [-1.1, 4.5, 11.3], [1.1, 4.5, 11.3], GLASS);
  f.box([0, 0, 11.5], 0, [0.35, 0.9, 0.9], DARK);
  f.box([0, 0.8, 11.5], 0, [0.2, 1.1, 0.2], STEEL);

  const geometry = f.build();
  const [[x0, z0], [x1, z1]] = [place(...PLANE.nose), place(...PLANE.tail)];
  geometry.rotateY(Math.atan2(x0 - x1, z0 - z1)).translate((x0 + x1) / 2, 0.02, (z0 + z1) / 2);
  const { position, color } = geometry.attributes as Record<string, THREE.BufferAttribute>;
  const c = new THREE.Color();
  for (let i = 0; i < position!.count; i += 3) {
    target.tri(...corner(position!, i), c.fromBufferAttribute(color!, i));
  }
}

/** The three corners of a triangle that starts at `i`. */
const corner = (position: THREE.BufferAttribute, i: number) =>
  [0, 1, 2].map((k): V3 => [position.getX(i + k), position.getY(i + k), position.getZ(i + k)]) as [V3, V3, V3];

/** An engine: a hull beside the middle of the plane. */
function hull2(f: FlatBuilder, x: number, rings: readonly (readonly [z: number, half: number, low: number, high: number])[], colour: string, belt: string): void {
  const own = new FlatBuilder();
  hull(own, rings, colour, belt);
  const geometry = own.build().translate(x, 0, 0);
  const position = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < position!.count; i += 3) {
    f.tri(...corner(position!, i), i % 48 < 24 ? colour : belt);
  }
}

/** A line painted from place to place. */
function line(faces: FlatBuilder, [e0, n0]: Point, [e1, n1]: Point, wide: number, y: number, colour: string): void {
  const l = Math.hypot(e1 - e0, n1 - n0) || 1;
  const [a, b] = [((n0 - n1) / l) * (wide / 2), ((e1 - e0) / l) * (wide / 2)];
  const p = (e: number, n: number): V3 => { const [x, z] = place(e, n); return [x, y, z]; };
  faces.quad(p(e0 + a, n0 + b), p(e1 + a, n1 + b), p(e1 - a, n1 - b), p(e0 - a, n0 - b), colour);
}

function write(faces: FlatBuilder, [e, n]: Point, turn: number, high: number, word: string, colour: string, y: number): void {
  const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  const at = ([right, up]: readonly [number, number]): Point => [e + c * right - s * (up - high / 2), n + s * right + c * (up - high / 2)];
  strokes(word, high, (a, b) => line(faces, at(a), at(b), high * 0.17, y, colour));
}

function helipad(faces: FlatBuilder, y: number): void {
  const { at: [e, n], r } = HELIPAD;
  const N = 28;
  const p = (k: number): Point => [e + Math.cos((k / N) * 2 * Math.PI) * r, n + Math.sin((k / N) * 2 * Math.PI) * r];
  for (let k = 0; k < N; k++) line(faces, p(k), p(k + 1), 0.5, y, WHITE);
  write(faces, HELIPAD.at, 0, 6, 'H', WHITE, y);
}

/** The two old runways, with crosses because they are closed. Distances along them are read off the photo. */
function runways(faces: FlatBuilder, y: number): void {
  const PAINT = '#dcdcd6';
  for (const { from, to, start, end, crosses, names } of [
    { from: [-638, -422], to: [1300, -324], start: 418, end: 1570, crosses: [850, 1250], names: ['09L', '27R'] },
    { from: [-542, -822], to: [1300, -802], start: 268, end: 1820, crosses: [600, 870, 1260, 1530], names: ['09R', '27L'] },
  ] as { from: Point; to: Point; start: number; end: number; crosses: number[]; names: [string, string] }[]) {
    const l = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [dx, dy] = [(to[0] - from[0]) / l, (to[1] - from[1]) / l];
    const at = (u: number, v: number): Point => [from[0] + dx * u - dy * v, from[1] + dy * u + dx * v];
    for (const [u, way, name] of [[start, 1, names[0]], [end, -1, names[1]]] as const) {
      for (let k = 0; k < 8; k++) line(faces, at(u, (k - 3.5) * 4), at(u + way * 30, (k - 3.5) * 4), 1.8, y, PAINT);
      write(faces, at(u + way * 50, 0), (Math.atan2(dy, dx) * 180) / Math.PI - way * 90, 14, name, PAINT, y);
    }
    for (let u = start + 80; u < end - 90; u += 50) if (!crosses.some((c) => Math.abs(c - u - 14) < 45)) line(faces, at(u, 0), at(u + 28, 0), 0.9, y, PAINT);
    for (const u of crosses) for (const side of [-1, 1]) line(faces, at(u - 17, side * 12), at(u + 17, -side * 12), 1.8, y, PAINT);
  }
}

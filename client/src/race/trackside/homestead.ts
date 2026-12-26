/**
 * Homestead: teal walls, one long stand in blue and sand with a tan tower on it, and a road course and a lake in the infield.
 * Sizes and heights are from the laser survey of 2021 and places from the aerial photo of November 2025. The colours of the
 * seats, garages and painted strip are from Luke's picture. Places are metres east (x) and south (z) of the start line.
 */
import homestead from '../../../../tracks/grounds/homestead-oval.json';
import * as around from './around';
import { Site, type V3 } from './build';
import type { Kit, Speedway } from './speedways';
import { GLASS } from './stands';

type Place = readonly [x: number, z: number];

const TEAL = '#3f9c9a';
const PALE_TEAL = '#62b3ad';
const BLUE = '#2f6fa8';
const YELLOW = '#e9b93a';
const ORANGE = '#e58a2e';
const PINK = '#d1649b';
const TAN = '#e6bd85';
const SAND = '#efd3a6';
const WHITE = '#f1f0ea';
const CONCRETE = '#b4b2a9';
const TARMAC = '#8f9091';
const BEACH = '#e9e3d0';
const HEDGE = ['#4c6b35', '#557639'];

/** How the front straight runs, the way the cars go. */
const ALONG = { x: -0.8936, z: 0.449 };

export const HOMESTEAD: Speedway = {
  grounds: homestead,
  stands: [
    { from: 105, to: 316, back: [17, 5.6], depth: [[105, 37], [150, 43], [316, 41]], rake: 0.41 },
    { from: -57, to: 105, back: [17, 5.6], depth: 37, rake: 0.41, seats: '#c9ae79' },
    { from: -276, to: -57, back: [17, 5.6], depth: [[-276, 43], [-130, 43], [-85, 37], [-57, 37]], rake: 0.41 },
  ],
  seats: '#2f69a6',
  front: '#e3cba4',
  towers: [],
  lots: [
    // The walk below the seats, and what is paved behind them.
    { from: -290, to: 336, side: 1, near: 13, far: 25, ground: CONCRETE },
    { from: -290, to: 330, side: 1, near: 66, far: 90, ground: TARMAC },
    { from: 336, to: 520, side: 1, near: 13, far: 72, ground: CONCRETE, piece: 8 },
    // The paddock: haulers behind the garages, then cars.
    { from: -225, to: 225, side: -1, near: 27, far: 128, ground: CONCRETE, piece: 8 },
    { from: -215, to: -70, side: -1, near: 74, far: 100, what: 'trucks', full: 1 },
    { from: 30, to: 200, side: -1, near: 74, far: 100, what: 'trucks', full: 1 },
    { from: -200, to: 190, side: -1, near: 101, far: 122, what: 'cars', full: 0.8 },
    // Campers between the lake and the back straight, and outside turn 2.
    { from: 1040, to: 1400, side: -1, near: 34, far: 80, what: 'campers', full: 0.95 },
    { from: 1630, to: 2010, side: -1, near: 40, far: 84, what: 'campers', full: 0.75 },
    { from: 560, to: 760, side: 1, near: 46, far: 92, what: 'campers', full: 0.7 },
  ],
  lawn: {
    from: -236,
    to: 244,
    shades: [TEAL, TEAL],
    painted: [
      { from: 226, to: 244, shades: [BLUE, YELLOW], every: 3 },
      { from: 130, to: 226, shades: [PINK, PINK], every: 3 },
      { from: -60, to: 60, shades: ['#bdbfbd', '#bdbfbd'], every: 3 },
    ],
    signs: [{ at: 0, word: 'HOMESTEAD', size: 56, colours: [TEAL, TEAL] }],
  },
  lane: TARMAC,
  along: 0,
  landmarks,
};

/** Low walls beside the road course. Those with `tyres` have blue and orange tyres in front, as in the photo. */
const WALLS: readonly { line: readonly Place[]; tyres?: boolean }[] = [
  { line: [[-211, 155], [-262, 248]] },
  { line: [[-262, 248], [-261, 290], [-243, 325], [-205, 350]], tyres: true },
  { line: [[-205, 350], [-178, 361], [-161, 350], [-163, 328], [-183, 240], [-168, 223], [-40, 237]] },
  { line: [[-30, 235], [110, 165], [250, 87], [376, 23], [398, 38], [412, 62], [405, 105]] },
  { line: [[405, 105], [394, 145], [372, 238]], tyres: true },
  { line: [[-130, 298], [-112, 265], [-56, 272], [110, 188], [245, 120], [305, 88], [339, 98], [358, 130]] },
  { line: [[-130, 298], [-108, 380], [-200, 412], [-221, 429]], tyres: true },
  { line: [[-150, 455], [-146, 437], [100, 330], [240, 285], [372, 240]] },
  { line: [[430, 160], [436, 75], [424, 30], [400, 0], [322, -30], [282, -40], [268, -68]] },
];

/** Rows of palms, and how far apart they stand (m). */
const PALMS: readonly (readonly [apart: number, ...Place[]])[] = [
  [9, [48, 463], [102, 440], [184, 404], [254, 369], [332, 326]], // behind the back straight
  [8, [398, 8], [424, 34], [440, 62], [440, 104]],
  [26, [-250, 262], [-262, 300], [-235, 335], [-190, 350], [-172, 320], [-188, 262], [-215, 232]], // round the pond
  [9, [310, 150], [330, 175], [318, 208]],
  [10, [108, 208], [128, 202], [140, 196]],
  [10, [342, 372], [362, 345], [376, 352]],
  [11, [-376, 182], [-398, 252]], // in front of the suites at turn 1
];

function landmarks(kit: Kit): void {
  suites(kit);
  turnOne(kit);
  hedge(kit);
  garages(kit);
  media(kit);
  walls(kit);
  water(kit);
  const { steel, room, heightAt } = kit;
  let k = 0;
  for (const [apart, ...line] of PALMS)
    each(line, apart, ([x, z]) => {
      if (!room.free(x, z, 1)) return;
      around.palm(steel, heightAt, x, z, k++);
      room.take(x, z, 2);
    });
}

/** Calls `at` every so many metres along a line, with the direction there. */
function each(line: readonly Place[], apart: number, at: (place: Place, way: Place) => void): void {
  let left = 0;
  line.slice(1).forEach(([x1, z1], i) => {
    const [x0, z0] = line[i]!;
    const long = Math.hypot(x1 - x0, z1 - z0);
    const [dx, dz] = [(x1 - x0) / long, (z1 - z0) / long];
    let u = left;
    for (; u < long; u += apart) at([x0 + dx * u, z0 + dz * u], [dx, dz]);
    left = u - long;
  });
}

/** Rows of glass and balconies on the front of a building, one per floor. */
function floors(site: Site, u: number, v: number, long: number, low: number, count: number, floor = 4): void {
  for (let i = 0; i < count; i++) {
    const y = low + i * floor;
    site.box(u, v - 0.1, y + 1, [long - 1.5, 0.2, 2.5], GLASS);
    site.box(u, v - 1.2, y, [long, 2.4, 0.35], SAND);
    site.box(u, v - 2.3, y + 0.35, [long, 0.12, 0.8], WHITE);
  }
}

/** On top of the stand: the suites with the tall tower in their middle, and a second tower with a round top nearer turn 1. */
function suites({ steel, room, heightAt }: Kit): void {
  // `u` is metres past the start line, `v` metres out from it.
  const site = new Site({ x: 0, z: 0, dirX: ALONG.x, dirZ: ALONG.z }, steel, heightAt);
  const ground = site.g(0, 0);
  const block = (u0: number, u1: number, v0: number, v1: number, low: number, high: number, colour = TAN, top = SAND) =>
    site.box((u0 + u1) / 2, (v0 + v1) / 2, ground + low, [u1 - u0, v1 - v0, high - low], colour, top);

  block(-58, 65, 63, 75, -1, 32);
  floors(site, -32, 63, 50, ground + 20.5, 3);
  floors(site, 37, 63, 54, ground + 20.5, 3);
  block(-58, 65, 60.5, 75, 32.6, 33.2, WHITE, WHITE);
  for (const [u0, u1] of [[-60, -50], [57, 67]] as const) block(u0, u1, 62, 86, -1, 37);
  // The tower: two blocks with glass between them.
  block(-7, 0, 62, 86, -1, 40);
  block(4, 11, 62, 86, -1, 42);
  block(0, 4, 64, 84, -1, 37, GLASS, SAND);
  block(-8, 12, 61, 72, 28, 31, SAND);

  // The other one, with its round top.
  const [from, to, front, back] = [122, 134, 50, 60];
  block(from, to, front, back, -1, 29);
  const STEPS = 10;
  const radius = (to - from) / 2;
  const rim = (i: number, v: number): V3 => {
    const a = (i / STEPS) * Math.PI;
    return site.p(from + radius - Math.cos(a) * radius, v, ground + 29 + Math.sin(a) * radius);
  };
  for (let i = 0; i < STEPS; i++) {
    steel.quad(rim(i, front), rim(i + 1, front), rim(i + 1, back), rim(i, back), SAND);
    for (const v of [front, back]) steel.tri(site.p(from + radius, v, ground + 29), rim(i, v), rim(i + 1, v), TAN);
  }
  for (const u of [-3.4, 0, 3.4]) site.box(from + radius + u, front - 0.1, ground + 24.5, [2.2, 0.2, 3.6], GLASS);
  site.box(from + radius, front - 0.15, ground + 30, [6.5, 0.2, 2.6], TEAL);
  for (let u = -58; u <= 65; u += 12) room.take(...site.at(u, 74), 9);
}

/** The tall building outside turn 1, with a terrace on every floor towards the track, and the kiosks in front of it. */
function turnOne({ steel, room, heightAt }: Kit): void {
  const site = new Site({ x: -384, z: 166, dirX: -0.343, dirZ: 0.939 }, steel, heightAt);
  const long = 87;
  const { lo, hi } = site.ground(0, long, 0, 26);
  room.takeRect(site.frame, long, 28);
  const block = (u0: number, u1: number, v0: number, v1: number, high: number, colour: string) =>
    site.box((u0 + u1) / 2, (v0 + v1) / 2, lo - 0.5, [u1 - u0, v1 - v0, hi - lo + 0.5 + high], colour, SAND);
  block(0, long, 4, 18, 37, TAN);
  block(18, 34, 8, 27, 40, SAND);
  block(40, 52, 2, 27, 42, TAN);
  block(58, 78, 10, 27, 40, SAND);
  floors(site, 20, 4, 38, hi + 5, 8);
  floors(site, 69.5, 4, 34, hi + 5, 8);
  site.box(long / 2, 2, hi + 37, [long + 2, 8, 0.6], WHITE);
  for (const [x, z] of [[-383, 195], [-388, 205], [-397, 224], [-404, 245], [-410, 262], [-332, 119], [-347, 137]] as const) {
    if (!room.free(x, z, 5)) continue;
    steel.box([x, heightAt(x, z) - 0.3, z], 0.35, [9, 4.6, 9], SAND, '#c3bfb3');
    room.take(x, z, 6);
  }
}

/** Behind the debris fence, all along the stand. */
function hedge({ track, steel, lap, heightAt }: Kit): void {
  const { main } = track.paths;
  for (let s = -262, k = 0; s < 262; s += 9, k++) {
    // Ways through to the seats.
    if (k % 9 === 8) continue;
    const [a, b] = [s, s + 9].map((at): V3 => {
      const [x, z] = main.pointAt(main.wrap(at), 12.6);
      return [x, heightAt(x, z) - 0.2, z];
    }) as [V3, V3];
    if (lap.free(a[0], a[2], 1.2) && lap.free(b[0], b[2], 1.2)) steel.wall(a, b, 1.5 + (k % 3) * 0.2, 1.8, HEDGE[k % 2]!);
  }
}

/** One low building with the teams' garages, five taller halls in between, and the lamps along the pit lane. */
function garages({ steel, lap, room, heightAt }: Kit): void {
  // Its front looks at the pit lane, and `u` runs from turn 1 to turn 4.
  const site = new Site({ x: -152, z: 134, dirX: -ALONG.x, dirZ: -ALONG.z }, steel, heightAt);
  const long = 411;
  const base = site.ground(-14, long + 16, 0, 16).hi;
  const DOOR = 7;
  const DOORS = [ORANGE, TEAL, ORANGE, PALE_TEAL];
  for (const [from, to] of [[0, 90], [105, 183], [226, 306], [321, long]] as const) {
    site.box((from + to) / 2, 8, base - 1, [to - from, 14, 5.4], SAND, '#dcdcd6');
    // The roof comes forward over the doors.
    site.box((from + to) / 2, -0.6, base + 4.1, [to - from, 3.6, 0.4], TEAL, '#dcdcd6');
    const count = Math.floor((to - from) / DOOR);
    const first = from + (to - from - count * DOOR) / 2;
    for (let i = 0; i < count; i++) site.box(first + (i + 0.5) * DOOR, 0.95, base, [DOOR - 1.2, 0.1, 3.3], DOORS[i % DOORS.length]!);
  }
  for (const [from, to, colour] of [[-13, 0, ORANGE], [90, 105, PALE_TEAL], [186, 224, TAN], [306, 321, PALE_TEAL], [long, long + 15, ORANGE]] as const) {
    site.box((from + to) / 2, 8, base - 1, [to - from, 14, from === 186 ? 11 : 9.4], colour, '#e8e6de');
    site.box((from + to) / 2, 0.9, base + 4.6, [to - from - 3, 0.2, 2.4], GLASS);
  }
  // Victory lane, with its chequered roof.
  const SQUARE = 3;
  for (let i = 0; i < 12; i++) for (let k = 0; k < 3; k++) site.box(187.5 + (i + 0.5) * SQUARE, -9 + (k + 0.5) * SQUARE, base + 5.4, [SQUARE, SQUARE, 0.3], (i + k) % 2 ? '#22252a' : WHITE);
  for (const u of [189, 205.5, 222]) site.box(u, -8.5, base - 0.3, [0.4, 0.4, 5.8], WHITE);
  for (let u = -14; u < long + 16; u += 8) room.take(...site.at(u, 7), 10);

  // Every one has two arms.
  for (let u = -6; u < long; u += 14.5) {
    const [x, z] = site.at(u, -14);
    if (!lap.free(x, z, 0.6)) continue;
    const y = site.g(u, -14);
    site.box(u, -14, y - 0.2, [0.18, 0.18, 7.4], '#8a8f94');
    site.box(u, -14, y + 7.1, [0.2, 3.6, 0.15], '#8a8f94');
    for (const v of [-15.6, -12.4]) site.box(u, v, y + 6.95, [0.5, 0.9, 0.18], '#eef1f4');
    room.take(x, z, 1.5);
  }
}

/** The tan buildings in the middle of the paddock, and the scoring tower beside them. */
function media({ steel, room, heightAt }: Kit): void {
  const site = new Site({ x: 36, z: 72, dirX: -ALONG.x, dirZ: -ALONG.z }, steel, heightAt);
  const base = site.ground(0, 30, 0, 45).hi;
  const block = (u0: number, u1: number, v0: number, v1: number, high: number, colour: string) => {
    site.box((u0 + u1) / 2, (v0 + v1) / 2, base - 1, [u1 - u0, v1 - v0, high + 1], colour, SAND);
    site.box((u0 + u1) / 2, v0 - 0.05, base + high * 0.55, [u1 - u0 - 3, 0.2, 2.2], GLASS);
    for (let u = u0 + 4; u < u1; u += 8) for (let v = v0 + 4; v < v1; v += 8) room.take(...site.at(u, v), 7);
  };
  block(4, 27, 0, 18, 9.6, TAN);
  block(5, 27, 21, 43, 10, TAN);
  block(-24, -2, 14, 36, 5.5, SAND);

  // The numbers of the first ten go all the way up it.
  const [u, v] = [-12, 1];
  const foot = site.g(u, v) - 0.5;
  for (const du of [-2.2, 2.2]) site.box(u + du, v, foot, [0.9, 1.4, 45], WHITE);
  site.box(u, v, foot + 11, [5.6, 2, 28], '#1d2126');
  site.box(u, v, foot + 39, [8, 2.8, 6.4], TEAL, WHITE);
  for (let i = 0; i < 10; i++) for (const side of [-1, 1]) site.box(u, v + side * 1.03, foot + 12 + i * 2.7, [3.8, 0.06, 1.6], i % 2 ? YELLOW : WHITE);
  room.take(...site.at(u, v), 5);
}

function walls({ steel, lap, heightAt }: Kit): void {
  const lie = ([x, z]: Place, down = 0.3): V3 => [x, heightAt(x, z) - down, z];
  for (const { line, tyres } of WALLS) {
    let last: Place | null = null;
    let k = 0;
    each(line, 7, (place) => {
      const free = lap.free(...place, 1);
      if (last && free) {
        const colour = tyres ? (k % 2 ? ORANGE : BLUE) : TEAL;
        steel.wall(lie(last), lie(place), 1.35, tyres ? 1.1 : 0.4, colour);
        k++;
      }
      last = free ? place : null;
    });
  }
}

/** The fountain in the pond, and white sand at two ends of the lake. */
function water({ steel, ground, heightAt }: Kit): void {
  const [fx, fz] = [-216, 282];
  const y = heightAt(fx, fz);
  for (let i = 0; i < 8; i++) {
    const [a, b] = [(i / 8) * 2 * Math.PI, ((i + 0.35) / 8) * 2 * Math.PI];
    const p = (angle: number, r: number, up: number): V3 => [fx + Math.cos(angle) * r, y + up, fz + Math.sin(angle) * r];
    steel.quad(p(a, 0.3, 0), p(b, 0.3, 0), p(b, 2.6, 6.5), p(a, 2.6, 6.5), '#eef6f8');
    steel.tri(p(a, 2.6, 6.5), p(b, 2.6, 6.5), p((a + b) / 2, 7, 0.2), '#dcecf0');
  }
  for (const ring of [[[104, 206], [126, 197], [140, 196], [142, 206], [122, 222], [106, 228]], [[330, 140], [348, 146], [352, 172], [342, 200], [322, 216], [312, 206], [324, 172]]] as const) {
    const middle: Place = [ring.reduce((sum, [x]) => sum + x, 0) / ring.length, ring.reduce((sum, [, z]) => sum + z, 0) / ring.length];
    const lie = ([x, z]: Place): V3 => [x, heightAt(x, z) + 0.2, z];
    ring.forEach((p, i) => ground.tri(lie(middle), lie(ring[(i + 1) % ring.length]!), lie(p), BEACH));
  }
}

/**
 * Pocono: one stand of 740 metres with a dark gallery all along its back, and white suites on top with race control and two
 * towers like church steeples. The infield is open grass with the road courses and the garages. Places and heights are from
 * the laser survey of 2019 and the aerial photo of 2022, the colours and the shape of the steeples from Luke's pictures.
 */
import pocono from '../../../../tracks/grounds/pocono-oval.json';
import { Site, type V3 } from './build';
import type { Kit, Speedway } from './speedways';
import { GLASS } from './stands';

const WHITE = '#f1f2f0';
const ROOF = '#e4e6e5';
const DARK = '#2c323b';
const BLACK = '#1b1e23';
const YELLOW = '#f0c02e';
const RED = '#c8352f';
const GREEN = '#4f9d62';
const TARMAC = '#8b8d8e';
const HEDGE = ['#4a6f33', '#577f3b', '#41642e'];

/** The stand along the front straight, in metres past the start line. */
const [FROM, TO] = [-393, 346];
/** The suites on top of it. The last part of them is race control. */
const [SUITES, CONTROL, END] = [-168, 0, 15];
/** How far the last row is behind the wall (m), and how high above the foot of the wall. */
const BACK = 51.5;
const TOP = 16.6;

export const POCONO: Speedway = {
  grounds: pocono,
  stands: [
    // Two tiers with a walkway between them.
    { from: FROM, to: TO, back: [9.4, 2.4], depth: 13.5, rake: 0.36, builtIn: true },
    { from: FROM, to: TO, back: [23.9, 7], depth: BACK - 1.6 - 23.9, rake: 0.37 },
  ],
  seats: '#b3b1ac',
  front: '#dfe1e0',
  dark: true,
  towers: [],
  lots: [
    // Behind the stand.
    { from: -400, to: 350, side: 1, near: 80, far: 200, ground: TARMAC, piece: 20 },
    // The paddock: haulers on both sides of the garages, then cars.
    { from: -240, to: 330, side: -1, near: 50, far: 265, ground: TARMAC, piece: 14 },
    { from: -205, to: 170, side: -1, near: 156, far: 181, what: 'trucks', full: 0.95 },
    { from: 20, to: 330, side: -1, near: 206, far: 260, what: 'cars', full: 0.8 },
    // Campers on the grass, where the photo shows their pitches.
    { from: 700, to: 1290, side: -1, near: 62, far: 124, what: 'campers', full: 0.85 },
    { from: 1400, to: 2150, side: -1, near: 48, far: 78, what: 'campers', full: 0.75 },
    { from: 3060, to: 3720, side: -1, near: 60, far: 124, what: 'campers', full: 0.85 },
  ],
  lane: TARMAC,
  along: 0.3,
  light: true,
  plainOutside: true,
  landmarks,
};

function landmarks(kit: Kit): void {
  // Beside the front straight `u` is metres past the start line, `v` metres out from its wall. The infield has less than 0.
  const site = new Site({ x: -4, z: 9.6, dirX: 0.9268, dirZ: 0.3755 }, kit.steel, kit.heightAt);
  const parts = { site, base: site.g(0, 1) - 0.5 };
  gallery(kit);
  suites(kit, parts);
  hedge(kit);
  paddock(kit, parts);
  solar(kit);
}

interface Parts {
  site: Site;
  /** What the heights in the survey were measured from. */
  base: number;
}

/** A place behind the wall of the front straight, `up` metres above its foot. */
function behind({ track, barriers, heightAt }: Kit, s: number, v: number, up: number): V3 {
  const { main } = track.paths;
  const at = main.wrap(s);
  const wall = barriers.right[main.indexAt(at)]!;
  const [x, z] = main.pointAt(at, wall + v);
  return [x, heightAt(...main.pointAt(at, wall)) + up, z];
}

/** The roofed walk along the last row: a dark line over the crowd, with a white roof. */
function gallery(kit: Kit): void {
  const { steel } = kit;
  for (const [from, to] of [[FROM, SUITES], [END, TO]] as const) {
    const count = Math.round((to - from) / 9);
    for (let i = 0; i < count; i++) {
      const [a, b] = [from + ((to - from) * i) / count, from + ((to - from) * (i + 1)) / count];
      const p = (s: number, v: number, up: number) => behind(kit, s, v, up);
      const HIGH = 20.4;
      steel.quad(p(a, BACK - 0.6, HIGH), p(b, BACK - 0.6, HIGH), p(b, BACK + 7, HIGH), p(a, BACK + 7, HIGH), ROOF);
      steel.quad(p(a, BACK - 0.6, HIGH - 0.8), p(b, BACK - 0.6, HIGH - 0.8), p(b, BACK - 0.6, HIGH), p(a, BACK - 0.6, HIGH), DARK);
      steel.quad(p(a, BACK + 6.8, TOP - 1), p(b, BACK + 6.8, TOP - 1), p(b, BACK + 6.8, HIGH), p(a, BACK + 6.8, HIGH), DARK);
      steel.quad(p(a, BACK, TOP - 1), p(b, BACK, TOP - 1), p(b, BACK + 6.8, TOP - 1), p(a, BACK + 6.8, TOP - 1), DARK);
      const post = p(a, BACK, TOP);
      steel.wall(post, [post[0] + 0.3, post[1], post[2]], HIGH - TOP, 0.3, DARK);
    }
    for (const s of [from, to]) {
      const [low, high] = [TOP - 1, 20.4];
      steel.quad(behind(kit, s, BACK, low), behind(kit, s, BACK + 6.8, low), behind(kit, s, BACK + 6.8, high), behind(kit, s, BACK, high), DARK);
    }
  }
}

function suites({ room }: Kit, { site, base }: Parts): void {
  const block = (u0: number, u1: number, v0: number, v1: number, low: number, high: number, colour = WHITE, top = ROOF) =>
    site.box((u0 + u1) / 2, (v0 + v1) / 2, base + low, [u1 - u0, v1 - v0, high - low], colour, top);

  const [front, back] = [BACK + 0.2, 66];
  block(SUITES, END, front, back, -1, 26);
  // Two rows of dark windows over the crowd, with a white edge above each.
  for (const [low, high] of [[17.8, 20.7], [22, 25]] as const) {
    block(SUITES + 0.8, END - 0.8, front - 0.15, back + 0.15, low, high, GLASS, GLASS);
    block(SUITES - 0.4, END + 0.4, front - 1.5, back + 0.4, high, high + 0.8);
  }
  for (const u of [SUITES, END]) block(u - 0.12, u + 0.12, front + 1.5, back - 1.5, 22, 25, GLASS, GLASS);

  // Race control: two more floors, each smaller than the one below it.
  for (const [u0, u1, v0, v1, low] of [[CONTROL - 3, END, 52, 63.5, 25.8], [CONTROL + 1.5, END - 2, 53, 61, 29]] as const) {
    block(u0, u1, v0, v1, low, low + 0.8);
    block(u0 + 0.5, u1 - 0.5, v0 + 0.5, v1 - 0.5, low + 0.8, low + 2.6, GLASS, GLASS);
    block(u0 - 0.5, u1 + 0.5, v0 - 0.5, v1 + 0.5, low + 2.6, low + 3.3);
  }
  site.box(END - 5, 58, base + 32, [0.22, 0.22, 7], WHITE);

  // The steeples hold the stairs and the lifts.
  for (const u of [-137, -22]) {
    block(u - 3.5, u + 3.5, 62, 69, -1, 31);
    block(u - 3.9, u + 3.9, 61.6, 69.4, 31, 31.7);
    block(u - 2.1, u + 2.1, 63.4, 67.6, 31.7, 34.4);
    for (const [du, dv, long, deep] of [[0, 2.12, 1.5, 0.1], [0, -2.12, 1.5, 0.1], [2.12, 0, 0.1, 1.5], [-2.12, 0, 0.1, 1.5]] as const)
      site.box(u + du, 65.5 + dv, base + 32.2, [long, deep, 1.7], GLASS);
    block(u - 2.4, u + 2.4, 63.1, 67.9, 34.4, 34.8);
    block(u - 1.3, u + 1.3, 64.2, 66.8, 34.8, 36.8);
    site.hipRoof([u - 1.5, u + 1.5], [64, 67], base + 36.8, 5.4, 0, WHITE);
  }
  for (let u = SUITES; u <= END; u += 9) room.take(...site.at(u, 61), 9);

  // The long low building behind.
  block(-262, 110, 92, 102, 1, 8);
  for (let u = -262; u <= 110; u += 8) room.take(...site.at(u, 97), 8);
}

/** Between the wall and the seats, with sponsors' cloths over the first rows. */
function hedge(kit: Kit): void {
  const { steel, sign } = kit;
  const EACH = 11;
  for (let s = FROM, k = 0; s + EACH < TO; s += EACH, k++) {
    // Ways through to the seats.
    if (k % 8 !== 7) steel.wall(behind(kit, s, 5.6, -0.4), behind(kit, s + EACH, 5.6, -0.4), 2 + (k % 3) * 0.2, 2.2, HEDGE[k % 3]!);
    if (k % 2 === 0) continue;
    const lie = (at: number, v: number): V3 => behind(kit, at, 11 + v, 2.75 + v * 0.36);
    sign([lie(s + EACH, 0), lie(s - 4, 0), lie(s - 4, 3.4), lie(s + EACH, 3.4)], 1 + ((k >> 1) % 6));
  }
}

function paddock({ room, lap }: Kit, { site, base }: Parts): void {
  const block = (u0: number, u1: number, v0: number, v1: number, low: number, high: number, colour = WHITE, top = ROOF) =>
    site.box((u0 + u1) / 2, (v0 + v1) / 2, base + low, [u1 - u0, v1 - v0, high - low], colour, top);
  const clear = (u0: number, u1: number, v: number, r: number) => {
    for (let u = u0; u <= u1; u += r) room.take(...site.at(u, v), r);
  };

  // One building with the teams' garages, and higher halls in it.
  const [front, back] = [-119.5, -143];
  block(-232, 182, back, front, -3, 4.2);
  for (const [u0, u1] of [[-232, -219], [-92, -76], [80, 96], [170, 182]] as const) {
    block(u0, u1, back - 0.4, front + 0.4, -3, 7.6);
    site.box((u0 + u1) / 2, front + 0.5, base + 4, [u1 - u0 - 3, 0.1, 2], GLASS);
  }
  const DOOR = 6.5;
  for (const [u0, u1] of [[-219, -92], [-76, 80], [96, 170]] as const) {
    const count = Math.floor((u1 - u0) / DOOR);
    for (let i = 0; i < count; i++) {
      const u = u0 + (u1 - u0 - count * DOOR) / 2 + (i + 0.5) * DOOR;
      const v = front + 0.06;
      const low = site.g(u, v);
      const high = Math.min(low + 3.6, base + 3.6);
      const [a, b] = [u - DOOR / 2 + 0.6, u + DOOR / 2 - 0.6];
      site.faces.quad(site.p(b, v, low), site.p(a, v, low), site.p(a, v, high), site.p(b, v, high), i % 4 === 0 ? RED : i % 4 === 2 ? '#2f5fa5' : '#6d747b');
    }
  }
  clear(-232, 182, -131, 12);

  // The suites over the pits, and the higher ones in red and green in the middle.
  block(-195, -96, -79.5, -65, -2, 6);
  site.box(-145.5, -64.9, base + 2.6, [96, 0.1, 2.4], GLASS);
  clear(-195, -96, -72, 8);
  block(-18, 12, -88.5, -65, -2, 9.4, WHITE, GREEN);
  for (const y of [1.6, 5.4]) site.box(-3, -64.9, base + y, [28, 0.1, 2.5], GLASS);
  block(-18, 12, -83, -71, 9.4, 13.4, RED, RED);
  clear(-18, 12, -76, 12);

  // The two boards with the order of the race on them.
  for (const [u, v] of [[-251, -73], [198, -71]] as const) {
    if (!lap.free(...site.at(u, v), 2)) continue;
    const foot = site.g(u, v) - 0.5;
    site.box(u, v, foot, [4.4, 1.6, 15.6], BLACK);
    for (let i = 0; i < 9; i++) for (const side of [-1, 1]) site.box(u, v + side * 0.82, foot + 3 + i * 1.35, [3, 0.05, 0.7], YELLOW);
    site.box(u, v, foot + 15.6, [10, 2.2, 3.6], WHITE);
    for (const side of [-1, 1]) {
      site.box(u - 2.4, v + side * 1.12, foot + 16, [4.4, 0.05, 2.8], '#2458a6');
      site.box(u + 2.4, v + side * 1.12, foot + 16, [4.4, 0.05, 2.8], BLACK);
    }
    room.take(...site.at(u, v), 6);
  }
}

/** Where each row of the solar farm outside the North straight begins and ends: x for each z. */
const ROWS = { from: [[-1059, -132], [-881, -537], [-771, -507]], to: [[-1059, -131], [-951, -92], [-769, -462]] } as const;

function solar({ steel, room, heightAt }: Kit): void {
  const between = (line: readonly (readonly [z: number, x: number])[], z: number) => {
    const i = Math.max(1, line.findIndex(([at]) => at >= z));
    const [[z0, x0], [z1, x1]] = [line[i - 1]!, line[i]!];
    return x0 + ((x1 - x0) * (z - z0)) / (z1 - z0);
  };
  for (let z = -1050; z < -775; z += 17) {
    const [from, to] = [between(ROWS.from, z), between(ROWS.to, z)];
    const count = Math.ceil((to - from) / 45);
    for (let i = 0; i < count; i++) {
      const [x0, x1] = [from + ((to - from) * i) / count, from + ((to - from) * (i + 1)) / count];
      const [y0, y1] = [heightAt(x0, z), heightAt(x1, z)];
      // They look south.
      steel.quad([x0, y0 + 0.9, z + 3], [x1, y1 + 0.9, z + 3], [x1, y1 + 3, z - 3], [x0, y0 + 3, z - 3], '#33415c');
    }
    for (let x = from; x <= to; x += 14) room.take(x, z, 12);
  }
}

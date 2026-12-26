/** Places to watch from, and what stands over the road. From RallyX Manager (src/track/landmarks.ts and trackScene.ts). */
import type { Site, V3 } from './build';

type Rng = () => number;

export const GLASS = '#4a6070';
export const WHITE = '#efefeb';
const STEEL = '#6d7277';
/** Depth and height of a row of seats (m). */
const ROW = 0.95;
/** Room behind the seats of a big stand, for its hospitality row. */
const BACK = 6;

export const standDepth = (rows: number) => rows * ROW + BACK;
export const bleacherDepth = (rows: number) => rows * ROW + 1;

/** Height of the front row, so that no row lies under a bank that rises behind it. */
function frontOf(s: Site, length: number, rows: number, rise: number, up: number): number {
  let front = s.ground(0, length, 0, 1).hi + up;
  for (let t = 4; t < rows; t += 4) front = Math.max(front, s.ground(0, length, t * ROW, t * ROW).hi + 0.6 - t * rise);
  return front;
}

/** A big stand: seats on open scaffolding, a glazed hospitality row and a long white roof. */
export function grandstand(s: Site, length: number, rows: number, people: V3[], rng: Rng, cloths: readonly string[]): void {
  const rise = 0.55;
  const depth = rows * ROW;
  const front = frontOf(s, length, rows, rise, 2.2);
  const lo = s.ground(0, length, 0, depth + 5).lo - 0.5;
  for (let t = 0; t < rows; t++) {
    const y = front + t * rise;
    s.box(length / 2, t * ROW + ROW / 2, y - 0.5, [length, ROW, 0.5], '#8d9195', t % 2 ? '#a5a9ad' : '#b1b5b8');
    for (let u = 0.6; u < length - 0.3; u += 0.66) {
      // Aisles every 14 m, and a few empty seats.
      if (u % 14 < 1.2 || rng() < 0.15) continue;
      people.push(s.p(u, t * ROW + 0.5, y));
    }
  }
  s.box(length / 2, -0.1, front - 1.1, [length, 0.2, 1.3], '#e8eaeb');
  const backY = front + rows * rise;
  s.box(length / 2, depth + 2.6, backY - 0.4, [length, 5.2, 0.4], '#d7dadc');
  s.box(length / 2, depth + 3.6, backY, [length, 3.2, 3], '#e9ebec');
  s.box(length / 2, depth + 1.95, backY + 0.7, [length - 1, 0.15, 1.9], GLASS);
  // The roof slopes forward over the back rows.
  const roofY = backY + 3.3;
  const fv = depth * 0.42;
  const low = [
    s.p(-1, fv, roofY + 1.5),
    s.p(length + 1, fv, roofY + 1.5),
    s.p(length + 1, depth + BACK, roofY),
    s.p(-1, depth + BACK, roofY),
  ] as const;
  const high = low.map(([x, y, z]): V3 => [x, y + 0.45, z]);
  s.faces.quad(low[0], low[1], low[2], low[3], '#d5d9dc');
  s.faces.quad(high[3]!, high[2]!, high[1]!, high[0]!, '#f7f8f8');
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    s.faces.quad(low[i]!, low[j]!, high[j]!, high[i]!, '#dfe2e4');
  }
  const bay = length / Math.round(length / 7);
  for (let u = 0; u <= length + 0.01; u += bay) {
    const deck = front + (fv / ROW) * rise;
    s.box(u, fv + 1, deck, [0.14, 0.14, roofY + 1.2 - deck], '#c9cdd0');
    for (const v of [0.2, depth * 0.5, depth + 5]) {
      const top = v > depth ? roofY : front + (v / ROW) * rise - 0.5;
      s.box(u, v, lo, [0.16, 0.16, top - lo], STEEL);
    }
    s.beam([u, 0.2, lo + 0.4], [u, depth + 5, backY - 0.8], 0.12, '#7d8287');
  }
  for (let y = lo + 2.5; y < backY; y += 2.5) s.box(length / 2, depth + 5, y, [length, 0.1, 0.1], '#7d8287');
  for (let u = 0, k = 0; u < length - 5; u += 7, k++)
    s.box(u + 3.5, -0.25, front - 2.2, [6.6, 0.08, 1.05], cloths[k % cloths.length]!);
}

/** A low concrete stand without a roof: rows of seats between white walls, with stairs every 12 m. */
export function bleachers(s: Site, length: number, rows: number, people: V3[], rng: Rng, seats: string): void {
  const rise = 0.42;
  const depth = rows * ROW;
  const lo = s.ground(0, length, 0, depth).lo - 0.5;
  const front = frontOf(s, length, rows, rise, 0.9);
  const bay = length / Math.max(1, Math.round(length / 12));
  for (let t = 0; t < rows; t++) {
    const y = front + t * rise;
    const v = t * ROW + ROW / 2;
    s.box(length / 2, v, lo, [length, ROW, y - lo], '#d9d6cd', '#c9c6bd');
    for (let u = 0; u < length - 0.1; u += bay) s.box(u + bay / 2, v + 0.15, y, [bay - 1.5, 0.45, 0.34], seats);
    for (let u = 1; u < length - 0.8; u += 0.62) {
      if (u % bay < 0.9 || u % bay > bay - 0.9 || rng() < 0.45) continue;
      people.push(s.p(u, v, y + 0.1));
    }
  }
  const top = front + rows * rise;
  s.box(length / 2, -0.12, lo, [length + 0.6, 0.25, front - lo + 0.7], WHITE);
  s.box(length / 2, depth + 0.15, lo, [length + 0.6, 0.3, top - lo + 0.9], '#e6e3da', WHITE);
  for (const u of [-0.15, length + 0.15])
    for (let t = 0; t < rows; t += 2)
      s.box(u, (t + 1) * ROW, lo, [0.3, ROW * 2, front + t * rise + 1 - lo], WHITE);
}

/** A long low stand under a sheet roof that slopes down to the back. */
export function coveredStand(s: Site, length: number, rows: number, people: V3[], rng: Rng, seats: string): void {
  const rise = 0.42;
  const depth = rows * ROW;
  const front = frontOf(s, length, rows, rise, 0.8);
  const { lo } = s.ground(0, length, 0, depth);
  for (let t = 0; t < rows; t++) {
    const y = front + t * rise;
    const v = t * ROW + ROW / 2;
    s.box(length / 2, v, t ? y - rise : lo - 0.5, [length, ROW, t ? rise : y - lo + 0.5], '#cfccc4', '#bdbab2');
    s.box(length / 2, v + 0.2, y, [length - 1, 0.4, 0.3], seats);
    for (let u = 0.8; u < length - 0.6; u += 0.62) if (u % 11 > 1.2 && rng() < 0.62) people.push(s.p(u, v, y + 0.1));
  }
  s.box(length / 2, depth + 0.1, lo - 0.5, [length, 0.2, front - lo + rows * rise + 1.6], '#a9aeb2');
  s.box(length / 2, -0.05, lo - 0.5, [length, 0.12, front - lo + 1.4], '#e8eaeb');
  const [high, low] = [front + 5.8, front + 4.7];
  const [v0, v1] = [-0.9, depth + 0.7];
  s.faces.quad(s.p(length + 0.5, v0, high), s.p(-0.5, v0, high), s.p(-0.5, v1, low), s.p(length + 0.5, v1, low), '#9aa0a5');
  s.box(length / 2, v0, high - 0.45, [length + 1, 0.12, 0.5], '#2a4f8f');
  const bay = length / Math.round(length / 6.5);
  for (let u = 0; u <= length + 0.01; u += bay) {
    for (const [v, top] of [[0.1, high - 0.1], [depth, low + 0.1]] as const) s.box(u, v, lo - 0.5, [0.16, 0.16, top - lo + 0.5], STEEL);
    s.beam([u, v0, high - 0.2], [u, v1, low - 0.2], 0.14, STEEL);
  }
}

/**
 * The start lights, on a beam from `u` = `from` to `length`, high above `road`, the highest road under it.
 * It stands on posts at both ends, or only on a thicker one at `length` if it doesn't begin at 0.
 */
export function startGantry(s: Site, length: number, road: number, from = 0): void {
  const top = road + 6.6;
  if (from > 0) s.box(length, 0, s.g(length, 0) - 0.5, [0.4, 0.6, top - s.g(length, 0) + 1.8], '#2c2f33');
  else for (const u of [0, length]) s.box(u, 0, s.g(u, 0) - 0.5, [0.36, 0.36, top - s.g(u, 0) + 0.5], '#2c2f33');
  const long = length - from;
  const middle = from + long / 2;
  // Two chords with bracing between them: the barriers it reaches over are up to 45 m apart.
  for (const h of [0, 1.3]) s.box(middle, 0, top + h, [long + 0.4, 0.3, 0.22], '#2c2f33');
  const bays = Math.round(long / 1.6);
  for (let k = 0; k < bays; k++) {
    const [u0, u1] = [from + (k * long) / bays, from + ((k + 1) * long) / bays];
    s.beam([u0, 0, top + (k % 2 ? 1.3 : 0.1)], [u1, 0, top + (k % 2 ? 0.1 : 1.3)], 0.12, '#4a4f55');
  }
  for (let i = -2; i <= 2; i++)
    for (const v of [-0.3, 0.3]) {
      s.box(middle + i * 1.1, v, top + 0.1, [0.9, 0.3, 1.2], '#17191c');
      s.box(middle + i * 1.1, v * 1.6, top + 0.35, [0.55, 0.12, 0.55], '#c8262c');
    }
}

/** A footbridge over the road, with stairs down behind the barriers at both ends. */
export function footbridge(s: Site, length: number, road: number, colour: string): void {
  const deck = road + 6.4;
  const [wide, tall] = [3.4, 2.3];
  for (const u of [0, length]) {
    const g = s.ground(u - 1, u + 1, -1, 1);
    for (const v of [-1.3, 1.3]) s.box(u, v, g.lo - 0.5, [0.7, 0.5, deck - g.lo + 0.5], '#25272b');
  }
  s.box(length / 2, 0, deck, [length + 3, wide, 0.5], '#34373b');
  // The sides in panels, one in three in the circuit's colour.
  const panels = Math.round((length + 3) / 4);
  for (let k = 0; k < panels; k++) {
    const du = (length + 3) / panels;
    const u = -1.5 + (k + 0.5) * du;
    for (const v of [-wide / 2, wide / 2]) s.box(u, v, deck, [du, 0.14, tall], k % 3 === 1 ? colour : '#e9ebec');
  }
  s.box(length / 2, 0, deck + tall, [length + 3.4, wide + 0.4, 0.3], '#2a2d31', '#3b3f44');
  for (const [u, way] of [
    [-1.5, -1],
    [length + 1.5, 1],
  ] as const) {
    const steps = 9;
    const foot = s.g(u + way * steps, 0);
    for (let k = 0; k < steps; k++) {
      const top = deck + 0.5 - ((k + 1) / steps) * (deck + 0.5 - foot);
      const base = Math.min(foot, s.g(u + way * k, 0)) - 0.5;
      s.box(u + way * (k + 0.5), 0, Math.max(base, top - 1), [1, 2.4, top - Math.max(base, top - 1)], '#8d9195');
    }
  }
}
/** Length of the stairs beyond each end of the bridge, landing included (m). */
export const STAIRS = 11;

/** A big screen on a scaffold, facing the road: a road under a sky, with a timing strip. */
export function screen(s: Site, length: number, depth: number): void {
  const g = s.ground(0, length, 0, depth);
  const top = g.hi + 2.2;
  const high = length * 0.6;
  for (const u of [0.4, length / 2, length - 0.4])
    for (const v of [0.3, depth - 0.3]) s.box(u, v, g.lo - 0.5, [0.25, 0.25, top - g.lo + 0.5], STEEL);
  s.box(length / 2, depth / 2, top, [length, depth, high], '#1c1e21', '#2a2d31');
  const picture: [from: number, to: number, colour: string][] = [
    [0, 0.42, '#5b6b7c'],
    [0.42, 0.55, '#6f9a45'],
    [0.55, 0.88, '#7fb0dc'],
    [0.88, 1, '#e8edf2'],
  ];
  for (const [from, to, colour] of picture)
    s.box(length / 2, -0.06, top + 0.5 + from * (high - 1), [length - 1, 0.12, (to - from) * (high - 1)], colour);
}

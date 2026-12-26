/**
 * What Bern put up for its race in 2019 by the Bear Pit: the hall for the guests of honour, the podium in front of it and
 * a smaller tent on the Nydegg bridge. The hall is 30 by 45 m with two floors, a white tent roof on arches and a terrace.
 * It stood on scaffolding over the old round pits, between the bridge and the restaurant, open towards turn 4: all from
 * its builders' photos (framewert.com) and the plan for the residents (bsd-bern.ch). Heights and details are by eye.
 */
import type { Frame, Site, V3 } from './build';
import { strokes } from './burke';

/** Its front looks north over the square at turn 4, and its long side at the river. */
export const VIP_HALL: { frame: Frame; long: number; deep: number } = { frame: { x: -94, z: 478.5, dirX: 1, dirZ: 0 }, long: 30, deep: 45 };
/** The square in front of the hall, with the podium. */
export const PODIUM: typeof VIP_HALL = { frame: { x: -86, z: 462.5, dirX: 1, dirZ: 0 }, long: 14, deep: 9.5 };
/** The public stand outside turn 1, across the end of the closed street there. */
export const CORNER_STAND = { frame: { x: -121.7, z: -117.3, dirX: -0.66, dirZ: 0.751 }, long: 22, rows: 9 };
/** The tent on the bridge, along its deck (m). */
const BRIDGE_TENT = { frame: { x: -147, z: 440.4, dirX: 0.9945, dirZ: 0.1049 }, long: 42, deep: 12, deck: -45.4 };

const WHITE = '#f4f5f3';
const FRAME = '#d9dcdc';
const GLASS = '#8fa9b5';
const NAVY = '#1b2b4a';
const DECK = '#a58f74';
const STEEL = '#6d7277';
const SEATS = '#27406e';
/** Between the floors, and the height of the first above the square (m). */
const STOREY = 4.2;
const FOOT = 0.9;
/** The seats in front of the ground floor, the viewing deck over them, and where the glass of each floor is. */
const ROWS = 5;
const LOWER = 6;
const UPPER = 9;

export function vipHall(s: Site, people: V3[], rng: () => number): void {
  const { long, deep } = VIP_HALL;
  const square = s.ground(0, long, 0, 12);
  const { lo } = s.ground(0, long, 0, deep);
  const first = square.hi + FOOT;
  const second = first + STOREY;
  const eaves = second + 3.4;
  const crowd = (u0: number, u1: number, v0: number, v1: number, y: number, share: number) => {
    for (let u = u0; u < u1; u += 0.75) for (let v = v0; v < v1; v += 0.8) if (rng() < share) people.push(s.p(u + (rng() - 0.5) * 0.4, v + (rng() - 0.5) * 0.3, y));
  };

  // Rows of seats that step down from the ground floor to the barrier.
  for (let t = 0; t < ROWS; t++) {
    const y = first - (ROWS - 1 - t) * 0.32 + 0.5;
    const v = 0.6 + t * 1.05;
    s.box(long / 2, v, square.lo - 1, [long, 1.05, y - square.lo + 1], FRAME, '#c3c7c9');
    s.box(long / 2, v + 0.25, y, [long - 3, 0.4, 0.35], SEATS);
    for (let u = 2; u < long - 1.6; u += 0.7) if (Math.abs(u - long / 2) > 1 && rng() < 0.8) people.push(s.p(u, v, y + 0.1));
  }
  // The floors, the lower one on legs where the bank falls away.
  s.box(long / 2, (LOWER + deep) / 2, first - 0.4, [long, deep - LOWER + 1.6, 0.6], FRAME, DECK);
  for (let u = 0.4; u <= long; u += (long - 0.8) / 4) for (let v = LOWER; v <= deep; v += (deep - LOWER) / 5) s.box(u, v, lo - 2, [0.35, 0.35, first - lo + 1.7], STEEL);
  s.box(long / 2, deep / 2 + 0.7, second - 0.45, [long + 1, deep - 1.4, 0.45], WHITE, DECK);
  for (let u = 0.4; u <= long; u += (long - 0.8) / 4) s.box(u, 1.8, square.lo - 1, [0.25, 0.25, second - square.lo + 0.8], WHITE);

  // Glass between white posts, on both floors and all four sides.
  for (const [from, y, high] of [[LOWER, first + 0.2, STOREY - 0.65], [UPPER, second, eaves - second]] as const) {
    s.box(long / 2, (from + deep) / 2, y, [long - 0.6, deep - from - 0.4, high], GLASS, WHITE);
    for (let u = 0; u <= long; u += 3) for (const v of [from + 0.15, deep - 0.15]) s.box(Math.min(long - 0.35, Math.max(0.35, u)), v, y, [0.18, 0.3, high], WHITE);
    for (let v = from; v <= deep; v += 3.9) for (const u of [0.25, long - 0.25]) s.box(u, v, y, [0.3, 0.18, high], WHITE);
  }

  // The viewing deck along the front and down the side above the river: glass to lean on, and guests.
  const SIDE = 4;
  s.box(-SIDE / 2, deep / 2, second - 0.45, [SIDE, deep - 2, 0.45], WHITE, DECK);
  for (let v = 3; v < deep; v += 9.5) s.box(0.3 - SIDE, v, s.g(0.3 - SIDE, v) - 1, [0.25, 0.25, second - s.g(0.3 - SIDE, v) + 0.6], WHITE);
  const rail = (u: number, v: number, du: number, dv: number) => {
    s.box(u, v, second, [du, dv, 1], '#a9c0cb');
    s.box(u, v, second + 1, [du + 0.06, dv + 0.06, 0.08], WHITE);
  };
  rail((long - SIDE) / 2, 1.35, long + SIDE, 0.08);
  rail(-SIDE, deep / 2, 0.08, deep - 2.6);
  rail(-SIDE / 2, deep - 1.3, SIDE, 0.08);
  rail(long + 0.3, 5, 0.08, 7.4);
  crowd(0.6 - SIDE, long - 0.6, 1.9, 4.3, second, 0.72);
  crowd(0.6 - SIDE, long - 0.6, 4.6, 7.8, second, 0.22);
  crowd(0.5 - SIDE, -1.2, 8, deep - 2, second, 0.3);
  // Parasols and high tables further back.
  for (let u = 4; u < long; u += 5.5) {
    s.box(u, 6.4, second, [0.7, 0.7, 1.1], WHITE);
    s.box(u, 6.4, second, [0.07, 0.07, 2.5], STEEL);
    s.hipRoof([u - 1.5, u + 1.5], [4.9, 7.9], second + 2.3, 0.6, 0, WHITE);
  }

  // The name on the edge of the deck.
  s.box(long / 2, 1.05, second - 1.35, [long + 1, 0.2, 1.35], NAVY);
  strokes('BERN', 0.85, (a, b) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [nx, ny] = [((a[1] - b[1]) / l) * 0.08, ((b[0] - a[0]) / l) * 0.08];
    // Seen from the road, `u` runs to the left.
    for (const u of [long * 0.2, long * 0.5, long * 0.8]) {
      const p = ([right, up]: readonly [number, number], side: number): V3 => s.p(u - right - nx * side, 0.93, second - 1.1 + up + ny * side);
      s.faces.quad(p(a, 1), p(b, 1), p(b, -1), p(a, -1), WHITE);
    }
  });

  // The tent: a round white roof on arches, open at the front over the deck.
  const ARCH = 10;
  const [from, to] = [5.2, deep + 0.8];
  const rib = (i: number): [u: number, y: number] => [long / 2 - Math.cos((i / ARCH) * Math.PI) * (long / 2 + 0.7), eaves - 0.2 + Math.sin((i / ARCH) * Math.PI) * 5.2];
  for (let i = 0; i < ARCH; i++) {
    const [[u0, y0], [u1, y1]] = [rib(i), rib(i + 1)];
    s.faces.quad(s.p(u0, from, y0), s.p(u1, from, y1), s.p(u1, to, y1), s.p(u0, to, y0), i % 2 ? WHITE : '#eaecea');
    for (const [v, colour] of [[UPPER, GLASS], [deep, FRAME]] as const) s.faces.quad(s.p(u0, v, eaves - 0.2), s.p(u1, v, eaves - 0.2), s.p(u1, v, y1), s.p(u0, v, y0), colour);
    for (let v = from; v <= to; v += (to - from) / 6) s.beam([u0, v, y0 + 0.05], [u1, v, y1 + 0.05], 0.22, FRAME);
  }
}

/** The winners' stage with its back to the road and a screen over it, as the guests in the hall see it. */
export function podium(s: Site): void {
  const { long, deep } = PODIUM;
  const { lo, hi } = s.ground(4, long, 1, deep - 1);
  s.box(long - 2.5, deep / 2, lo - 0.5, [5, deep - 2, hi - lo + 1.3], NAVY, '#23a7c4');
  s.box(long - 0.3, deep / 2, hi + 0.8, [0.5, deep - 1, 5.5], '#1c5fc0');
  s.box(long - 0.7, deep / 2, hi + 3.2, [0.3, 5, 2.6], '#20242c');
  for (const [v, high] of [[-1.8, 0.7], [0, 1], [1.8, 0.45]] as const) s.box(long - 2.6, deep / 2 + v, hi + 0.8, [1.6, 1.7, high], WHITE);
}

/** One glazed floor on scaffolding over the bridge's roadway, under a white roof. */
export function bridgeTent(siteAt: (frame: Frame) => Site): void {
  const { frame, long, deep, deck } = BRIDGE_TENT;
  const s = siteAt(frame);
  const floor = deck + 3.6;
  for (let u = 0.3; u <= long; u += (long - 0.6) / 7) for (const v of [0.3, deep - 0.3]) {
    s.box(u, v, deck - 0.5, [0.25, 0.25, 4], STEEL);
    s.box(u, v, floor, [0.2, 0.2, 2.9], WHITE);
  }
  s.box(long / 2, deep / 2, floor - 0.4, [long, deep, 0.4], FRAME, DECK);
  s.box(long / 2, deep / 2, floor, [long - 1, deep - 1.4, 2.8], GLASS, WHITE);
  s.hipRoof([-0.5, long + 0.5], [-0.5, deep + 0.5], floor + 2.8, 2.6, 0, WHITE);
}

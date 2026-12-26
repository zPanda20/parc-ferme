/**
 * The stands of the Sambódromo do Anhembi, along both sides of the start straight: Oscar Niemeyer's concrete of 1991.
 * Where they stand, how deep and how high they are is from the city's laser survey of 2017. How many rows they have,
 * and the boxes under them, are by eye.
 */
import { hash2, type Frame, type Site, type V3 } from './build';

type Rng = () => number;

interface Stand {
  frame: Frame;
  long: number;
  deep: number;
  build: (site: Site, long: number, people: V3[], rng: Rng) => void;
}

const CONCRETE = '#d6d3ca';
const STEP = ['#c9c6bd', '#bfbcb3'];
const SHADE = '#a9a69d';
const DARK = '#3c4247';
const GLASS = '#5a7382';
const WHITE = '#f0f0ec';
const PAINTS = ['#2f7d46', '#f0bd1c', '#1f56a8'];

/** The way the Sambadrome runs, to the east. */
const [EAST, SOUTH] = [0.9997, -0.0245];
/** Seats start this high over the avenue, and end that high, this far back (m). */
const RAISED = { front: 4.6, back: 9.9, deep: 13.2, rows: 12 };

/** Rows of seats from one height to another. `inset` leaves the ends of the row out. */
function rows(s: Site, [u0, u1]: readonly [number, number], [v0, v1]: readonly [number, number], [y0, y1]: readonly [number, number], count: number, people: V3[], rng: Rng, inset: (row: number) => number = () => 0): void {
  const [deep, rise] = [(v1 - v0) / count, (y1 - y0) / count];
  for (let t = 0; t < count; t++) {
    const [a, b, v, y] = [u0 + inset(t), u1 - inset(t), v0 + t * deep, y0 + t * rise];
    s.faces.quad(s.p(a, v, y - rise), s.p(b, v, y - rise), s.p(b, v, y), s.p(a, v, y), SHADE);
    s.faces.quad(s.p(a, v, y), s.p(b, v, y), s.p(b, v + deep, y), s.p(a, v + deep, y), STEP[t % 2]!);
    for (let u = a + 0.8; u < b - 0.6; u += 0.7) if (u % 13 > 1.3 && rng() < 0.4) people.push(s.p(u, v + deep / 2, y));
  }
}

/** One of the eight long stands: seats over a row of boxes that open to the avenue. */
function raised(s: Site, long: number, people: V3[], rng: Rng): void {
  const { front, back, deep, rows: count } = RAISED;
  const { lo, hi } = s.ground(0, long, 0, deep);
  const [y0, y1] = [hi + front, hi + back];
  rows(s, [0, long], [0.3, deep], [y0, y1], count, people, rng);
  s.box(long / 2, 0.15, y0 - 1.3, [long, 0.3, 2.2], CONCRETE);
  // The boxes, with a coloured band over them.
  s.box(long / 2, deep / 2 + 1, lo - 0.5, [long - 0.4, deep - 3, y0 - 1.2 - lo + 0.5], DARK);
  const bays = Math.round(long / 6.5);
  for (let k = 0; k <= bays; k++) s.box(0.2 + ((long - 0.4) * k) / bays, 1.3, lo - 0.5, [0.35, 2.4, y0 - 0.8 - lo], CONCRETE);
  for (let k = 0; k < bays; k++) s.box(((k + 0.5) * long) / bays, -0.03, y0 - 1.1, [long / bays - 0.5, 0.1, 0.9], hash2(k, 3) < 0.45 ? PAINTS[k % 3]! : WHITE);
  // The ends and the back.
  for (const u of [0, long]) s.faces.quad(s.p(u, 0.3, y0 - 1.3), s.p(u, deep, y0 - 1.3), s.p(u, deep, y1 + 1), s.p(u, 0.3, y0 + 0.6), CONCRETE);
  s.box(long / 2, deep, y0 - 1.3, [long, 0.3, y1 - y0 + 2.3], CONCRETE);
}

/** The Arquibancada Monumental: seats down to the avenue, and a second tier high over them. */
function monumental(s: Site, long: number, people: V3[], rng: Rng): void {
  const { lo, hi } = s.ground(0, long, 0, 46);
  const middle = long / 2;
  rows(s, [0, long], [0.3, 20], [hi + 1.6, hi + 7.6], 14, people, rng, (t) => (t < 7 ? 0 : t < 11 ? 9 : 14));
  s.box(middle, 0.1, lo - 0.5, [long, 0.3, hi + 2.4 - lo], CONCRETE);
  s.box(middle, 13, lo - 0.5, [long - 29, 13.6, hi + 4.4 - lo], SHADE);
  // Two floors of boxes under the upper tier, which narrows towards the back.
  const half = 42;
  s.box(middle, 28, lo - 0.5, [half * 2 + 12, 15.6, hi + 8.6 - lo], CONCRETE);
  for (const y of [9, 12]) {
    s.box(middle, 26, hi + y - 0.8, [half * 2 + 6, 11, 0.6], WHITE);
    s.box(middle, 27, hi + y - 0.2, [half * 2 + 2, 10, 2.4], GLASS);
  }
  for (let k = 0; k <= 14; k++) s.box(middle - half + 1 + ((half * 2 - 2) * k) / 14, 21.4, hi + 8, [0.4, 0.8, 6.6], CONCRETE);
  rows(s, [middle - half, middle + half], [20.6, 37], [hi + 15.2, hi + 23.6], 14, people, rng, (t) => (t < 8 ? 0 : 16));
  s.box(middle, 20.5, hi + 14, [half * 2, 0.4, 2.2], CONCRETE);
  for (const way of [-1, 1]) {
    s.faces.quad(s.p(middle + way * half, 20.6, hi + 14), s.p(middle + way * half, 30, hi + 14), s.p(middle + way * half, 30, hi + 20.4), s.p(middle + way * half, 20.6, hi + 15.8), CONCRETE);
    s.box(middle + way * (half - 8), 30, hi + 14, [16, 0.4, 6.4], CONCRETE);
    s.faces.quad(s.p(middle + way * (half - 16), 30, hi + 14), s.p(middle + way * (half - 16), 37, hi + 14), s.p(middle + way * (half - 16), 37, hi + 24.6), s.p(middle + way * (half - 16), 30, hi + 20.6), CONCRETE);
  }
  s.box(middle, 37.1, hi + 8, [half * 2 - 32, 0.6, 16.8], CONCRETE);
  // Stairs at the back.
  for (const u of [-34, 0, 34]) s.box(middle + u, 42, lo - 0.5, [13, 9, hi + 10.5 - lo], CONCRETE, STEP[0]);
}

/** On the south side the front runs east and the seats rise to the south, on the north side the other way round. */
const south = (x: number, z: number, long: number): Stand => ({ frame: { x, z, dirX: EAST, dirZ: SOUTH }, long, deep: RAISED.deep + 0.3, build: raised });
const north = (x: number, z: number, long: number): Stand => ({ frame: { x, z, dirX: -EAST, dirZ: -SOUTH }, long, deep: RAISED.deep + 0.3, build: raised });

export const SAMBADROME: readonly Stand[] = [
  south(-307.4, 19.1, 77.5),
  south(-208.9, 18.1, 66),
  south(-131.4, 17, 78),
  { frame: { x: -9.9, z: 14.4, dirX: EAST, dirZ: SOUTH }, long: 126, deep: 46.5, build: monumental },
  south(134.1, 11, 77.5),
  north(-229.9, -7.4, 78.5),
  north(-143.2, -8.9, 66),
  north(-52.9, -10.9, 78.5),
  north(211.6, -16.4, 78.5),
];

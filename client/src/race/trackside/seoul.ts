/**
 * The two stadiums of Seoul's Jamsil sports complex: the Olympic Stadium of 1984, which the lap runs through, and the
 * baseball stadium behind the pits. The outlines of both, of the Olympic Stadium's roof opening and of the baseball
 * field are OpenStreetMap's. The colours of the Olympic Stadium follow photos of the race. No heights are published:
 * those, the number of ribs and the look of the baseball stadium's stands are by eye.
 */
import { barriersOf, type Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import { runoff } from '../../../../rules/openwheel/runoff';
import { FlatBuilder, hash2, type V3 } from './build';
import { middleOf, ringOf, turned, type HeightAt, type Ring } from './landmarks';
import type { Roof } from './overpass';
import type { Room } from './room';
import { drawPeople } from './trackside';

/** Outlines, as x, z of each corner. */
const OLYMPIC = {
  roof: ringOf([-119, -283, -136, -295, -153, -315, -169, -337, -179, -363, -184, -390, -183, -417, -177, -444, -166, -469, -151, -490, -131, -509, -108, -523, -82, -531, -54, -535, -27, -533, 0, -526, 35, -505, 54, -485, 66, -463, 74, -437, 79, -410, 79, -383, 72, -356, 61, -331, 43, -304, 17, -283, -6, -272, -44, -264, -75, -267, -101, -274]),
  opening: ringOf([-108, -495, -123, -480, -134, -457, -139, -429, -139, -393, -135, -375, -123, -339, -111, -320, -92, -303, -77, -294, -58, -289, -43, -289, -21, -292, -4, -300, 12, -312, 26, -330, 35, -354, 39, -377, 40, -407, 35, -437, 26, -463, 14, -484, 2, -496, -15, -507, -39, -515, -72, -514, -96, -504]),
  /** Where the stands start, around the running track. */
  rim: ringOf([-128, -399, -128, -418, -127, -427, -125, -437, -120, -455, -114, -467, -104, -477, -90, -484, -72, -490, -55, -491, -38, -488, -25, -481, -13, -471, -4, -458, 5, -436, 10, -417, 12, -392, 11, -365, 8, -350, 1, -333, -8, -322, -20, -313, -34, -309, -49, -307, -68, -307, -82, -312, -95, -321, -107, -335, -118, -356, -125, -378]),
  grass: ringOf([-98, -447, -28, -456, -15, -346, -84, -338]),
};
const BASEBALL = {
  outer: ringOf([-186, -77, -165, -87, -143, -91, -120, -90, -98, -84, -78, -73, -61, -58, -48, -40, -40, -19, -36, 4, -37, 26, -44, 48, -55, 67, -70, 84, -94, 99, -120, 107, -148, 108, -174, 100, -198, 86, -217, 66, -230, 42, -235, 15, -233, -12, -224, -38, -208, -60]),
  field: ringOf([-133, -50, -168, -21, -186, -2, -209, 11, -210, 22, -208, 41, -201, 54, -195, 64, -185, 73, -170, 83, -153, 89, -135, 92, -118, 89, -100, 82, -88, 74, -84, 69, -75, 58, -73, 50, -83, 27, -89, 6, -101, -39, -107, -45, -117, -50, -126, -51]),
  /** The grass of the outfield, beside the foul lines, and inside the bases. */
  grass: [
    ringOf([-109, 8, -102, 2, -77, 52, -81, 59, -93, 72, -105, 79, -121, 84, -143, 86, -158, 82, -177, 71, -190, 59, -198, 45, -204, 27, -205, 15, -180, 1, -155, -14, -153, -5, -148, 3, -140, 10, -130, 14, -121, 14, -115, 12]),
    ringOf([-155, -14, -184, 3, -164, -16, -141, -38, -133, -50, -126, -51, -117, -50, -107, -45, -101, -39, -98, -28, -102, -27, -93, 3, -90, 26, -108, -10, -118, -29, -117, -33, -122, -36, -125, -32, -146, -22]),
    ringOf([-111, -13, -113, -10, -112, -7, -127, 1, -133, -1, -141, -15, -139, -17, -140, -21, -124, -30, -119, -28]),
  ],
  home: new THREE.Vector2(-121.6, -33.4),
  /** From home plate to centre field. */
  out: new THREE.Vector2(-0.21, 0.978),
};

const CONCRETE = '#cfcdc6';
const SHADE = '#a9a8a3';
const DARK = '#4b5156';
const WHITE = '#f0efea';
const RIB = '#ece8dd';
const RED = '#c8303a';
const YELLOW = '#c9b45a';
const GREEN = '#7fa98b';
const ROOF = ['#9db1bf', '#a5b8c5'];
const ROOF_BAND = '#8398a7';
const STEEL = '#70777c';
const INFIELD = '#7f9c4c';
const APRON = '#5f9a72';
const CLAY = '#b4543f';
const TUNNEL = '#6b6e71';
/** Sponsors' cloths on the walls between the tiers, as at the race. */
const CLOTHS = ['#3fa9dc', '#3fa9dc', '#e9ebec', '#3fa9dc', '#e2b62c', '#3fa9dc'];

/** A stadium: bays all the way round, each running outwards from the field. */
class Bowl {
  constructor(
    readonly faces: FlatBuilder,
    readonly bays: number,
    private readonly inner: Ring,
    private readonly outer: Ring,
    private readonly middle: THREE.Vector2,
    /** Height of the field. */
    readonly floor: number,
  ) {}

  /** Metres from the middle to an outline, in the direction of bay `k`. */
  reach(ring: Ring, k: number): number {
    const a = (k / this.bays) * Math.PI * 2;
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    let far = 0;
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length]!;
      const [px, pz, ex, ez] = [p.x - this.middle.x, p.y - this.middle.y, q.x - p.x, q.y - p.y];
      const across = dx * ez - dz * ex;
      if (Math.abs(across) < 1e-9) return;
      const along = (px * dz - pz * dx) / across;
      if (along >= -1e-9 && along <= 1 + 1e-9) far = Math.max(far, (px * ez - pz * ex) / across);
    });
    return far;
  }

  /** Metres from the middle, in the direction of bay `k`. */
  out(k: number, metres: number, up: number): V3 {
    const a = (k / this.bays) * Math.PI * 2;
    return [this.middle.x + Math.cos(a) * metres, this.floor + up, this.middle.y + Math.sin(a) * metres];
  }

  private readonly known = new Map<number, [inner: number, outer: number]>();

  /** `t` runs from 0 at the field to 1 at the outer wall. */
  at(k: number, t: number, up: number): V3 {
    const key = ((k % this.bays) + this.bays) % this.bays;
    let ends = this.known.get(key);
    if (!ends) this.known.set(key, (ends = [this.reach(this.inner, key), this.reach(this.outer, key)]));
    return this.out(k, ends[0] + (ends[1] - ends[0]) * t, up);
  }

  /** From one end of a bay to the other, between two heights or two places. */
  strip(k: number, [t0, y0]: Place, [t1, y1]: Place, colour: string, from = 0, to = 1): void {
    this.faces.quad(this.at(k + from, t0, y0), this.at(k + from, t1, y1), this.at(k + to, t1, y1), this.at(k + to, t0, y0), colour);
  }

  /** Rows of seats in one bay, with an aisle at its start. */
  tier(k: number, [t0, y0]: Place, [t1, y1]: Place, rows: number, seats: (row: number) => string, people?: V3[]): void {
    const AISLE = 0.13;
    for (let row = 0; row < rows; row++) {
      const [a, b] = [row / rows, (row + 1) / rows];
      const [near, far] = [t0 + (t1 - t0) * a, t0 + (t1 - t0) * b];
      const [low, high] = [y0 + (y1 - y0) * a, y0 + (y1 - y0) * b];
      const seat = seats(row);
      this.strip(k, [near, low], [near, high], shaded(seat), AISLE);
      this.strip(k, [near, high], [far, high], seat, AISLE);
      if (!people) continue;
      const wide = Math.hypot(...([0, 2] as const).map((i) => this.at(k + 1, near, 0)[i] - this.at(k, near, 0)[i]));
      // They sit together in some blocks and leave others almost empty.
      const share = 0.04 + 0.2 * hash2(k, Math.floor(row / 4));
      for (let u = AISLE + 0.4 / wide; u < 1 - 0.2 / wide; u += 0.75 / wide) if (hash2(k * 97 + Math.round(u * 500), row + 300) < share) people.push(this.at(k + u, (near + far) / 2, high));
    }
    // The aisle lies on the edges of the rows, so that nobody sees in under them.
    const step = (y1 - y0) / rows;
    this.strip(k, [t0, y0], [t0, y0 + step], SHADE, 0, AISLE);
    this.strip(k, [t0, y0 + step], [t1, y1 + step], SHADE, 0, AISLE);
  }

  /** The end of a stand: a wall along the start of bay `k`, from the ground up to the line through the places. */
  cheek(k: number, tops: readonly Place[], bottom: number, colour: string): void {
    tops.slice(1).forEach((top, i) => {
      const last = tops[i]!;
      this.faces.quad(this.at(k, last[0], bottom), this.at(k, last[0], last[1]), this.at(k, top[0], top[1]), this.at(k, top[0], bottom), colour);
    });
  }
}

/** How far out, and how high above the field (m). */
type Place = readonly [t: number, up: number];

const shades = new Map<string, string>();
/** The front of a row of seats is darker than the seats. */
function shaded(colour: string): string {
  let dark = shades.get(colour);
  if (!dark) shades.set(colour, (dark = `#${new THREE.Color(colour).multiplyScalar(0.72).getHexString()}`));
  return dark;
}

/** The side of a line that `keep` is positive on. */
function cut(ring: Ring, a: THREE.Vector2, b: THREE.Vector2, keep: 1 | -1): Ring {
  const side = (p: THREE.Vector2) => keep * ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));
  return ring.flatMap((p, i) => {
    const q = ring[(i + 1) % ring.length]!;
    const [from, to] = [side(p), side(q)];
    const crossing = from > 0 !== to > 0 ? [p.clone().lerp(q, from / (from - to))] : [];
    return from > 0 ? [p, ...crossing] : crossing;
  });
}

/** Paint on the ground, in pieces small enough to follow it. */
function paint(faces: FlatBuilder, ring: Ring, up: HeightAt, colour: string): void {
  const LONGEST = 7;
  const at = (p: THREE.Vector2): V3 => [p.x, up(p.x, p.y), p.y];
  const lay = (a: THREE.Vector2, b: THREE.Vector2, c: THREE.Vector2): void => {
    const sides = [a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)];
    const longest = sides.indexOf(Math.max(...sides));
    if (sides[longest]! < LONGEST) return faces.tri(at(a), at(c), at(b), colour);
    const [p, q, r] = longest === 0 ? [a, b, c] : longest === 1 ? [b, c, a] : [c, a, b];
    const half = p.clone().lerp(q, 0.5);
    lay(p, half, r);
    lay(half, q, r);
  };
  if (ring.length < 3) return;
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(ring, [])) lay(ring[i!]!, ring[j!]!, ring[k!]!);
}

/** The Olympic Stadium's stands (m above the field). Its back is open under the roof. */
const TIERS = {
  bays: 80,
  lower: [[0, 2.2], [0.44, 10]],
  walk: [0.5, 10],
  upper: [[0.5, 13], [0.88, 25]],
  roof: { edge: 27, crown: 4, slope: 2.5, thick: 1.1, tips: 4 },
  /** The lowest anything may hang over the lap. */
  clear: 6,
} as const satisfies Record<string, unknown>;

/** Metres before and after the roof where it already fades. */
const ROOF_MARGIN = 22;

/** The bays that the lap runs through: what stands on the ground there has to go. */
function openings(bowl: Bowl, room: Room): boolean[] {
  return Array.from({ length: bowl.bays }, (_, k) => {
    for (let i = 0; i <= 4; i++)
      for (let t = 0; t <= 1.001; t += 0.04) {
        const [x, , z] = bowl.at(k + i / 4, t, 0);
        if (!room.free(x, z, 0.6)) return true;
      }
    return false;
  });
}

function olympicStadium(track: Track, room: Room, solid: FlatBuilder, over: FlatBuilder, ground: FlatBuilder, people: V3[]): Roof['covers'] {
  const { bays, lower, walk, upper, roof, clear } = TIERS;
  const middle = middleOf(OLYMPIC.rim);
  const bowl = new Bowl(solid, bays, OLYMPIC.rim, OLYMPIC.roof, middle, track.heightAt(middle.x, middle.y));
  const top = new Bowl(over, bays, OLYMPIC.opening, OLYMPIC.roof, middle, bowl.floor);
  const bridge = new Bowl(over, bays, OLYMPIC.rim, OLYMPIC.roof, middle, bowl.floor);
  const open = openings(bowl, room);
  const isOpen = (k: number) => open[(k + bays) % bays]!;
  const BOTTOM = -1.5;
  /** Bay 0 looks east. From north to south over east the stand is the main one of the race's photos. */
  const bearing = (k: number) => (k + 0.5) / bays;

  const below = (row: number, k: number) => {
    const east = 1 - bearing(k);
    // White with red bands, and a red block in the upper half north of the middle of the east side.
    if (row === 4 || row === 5) return k % 5 === 4 ? WHITE : RED;
    if (row > 6 && (east < 0.2 || east > 0.94)) return RED;
    return WHITE;
  };
  const above = (row: number, k: number) => {
    const b = bearing(k);
    const corner = Math.abs(((b * 4) % 1) - 0.5) < 0.18;
    return corner ? GREEN : row < 2 ? WHITE : YELLOW;
  };

  for (let k = 0; k < bays; k++) {
    // Over the lap the upper tier is a bridge, and the cars show through it from above.
    const tiers = open[k] ? bridge : bowl;
    if (open[k]) {
      bridge.strip(k, [walk[0] - 0.05, clear + 2], [0.98, clear + 2], SHADE);
      bridge.strip(k, [walk[0] - 0.05, clear + 2], [walk[0] - 0.05, upper[0][1] + 1], CLOTHS[0]!);
      bridge.strip(k, [walk[0] - 0.05, upper[0][1] + 1], [walk[0], upper[0][1]], CONCRETE);
      bridge.strip(k, [0.96, clear + 2], [0.96, 12.8], CONCRETE);
      bridge.strip(k, [0.9, 12.8], [0.96, 12.8], CONCRETE);
    } else {
      bowl.strip(k, [0, BOTTOM], [0, lower[0][1]], CONCRETE);
      bowl.strip(k, [0, lower[0][1]], [0, lower[0][1] + 0.9], WHITE);
      bowl.tier(k, lower[0], lower[1], 12, (row) => below(row, k), people);
      bowl.strip(k, lower[1], walk, SHADE);
      bowl.strip(k, [walk[0], walk[1]], upper[0], CONCRETE);
      // Cloths on the wall between the tiers, and a way in under every other one.
      bowl.strip(k, [walk[0] - 0.004, walk[1] + 1.5], [walk[0] - 0.004, upper[0][1]], CLOTHS[k % CLOTHS.length]!, 0.06, 0.94);
      if (k % 2) bowl.strip(k, [walk[0] - 0.006, walk[1]], [walk[0] - 0.006, walk[1] + 1.4], DARK, 0.3, 0.7);
      // Outside: two dark floors behind the ribs.
      bowl.strip(k, [0.9, BOTTOM], [0.9, 4.6], DARK);
      bowl.strip(k, [0.9, 6], [0.9, 11], DARK);
      for (const [from, to] of [[4.6, 6], [11, 12.8]] as const) {
        bowl.strip(k, [0.96, from], [0.96, to], CONCRETE);
        bowl.strip(k, [0.9, to], [0.96, to], CONCRETE);
        bowl.strip(k, [0.9, from], [0.96, from], SHADE);
      }
    }
    tiers.tier(k, upper[0], upper[1], 12, (row) => above(row, k), open[k] ? undefined : people);
    // Ways in through the upper tier.
    if (k % 3 === 0) {
      const [t, y] = [0.6, 16.6];
      tiers.strip(k, [t, y - 0.6], [t, y + 1.9], DARK, 0.35, 0.65);
      tiers.strip(k, [t, y + 1.9], [t + 0.07, y + 1.9], CONCRETE, 0.3, 0.7);
      for (const end of [0.32, 0.68]) tiers.strip(k, [t, y - 0.8], [t, y + 1.9], CONCRETE, end - 0.03, end + 0.03);
    }
    tiers.strip(k, upper[1], [0.88, 26.2], CLOTHS[0]!);
    tiers.strip(k, [0.9, 12.8], [0.88, 26.2], SHADE);

    // Walls on both sides of the way through.
    if (isOpen(k) !== isOpen(k - 1)) {
      bowl.cheek(k, [[0, lower[0][1] + 0.9], lower[1], walk, upper[0]], BOTTOM, CONCRETE);
      bowl.cheek(k, [upper[0], [0.96, 12.8]], BOTTOM, CONCRETE);
    }
  }

  // The roof, higher over the long sides: the curves of a white porcelain vase.
  const edge = (k: number) => roof.edge + roof.crown * Math.cos((k / bays) * Math.PI * 2) ** 2;
  for (let k = 0; k < bays; k++) {
    const [a, b] = [edge(k), edge(k + 1)];
    const panel = (t0: number, t1: number, up: number, colour: string) => {
      const y = (e: number, t: number) => e + roof.slope * (1 - t) + up;
      over.quad(top.at(k, t0, y(a, t0)), top.at(k, t1, y(a, t1)), top.at(k + 1, t1, y(b, t1)), top.at(k + 1, t0, y(b, t0)), colour);
    };
    panel(0, 0.8, 0, ROOF[k % 2]!);
    panel(0.8, 0.86, 0, ROOF_BAND);
    panel(0.86, 1, 0, ROOF[(k + 1) % 2]!);
    panel(0, 1, -roof.thick, '#c4ccd1');
    for (const [t, colour] of [[0, WHITE], [1, RIB]] as const) {
      const y = (e: number) => e + roof.slope * (1 - t);
      over.quad(top.at(k, t, y(a)), top.at(k, t, y(a) - roof.thick), top.at(k + 1, t, y(b) - roof.thick), top.at(k + 1, t, y(b)), colour);
    }
    // A rib on the roof over every pier, ending in a white tip that sticks out.
    const HALF = 0.05;
    const outer = top.reach(OLYMPIC.roof, k);
    const [near, far] = [top.at(k, 0, a + roof.slope + 0.5), top.at(k, 1, a + 0.5)];
    over.wall([near[0], near[1] - 0.8, near[2]], [far[0], far[1] - 0.8, far[2]], 0.8, 0.35, ROOF_BAND);
    const tip = top.out(k, outer + roof.tips, a + 1.6);
    const [l, r, m] = [top.out(k - HALF * 1.8, outer - 1.5, a + 0.9), top.out(k + HALF * 1.8, outer - 1.5, a + 0.9), top.out(k, outer - 3, a - 3.2)];
    over.tri(l, tip, r, WHITE);
    over.tri(l, m, tip, RIB);
    over.tri(r, tip, m, RIB);

    // The pier: a blade that leans out, narrows and holds the roof.
    // Over the way through, the bridge carries it.
    const hung = isOpen(k) || isOpen(k - 1);
    const faces = hung ? over : solid;
    const blade: readonly (readonly [from: number, to: number, up: number])[] = [[0.9, 0.985, hung ? clear + 2 : BOTTOM], [0.9, 0.96, 12], [0.88, 0.965, 20], [0.86, 1, a - 0.6]];
    for (const side of [-HALF, HALF])
      blade.slice(1).forEach(([from, to, up], i) => {
        const [f0, t0, y0] = blade[i]!;
        faces.quad(bowl.at(k + side, f0, y0), bowl.at(k + side, from, up), bowl.at(k + side, to, up), bowl.at(k + side, t0, y0), RIB);
      });
    blade.slice(1).forEach(([, to, up], i) => {
      const [, t0, y0] = blade[i]!;
      faces.quad(bowl.at(k - HALF, t0, y0), bowl.at(k - HALF, to, up), bowl.at(k + HALF, to, up), bowl.at(k + HALF, t0, y0), WHITE);
    });
  }

  stadiumFloor(track, bowl, open, room, ground);
  // The helicopter follows behind a car: the roof is in its way a little before and after the car is under it.
  return (x, z) => {
    const around = Math.atan2(z - middle.y, x - middle.x) / (Math.PI * 2);
    const k = (around < 0 ? around + 1 : around) * bays;
    const far = Math.hypot(x - middle.x, z - middle.y);
    const near = [-2, 0, 2].some((more) => isOpen(Math.floor(k + more)));
    return near && far > bowl.reach(OLYMPIC.opening, k) - ROOF_MARGIN && far < bowl.reach(OLYMPIC.roof, k) + ROOF_MARGIN;
  };
}

/** The grass, the red ends and the green surround, as far as the barriers of the lap. */
function stadiumFloor(track: Track, bowl: Bowl, open: readonly boolean[], room: Room, ground: FlatBuilder): void {
  const { main } = track.paths;
  const barriers = barriersOf(track, runoff.width);
  const inside = (x: number, z: number) => {
    const k = (Math.atan2(z - bowl.at(0, 0, 0)[2], x - middleOf(OLYMPIC.rim).x) / (Math.PI * 2)) * bowl.bays;
    return Math.hypot(x - middleOf(OLYMPIC.rim).x, z - middleOf(OLYMPIC.rim).y) < bowl.reach(OLYMPIC.rim, k);
  };
  const up: HeightAt = (x, z) => track.heightAt(x, z) + 0.07;
  /** The barriers on one side, from where the lap comes in to where it goes out. */
  const line = (limits: ArrayLike<number>, side: 1 | -1): Ring => {
    const points: Ring = [];
    for (let i = 0; i < main.count; i += 2) {
      const [x, z] = main.pointAt((i / main.count) * main.length, side * (limits[i]! + 0.2));
      if (inside(x, z)) points.push(new THREE.Vector2(x, z));
    }
    return points;
  };

  // The lap goes round clockwise: the grass is on its right.
  const infield = line(barriers.right, 1);
  const [nw, ne, se, sw] = OLYMPIC.grass as [THREE.Vector2, THREE.Vector2, THREE.Vector2, THREE.Vector2];
  const north = cut(infield, nw, ne, -1);
  const rest = cut(infield, nw, ne, 1);
  const south = cut(rest, se, sw, -1);
  const across = cut(rest, se, sw, 1);
  paint(ground, north, up, CLAY);
  paint(ground, south, up, CLAY);
  paint(ground, cut(across, ne, se, -1), up, APRON);
  const left = cut(across, ne, se, 1);
  paint(ground, cut(left, sw, nw, -1), up, APRON);
  paint(ground, cut(left, sw, nw, 1), up, INFIELD);

  // Outside the lap: from its barrier to the stands, the long way round from the way out to the way in.
  const outside = line(barriers.left, -1);
  const angle = (p: THREE.Vector2) => (Math.atan2(p.y - middleOf(OLYMPIC.rim).y, p.x - middleOf(OLYMPIC.rim).x) / (Math.PI * 2)) * bowl.bays;
  const [way, home] = [angle(outside.at(-1)!), angle(outside[0]!)];
  const turn = (((way - home) % bowl.bays) + bowl.bays) % bowl.bays;
  const STEPS = 90;
  const stands = Array.from({ length: STEPS + 1 }, (_, i) => {
    const [x, , z] = bowl.at(way - (turn * i) / STEPS, 0.005, 0);
    return new THREE.Vector2(x, z);
  });
  paint(ground, [...outside, ...stands], up, APRON);

  // Tarmac between the walls of the way through.
  open.forEach((gap, k) => {
    if (!gap) return;
    const [ALONG, ACROSS] = [40, 8];
    for (let i = 0; i < ALONG; i++)
      for (let j = 0; j < ACROSS; j++) {
        const corners = ([[0, 0], [1, 0], [1, 1], [0, 1]] as const).map(([a, b]) => {
          const [x, , z] = bowl.at(k + (j + b) / ACROSS, (i + a) / ALONG, 0);
          return [x, up(x, z), z] as V3;
        }) as [V3, V3, V3, V3];
        if (corners.every(([x, , z]) => room.free(x, z, -0.6))) ground.quad(...corners, TUNNEL);
      }
  });
}

const PLATE = { mast: 46, lamps: 6 };

/** The baseball stadium: two tiers around the infield, one behind the outfield, inside a ribbed concrete ring. */
function baseballStadium(track: Track, faces: FlatBuilder): void {
  const { outer, field, grass, home, out } = BASEBALL;
  const heights = [...outer, ...field].map((p) => track.heightAt(p.x, p.y));
  const floor = Math.max(...heights) + 0.2;
  const BOTTOM = Math.min(...heights) - floor - 1;
  const bowl = new Bowl(faces, 72, field, outer, new THREE.Vector2(-140, 20), floor);
  const { bays } = bowl;
  const flat = (colour: string, ring: Ring, up: number) => {
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(ring, []))
      faces.tri(...([i, k, j].map((n) => [ring[n!]!.x, floor + up, ring[n!]!.y]) as [V3, V3, V3]), colour);
  };
  flat('#b98a5e', field, 0);
  for (const ring of grass) flat('#6f9a45', ring, 0.12);
  /** `u` metres from home plate towards centre field and `v` to the left of that. */
  const spot = (u: number, v: number, up: number): V3 => [home.x + out.x * u + out.y * v, floor + up, home.y + out.y * u - out.x * v];
  const yaw = Math.atan2(out.x, out.y);
  const BASE = 27.43 / Math.SQRT2;
  for (const [u, v] of [[0, 0], [BASE, BASE], [BASE, -BASE], [2 * BASE, 0]] as const) faces.box(spot(u, v, 0.1), yaw + Math.PI / 4, [1, 0.15, 1], '#ffffff');
  turned(faces, home.x + out.x * 18.44, home.y + out.y * 18.44, floor, [[2.7, 0.1], [1, 0.4], [0, 0.4]], 12, '#b98a5e');
  for (const side of [-1, 1]) {
    const [a, b] = [spot(1, side, 0.12), spot(70, side * 70, 0.12)];
    faces.wall(a, b, 0.06, 0.25, '#ffffff');
    // The foul pole.
    faces.wall(b, spot(70.2, side * 70.2, 0.12), 16, 0.3, '#e9c53a');
  }

  /** Degrees from the line between home plate and centre field, as seen from home plate: over 45 is foul ground. */
  const off = (k: number) => {
    const [x, , z] = bowl.at(k + 0.5, 0, 0);
    const [dx, dz] = [x - home.x, z - home.y];
    return THREE.MathUtils.radToDeg(Math.abs(Math.atan2(dx * out.y - dz * out.x, dx * out.x + dz * out.y)));
  };
  const angles = Array.from({ length: bays }, (_, k) => off(k));
  const foul = (k: number) => angles[(k + bays) % bays]! > 46;
  const centre = angles.indexOf(Math.min(...angles));
  for (let k = 0; k < bays; k++) {
    const infield = foul(k);
    const wall = infield ? 24 : 13;
    const angle = angles[k]!;
    if (infield) {
      const seats = angle > 125 ? '#2f5fa8' : angle > 75 ? '#d9713a' : '#b8343c';
      bowl.strip(k, [0, 0], [0, 1.3], '#2c5a48');
      bowl.tier(k, [0, 1.3], [0.52, 10.5], 14, () => seats);
      bowl.strip(k, [0.52, 10.5], [0.52, 13.4], k % 3 ? '#e6e4de' : DARK);
      bowl.tier(k, [0.5, 13.4], [0.9, 23], 11, () => '#34456b');
      bowl.strip(k, [0.9, 23], [1, 23], SHADE);
      // A narrow canopy over the back rows.
      bowl.strip(k, [0.74, 28], [1, 27], '#dfe2e1');
      bowl.strip(k, [0.74, 28], [0.74, 27.4], '#c3c8c8');
      faces.wall(bowl.at(k, 0.93, 22), bowl.at(k + 0.02, 0.945, 22), 5.3, 0.5, CONCRETE);
    } else {
      // The fence in front of the outfield is 2.6 m high.
      bowl.strip(k, [0, 0], [0, 2.6], '#28604a');
      if (Math.abs(k - centre) > 1) bowl.tier(k, [0.04, 3], [0.84, 12], 13, () => '#4f8f62');
      else bowl.strip(k, [0.04, 3], [0.84, 12], '#2d4a3c');
      bowl.strip(k, [0.84, 12], [1, 12], SHADE);
    }
    bowl.strip(k, [0.97, BOTTOM], [0.97, wall], '#c4bfb4');
    for (let y = 3; y < wall - 4; y += 5) bowl.strip(k, [0.972, y], [0.972, y + 2.4], DARK, 0.12, 0.88);
    for (const y of infield ? [7, 12, 17, wall] : [7, wall]) {
      bowl.strip(k, [1, y - 1.3], [1, y], CONCRETE);
      bowl.strip(k, [0.96, y], [1, y], CONCRETE);
    }
    // The ribs around it.
    const high = Math.max(wall, foul(k - 1) ? 24 : 13) + 1.2;
    const WIDE = 0.055;
    for (const side of [-WIDE, WIDE]) faces.quad(bowl.at(k + side, 0.95, BOTTOM), bowl.at(k + side, 0.95, high), bowl.at(k + side, 1.01, high), bowl.at(k + side, 1.01, BOTTOM), RIB);
    faces.quad(bowl.at(k - WIDE, 1.01, BOTTOM), bowl.at(k - WIDE, 1.01, high), bowl.at(k + WIDE, 1.01, high), bowl.at(k + WIDE, 1.01, BOTTOM), WHITE);
    if (foul(k) !== foul(k - 1)) bowl.cheek(k, [[0, 1.3], [0.5, 10.5], [0.5, 13.4], [0.9, 24], [1, 24]], 0, CONCRETE);
  }

  // The scoreboard over centre field.
  const [front, back] = [bowl.at(centre + 0.5, 0.5, 0), bowl.at(centre + 0.5, 0.9, 0)];
  const facing = Math.atan2(back[0] - front[0], back[2] - front[2]);
  const board = (across: number, up: number, size: V3, colour: string, ahead = 0) =>
    faces.box([back[0] + Math.cos(facing) * across - Math.sin(facing) * ahead, floor + up, back[2] - Math.sin(facing) * across - Math.cos(facing) * ahead], facing, size, colour);
  for (const u of [-12, -4, 4, 12]) board(u, BOTTOM, [1, 16 - BOTTOM, 1], STEEL);
  board(0, 15, [32, 13, 2], '#22272b');
  board(-5, 16.5, [19, 10, 0.2], '#35506e', 1.1);
  board(10.5, 16.5, [9, 10, 0.2], '#2c3a33', 1.1);
  board(0, 28, [32, 1.6, 2], WHITE);

  // Six masts of floodlights, looking at the bases.
  for (const angle of [12, 55, 100]) {
    const at = [1, -1].map((side) => {
      const wanted = (k: number) => {
        const [x, , z] = bowl.at(k + 0.5, 0.5, 0);
        return Math.sign((x - home.x) * out.y - (z - home.y) * out.x) === side ? Math.abs(angles[k]! - angle) : Infinity;
      };
      return angles.map((_, k) => k).reduce((best, k) => (wanted(k) < wanted(best) ? k : best));
    });
    for (const k of at) {
      const foot = bowl.at(k + 0.5, 0.93, 0);
      const look = spot(25, 0, 0);
      const towards = Math.atan2(look[0] - foot[0], look[2] - foot[2]);
      faces.box([foot[0], floor, foot[2]], towards, [1.3, PLATE.mast, 1.3], '#d5d7d6');
      faces.box([foot[0], floor + PLATE.mast - 1, foot[2]], towards, [10, 7.5, 0.8], STEEL);
      for (let row = 0; row < PLATE.lamps / 2; row++)
        faces.box([foot[0] + Math.sin(towards) * 0.45, floor + PLATE.mast - 0.3 + row * 2.3, foot[2] + Math.cos(towards) * 0.45], towards, [9.2, 1.5, 0.2], '#f7f5e6');
    }
  }
}

export interface Stadiums extends Roof {
  meshes: THREE.Mesh[];
  solids: Solid[];
}

/** Keeps everything else out of an outline. */
function takeAll(room: Room, ring: Ring): void {
  const middle = middleOf(ring);
  const far = Math.max(...ring.map((p) => p.distanceTo(middle)));
  const STEP = 12;
  for (let r = 0; r < far; r += STEP)
    for (let a = 0, count = Math.max(1, Math.ceil((r * Math.PI * 2) / STEP)); a < count; a++) {
      const [dx, dz] = [Math.cos((a / count) * Math.PI * 2), Math.sin((a / count) * Math.PI * 2)];
      room.take(middle.x + dx * r, middle.y + dz * r, STEP);
    }
}

/**
 * @param room what the track leaves free
 * @param left what the scenery built so far leaves free: the stadiums take their places in it
 */
export function buildStadiums(track: Track, room: Room, left: Room): Stadiums | null {
  if (track.def.id !== 'seoul') return null;
  const [stands, over, ground] = [new FlatBuilder(), new FlatBuilder(), new FlatBuilder()];
  const people: V3[] = [];
  const covers = olympicStadium(track, room, stands, over, ground, people);
  baseballStadium(track, stands);
  for (const ring of [OLYMPIC.roof, BASEBALL.outer]) takeAll(left, ring);
  const mesh = (faces: FlatBuilder, name: string) => {
    const made = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }));
    made.name = name;
    made.castShadow = name !== 'Stadium floor';
    made.receiveShadow = true;
    return made;
  };
  const [bowls, roof, floor] = [mesh(stands, 'Stadiums'), mesh(over, 'Stadium roof'), mesh(ground, 'Stadium floor')];
  return {
    meshes: [bowls, floor, drawPeople(people)],
    over: [roof],
    covers,
    solids: [bowls, roof].map(({ geometry }) => ({ positions: geometry.attributes.position!.array, index: null })),
  };
}

/**
 * What the race brings to Punta del Este: white tents with sharp peaks for the teams, the guests' hall beside them,
 * marquees and cabins behind on the way down to the sand, a boardwalk to the water, and blue banners over the road.
 * Placed by photos of race weekends: places, sizes and heights are by eye. No sponsors, only names of places.
 */
import { barriersOf, type Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import type * as THREE from 'three';
import { runoff } from '../../../../rules/openwheel/runoff';
import { FlatBuilder, hash2, Site, type Frame, type V3 } from './build';
import { finished, frameOf, type OwnPits } from './imolaPits';
import { letters } from './marrakeshRace';

type Point = [x: number, z: number];
type Lot = { frame: Frame; long: number; deep: number };
type Height = (x: number, z: number) => number;

const WHITE = '#f6f6f3';
const FOLD = '#e4e7e6';
const SHADE = '#cfd4d5';
const DARK = '#23272d';
const GLASS = '#4f6b7c';
const STEEL = '#8d9297';
const CYAN = '#2f9fd2';
const NAVY = '#1b4f9c';
const TURQUOISE = '#2bb3bd';
const DECK = '#d9d4c6';
const PLANKS = ['#b89a74', '#ab8d68'];

/** A rectangle by the ends of its front, from west to east. It lies towards the beach. */
const lot = (from: Point, to: Point, deep: number): Lot => ({ ...frameOf({ from, to }), deep });

/** Two floors for the guests, before the first garage. */
const HALL = lot([-123.9, 99], [-71.5, 81.8], 20);
const MARQUEES = [
  // Behind the garages.
  lot([-37, 86], [0, 61.3], 14),
  lot([10.5, 55.3], [39, 39.2], 14),
  lot([46, 35.8], [84.4, 20.3], 14),
  // Behind the hall.
  lot([-116, 123], [-74, 109], 13),
  // On the sand.
  lot([56, 61], [92, 46.5], 18),
];
const CABINS = [lot([-31, 109], [2, 87], 13), lot([24, 76], [47, 64], 13), lot([-108, 145], [-72, 133], 13)];
const PAVILION = lot([44, 119], [66, 110], 10);
const WALK: readonly Point[] = [[4, 62], [22, 94], [37, 121], [50, 146]];

export const PUNTA: OwnPits = { taken: [HALL, ...MARQUEES, ...CABINS, PAVILION], trucks: [], tents: [] };

/** The teams' tents: from the edge of the pit lane to their front, their depth, and up to the gutter and the peaks (m). */
const TENT = { apron: 1.2, deep: 14, gutter: 4.2, peak: 4.4, door: 3.3 };
/** Metres along the lap: blue banners over the road, and what they say. */
const BANNERS: readonly [s: number, word: string, paint: string][] = [
  [2640, 'PUNTA DEL ESTE', CYAN],
  [2050, 'URUGUAY', NAVY],
  [1840, 'PUNTA DEL ESTE', NAVY],
  [1190, 'URUGUAY', CYAN],
  [760, 'PUNTA DEL ESTE', NAVY],
];

export function puntaRace(track: Track, heightAt: Height = (x, z) => track.heightAt(x, z)): { group: THREE.Group; solids: Solid[] } {
  const faces = new FlatBuilder();
  const site = ({ frame }: { frame: Frame }) => new Site(frame, faces, heightAt);
  const boxes = track.def.data!.pitBoxes as { from: number; spacing: number; count: number };
  garages(track, faces, heightAt);
  hall(site(HALL), HALL);
  for (const m of MARQUEES) marquee(site(m), m);
  CABINS.forEach((c, k) => cabins(site(c), c, k));
  pavilion(site(PAVILION), PAVILION);
  boardwalk(faces, heightAt);
  for (const [s, word, paint] of BANNERS) banner(track, faces, s, word, paint);
  const from = 58;
  return finished(track, faces, { from, to: boxes.from + (boxes.count - 0.5) * boxes.spacing, across: track.paths.pit!.width / 2 + TENT.apron + 0.4, step: 6 }, 'PuntaDelEste');
}

/** A tent roof that sweeps up to a mast: steep in the middle, almost flat at the edges. */
function peak(s: Site, [u0, u1]: [number, number], [v0, v1]: [number, number], y: number, h: number): void {
  const [um, vm] = [(u0 + u1) / 2, (v0 + v1) / 2];
  const rings = [[1, 0], [0.42, 0.34], [0, 1]].map(([wide, up]): V3[] =>
    [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => s.p(um + (u! - um) * wide!, vm + (v! - vm) * wide!, y + h * up!)),
  );
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const [a, b, c, d] = [rings[0]![i]!, rings[0]![j]!, rings[1]![j]!, rings[1]![i]!];
    s.faces.quad(b, a, d, c, i % 2 ? FOLD : WHITE);
    s.faces.tri(c, d, rings[2]![0]!, i % 2 ? FOLD : WHITE);
  }
}

/** Two peaks for each team, one for each car, along the bend of the pit lane. */
function garages(track: Track, faces: FlatBuilder, heightAt: Height): void {
  const lane = track.paths.pit!;
  const boxes = track.def.data!.pitBoxes as { from: number; spacing: number; side: number; count: number };
  const side = Math.sign(boxes.side);
  const { apron, deep, gutter, peak: high, door } = TENT;
  for (let i = 0; i < boxes.count * 2; i++) {
    const [a, b] = [i - 1, i].map((k) => lane.pointAt(boxes.from + (k * boxes.spacing) / 2, side * (lane.halfAt(boxes.from) + apron))) as [Point, Point];
    const { frame, long } = frameOf({ from: a, to: b });
    const s = new Site(frame, faces, heightAt);
    const { lo, hi } = s.ground(0, long, 0, deep);
    const u = long / 2;
    // Inside it is dark behind the open front. The ground falls towards the beach, so the floor stands on a base.
    s.box(u, deep / 2 + 1, lo - 0.5, [long, deep - 2, hi - lo + 0.5 + gutter], FOLD);
    s.box(u, 1.92, hi, [long - 0.7, 0.16, door], DARK);
    s.box(u, 0.12, hi + door + 0.1, [long - 0.1, 0.2, 0.8], i % 4 < 2 ? CYAN : NAVY);
    for (const at of [0.12, long - 0.12]) s.box(at, 0.14, hi - 0.6, [0.2, 0.2, gutter + 0.6], WHITE);
    if (i % 2) s.box(u, deep + 0.05, hi, [2.4, 0.1, 2.3], GLASS);
    peak(s, [0, long], [-0.3, deep + 0.3], hi + gutter, high);
  }
}

/** Two glazed floors under a long white gable, with a terrace towards the lane. */
function hall(s: Site, { long, deep }: Lot): void {
  const { lo, hi } = s.ground(0, long, 0, deep);
  const [half, bays] = [long / 2, 9];
  const [floor, eaves, terrace] = [4.2, 8.4, 3];
  s.box(half, deep / 2, lo - 0.5, [long, deep, hi - lo + 0.7], DECK);
  s.box(half, (deep + terrace) / 2, hi + 0.2, [long, deep - terrace, eaves - 0.2], GLASS);
  s.box(half, deep / 2, hi + floor - 0.3, [long + 0.3, deep, 0.4], WHITE);
  // The name along the edge of the terrace.
  s.box(half, -0.05, hi + floor - 0.9, [long + 0.3, 0.3, 2.1], CYAN);
  letters(s, 'PUNTA DEL ESTE', half, -0.24, hi + floor + 0.15, 1.2, WHITE);
  for (let k = 0; k <= bays; k++) {
    const u = (k * long) / bays;
    s.box(u, terrace, hi, [0.35, 0.35, eaves], WHITE);
    s.box(u, 0.15, hi, [0.25, 0.25, eaves], WHITE);
    s.box(u, deep, hi, [0.35, 0.35, eaves], WHITE);
  }
  for (const u of [0, long]) s.box(u, (deep + terrace) / 2, hi + 0.2, [0.2, deep - terrace, 1.2], WHITE);
  s.box(half, deep, hi + 0.2, [long, 0.2, floor], FOLD);
  gable(s, [-0.6, long + 0.6], [-0.6, deep + 0.6], hi + eaves, 3.8, bays);
}

/** A white roof with its ridge along the front, in strips as wide as the bays, and closed at both ends. */
function gable(s: Site, [u0, u1]: [number, number], [v0, v1]: [number, number], y: number, h: number, bays: number): void {
  const vm = (v0 + v1) / 2;
  for (let k = 0; k < bays; k++) {
    const [a, b] = [k, k + 1].map((i) => u0 + ((u1 - u0) * i) / bays) as [number, number];
    const colour = k % 2 ? '#eceeec' : WHITE;
    s.faces.quad(s.p(b, v0, y), s.p(a, v0, y), s.p(a, vm, y + h), s.p(b, vm, y + h), colour);
    s.faces.quad(s.p(a, v1, y), s.p(b, v1, y), s.p(b, vm, y + h), s.p(a, vm, y + h), colour);
  }
  for (const u of [u0, u1]) s.faces.tri(s.p(u, v0, y), s.p(u, v1, y), s.p(u, vm, y + h), SHADE);
}

/** On a wooden floor, level, whatever the sand below it does. */
function marquee(s: Site, { long, deep }: Lot): void {
  const { lo, hi } = s.ground(0, long, 0, deep);
  const [bays, walls] = [Math.round(long / 5), 3.4];
  s.box(long / 2, deep / 2, lo - 0.5, [long + 2.4, deep + 2.4, hi - lo + 0.8], DECK);
  const y = hi + 0.3;
  s.box(long / 2, deep / 2, y, [long, deep, walls], FOLD);
  for (let k = 0; k < bays; k++)
    for (const v of [-0.05, deep + 0.05]) s.box(((k + 0.5) * long) / bays, v, y + 0.3, [long / bays - 1, 0.1, 2.5], k % 4 === 3 ? SHADE : GLASS);
  for (const u of [-0.05, long + 0.05]) s.box(u, deep / 2, y, [0.1, 4, 2.8], GLASS);
  gable(s, [-0.4, long + 0.4], [-0.4, deep + 0.4], y + walls, deep * 0.24, bays);
}

/** Offices and stores: flat cabins in two rows, with small square tents among them. */
function cabins(s: Site, { long, deep }: Lot, k: number): void {
  for (let u = 0, i = 0; u + 6 <= long; u += 6.9, i++)
    for (const [row, v] of [[0, 2.5], [1, deep - 2.5]] as const) {
      const { lo, hi } = s.ground(u, u + 6, v - 2.5, v + 2.5);
      const luck = hash2(i * 2 + row, 40 + k);
      if (luck < 0.12) continue;
      const tent = luck > 0.62;
      s.box(u + 3, v, lo - 0.4, [tent ? 5 : 6, tent ? 5 : 2.6, hi - lo + 3.1], tent ? FOLD : WHITE, SHADE);
      if (tent) s.hipRoof([u + 0.3, u + 5.7], [v - 2.7, v + 2.7], hi + 2.7, 2.1, 0, WHITE);
      else for (const at of [1.5, 4.4]) s.box(u + at, v + (row ? 1.33 : -1.33), hi + 0.9, [1.3, 0.08, 1.1], GLASS);
    }
}

/** The turquoise bar on the beach: on posts, with a deck towards the water. */
function pavilion(s: Site, { long, deep }: Lot): void {
  const { lo, hi } = s.ground(0, long, 0, deep);
  const y = hi + 0.7;
  s.box(long / 2, deep / 2 + 1.5, y - 0.25, [long + 3, deep + 5, 0.25], PLANKS[0]!);
  for (let u = 0; u <= long; u += long / 4) for (const v of [0, deep + 3.4]) s.box(u, v, lo - 1, [0.3, 0.3, y - lo + 0.9], STEEL);
  s.box(long / 2, deep / 2, y, [long, deep - 1, 3], TURQUOISE);
  s.box(long / 2, deep - 0.45, y + 0.9, [long - 2, 0.1, 1.5], GLASS);
  s.box(long / 2, deep / 2 + 0.8, y + 3, [long + 1.6, deep + 2.4, 0.3], WHITE);
  s.box(long * 0.3, deep / 2, y + 3.3, [long * 0.35, deep * 0.5, 2.2], TURQUOISE, WHITE);
}

/** From between the marquees down to the wet sand. */
function boardwalk(faces: FlatBuilder, heightAt: Height): void {
  const HALF = 1.6;
  WALK.slice(1).forEach((to, k) => {
    const { frame, long } = frameOf({ from: WALK[k]!, to });
    const s = new Site(frame, faces, heightAt);
    const steps = Math.round(long / 2.5);
    const up = (u: number) => Math.max(s.g(u, -HALF), s.g(u, 0), s.g(u, HALF)) + 0.22;
    for (let i = 0; i < steps; i++) {
      const [a, b] = [(i * long) / steps, ((i + 1) * long) / steps];
      const [ya, yb] = [up(a), up(b)];
      faces.quad(s.p(b, -HALF, yb), s.p(a, -HALF, ya), s.p(a, HALF, ya), s.p(b, HALF, yb), PLANKS[i % 2]!);
      for (const v of [-HALF, HALF]) faces.quad(s.p(a, v, ya - 0.6), s.p(b, v, yb - 0.6), s.p(b, v, yb), s.p(a, v, ya), PLANKS[1]!);
    }
  });
}

/** Over the road from wall to wall, with its name on both sides. */
function banner(track: Track, faces: FlatBuilder, s: number, word: string, paint: string): void {
  const { main } = track.paths;
  const barriers = barriersOf(track, runoff.width);
  const i = main.indexAt(s);
  const [left, right] = [barriers.left[i]! + 0.9, barriers.right[i]! + 0.9];
  const { tx, tz } = main.sample(s);
  const [x, z] = main.pointAt(s, right);
  // From the right to the left, so that whoever drives up to it is in front of it.
  const site = new Site({ x, z, dirX: tz, dirZ: -tx }, faces, (px, pz) => track.heightAt(px, pz));
  const long = left + right;
  const low = track.heightAt(...main.pointAt(s)) + 6;
  const high = 2.1;
  for (const u of [0, long]) for (const v of [-0.55, 0.55]) site.box(u, v, site.g(u, v) - 0.5, [0.22, 0.22, low + high - site.g(u, v) + 0.5], STEEL);
  for (const y of [low + 0.05, low + high - 0.25]) site.box(long / 2, 0, y, [long, 1.1, 0.2], STEEL);
  for (const v of [-0.6, 0.6]) {
    site.box(long / 2, v, low, [long - 0.4, 0.1, high], paint);
    letters(site, word, long / 2, v * 1.12, low + high / 2, Math.min(1.2, (long - 2) / word.length), WHITE);
  }
}

/**
 * What Hong Kong put up on its harbourfront for the race: garages on both sides of the pit lane, the paddock beside
 * them, and the long hall for the guests above the start line. Where they stood is from the map of the 2016 race on
 * Wikimedia Commons, laid over the streets. Sizes, heights and looks are by eye. The stands are in looks.ts.
 */
import type { Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import { FlatBuilder, Site, type Frame, type V3 } from './build';
import { strokes } from './burke';
import { place } from './hongKong';
import type { OwnPits } from './imolaPits';
import { lookOf } from './looks';
import { screen } from './stands';

/** Metres east and north on the map of tracks/source. */
type Point = readonly [east: number, north: number];
type Lot = { frame: Frame; long: number; deep: number };

const WHITE = '#f3f4f1';
const FOLD = '#e2e5e4';
const DARK = '#23272d';
const GLASS = '#5b7484';
const NAVY = '#1b2b4a';
const STEEL = '#8d9297';

/** By the ends of its front. It lies to the right of whoever walks from the first to the second. */
const lot = (from: Point, to: Point, deep: number): Lot => {
  const [[x, z], [x1, z1]] = [place(...from), place(...to)];
  const long = Math.hypot(x1 - x, z1 - z);
  return { frame: { x, z, dirX: (x1 - x) / long, dirZ: (z1 - z) / long }, long, deep };
};

/** The guests' hall, its front towards the start line. */
const HALL = lot([246, -146], [186, -123], 18);
/** Low white halls west of the pit lane, their backs to turns 9 and 10. */
const WEST = lot([91.5, -20], [79, -71], 11);
/** What the garages stand on, and the big wheel. */
const GARAGES = lot([93, -99], [121, 30], 15);
const WHEEL = lot([90, 129], [124, 129], 34);
/** Screens for the crowds on the open ground by the wheel and by the hall. */
const SCREENS = [lot([66, 78], [56, 88], 2), lot([286, -118], [276, -114], 2)];

export const HARBOURFRONT: OwnPits = {
  taken: [HALL, WEST, ...SCREENS, WHEEL, GARAGES],
  // On the open ground that was still waiting to be built on.
  cars: [[-60, 60], [-46, 46], [-32, 32], [-18, 18]].flatMap(([e, n]) => [lot([e!, n!], [e! - 26, n! - 38], 5), lot([e! - 34, n! - 50], [e! - 58, n! - 85], 5)]),
  // The stands are along the walls, in looks.ts.
  stands: [],
  trucks: [lot([128, -96], [158, 20], 14)].map(({ frame, long }) => ({ frame, long })),
  tents: [lot([146, -88], [172, 14], 13), lot([166, -72], [186, 6], 13), lot([215, -40], [290, -72], 13), lot([26, 92], [52, 62], 13)],
  crowds: [
    [[40, 118], [66, 108], [74, 84]], [[210, -70], [262, -92], [330, -112]], [[300, -150], [340, -160]], [[-10, 150], [18, 138]],
  ].map((line) => line.map(([e, n]) => place(e!, n!))),
};

export function harbourfront(track: Track): { group: THREE.Group; solids: Solid[] } {
  const faces = new FlatBuilder();
  const site = ({ frame }: { frame: Frame }) => new Site(frame, faces, (x, z) => track.heightAt(x, z));
  garages(track, faces);
  marquees(site(WEST), WEST);
  guests(site(HALL), HALL);
  for (const s of SCREENS) screen(site(s), s.long, s.deep);
  const mesh = new THREE.Mesh(
    faces.build(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide, shadowSide: THREE.BackSide }),
  );
  mesh.name = 'Paddock';
  mesh.castShadow = mesh.receiveShadow = true;
  const group = new THREE.Group();
  group.name = 'Harbourfront';
  group.add(mesh);
  return { group, solids: [{ positions: new Float32Array(faces.positions), index: null }] };
}

/** One white hall for each team, side by side along the lane, open towards it. */
function garages(track: Track, faces: FlatBuilder): void {
  const lane = track.paths.pit!;
  const boxes = track.def.data!.pitBoxes as { from: number; spacing: number; side: number; count: number };
  const { colours } = lookOf(track.def.id);
  const side = Math.sign(boxes.side);
  const [HIGH, DEEP] = [5, 14];
  for (let i = 0; i < boxes.count; i++) {
    const [from, to] = [-0.5, 0.5].map((k) => lane.pointAt(boxes.from + (i + k) * boxes.spacing, side * (lane.halfAt(boxes.from) + 1.2))) as [[number, number], [number, number]];
    const [a, b] = side > 0 ? [from, to] : [to, from];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const s = new Site({ x: a[0], z: a[1], dirX: (b[0] - a[0]) / long, dirZ: (b[1] - a[1]) / long }, faces, (x, z) => track.heightAt(x, z));
    const y = s.ground(0, long, 0, DEEP).hi;
    s.box(long / 2, DEEP / 2 + 0.6, y - 0.5, [long, DEEP - 1.2, HIGH + 0.5], FOLD);
    s.box(long / 2, DEEP / 2 - 0.4, y + HIGH, [long, DEEP + 1.4, 0.25], WHITE);
    s.hipRoof([0, long], [0.6, DEEP + 0.3], y + HIGH + 0.25, 1.7, long - 6, WHITE);
    for (const u of [long * 0.26, long * 0.74]) s.box(u, 1.15, y, [long * 0.4, 0.14, 3.5], DARK);
    s.box(long / 2, 0.5, y + 3.7, [long - 0.3, 0.3, 1.2], colours[i % colours.length]!);
    for (const u of [0.15, long / 2, long - 0.15]) s.box(u, 0.6, y - 0.5, [0.3, 1.2, HIGH + 0.5], WHITE);
  }
}

/** A row of tents under one gutter, with glass towards the lane. */
function marquees(s: Site, { long, deep }: Lot): void {
  const bays = Math.round(long / 9);
  const bay = long / bays;
  const y = s.ground(0, long, 0, deep).hi;
  s.box(long / 2, deep / 2, y - 0.5, [long, deep, 3.7], FOLD);
  for (let k = 0; k < bays; k++) {
    s.hipRoof([k * bay, (k + 1) * bay], [-0.4, deep + 0.4], y + 3.2, 2, 0, WHITE);
    for (const v of [-0.05, deep + 0.05]) s.box((k + 0.5) * bay, v, y + 0.4, [bay - 1.6, 0.1, 2.2], GLASS);
  }
}

/** Two glazed floors with a terrace over the start, under a long white roof. */
function guests(s: Site, { long, deep }: Lot): void {
  const y = s.ground(0, long, 0, deep).hi;
  const FLOOR = 4.2;
  for (let f = 0; f < 2; f++) {
    const from = f * 3.4;
    const low = y + f * FLOOR;
    s.box(long / 2, (from + deep) / 2, low - 0.4, [long, deep - from, 0.5], WHITE);
    s.box(long / 2, (from + deep) / 2 + 0.4, low + 0.1, [long - 0.6, deep - from - 0.8, FLOOR - 0.5], GLASS);
    const posts = Math.round(long / 4);
    for (let k = 0; k <= posts; k++) for (const v of [from + 0.6, deep - 0.1]) s.box(0.3 + (k * (long - 0.6)) / posts, v, low, [0.25, 0.4, FLOOR - 0.3], WHITE);
  }
  const top = y + 2 * FLOOR;
  s.box(long / 2, 0.15, y + FLOOR, [long, 0.1, 1], '#a9c0cb');
  s.box(long / 2, deep / 2 + 0.6, top - 0.2, [long + 1.6, deep + 1.4, 0.45], WHITE);
  s.box(long / 2, 1.9, top + 0.25, [36, 0.4, 2.4], NAVY);
  for (let u = 1; u < long; u += 7) s.box(u, 0.2, y, [0.2, 0.2, FLOOR], STEEL);
  strokes('HONG KONG', 1.5, (a, b) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [nx, ny] = [((a[1] - b[1]) / l) * 0.14, ((b[0] - a[0]) / l) * 0.14];
    // Seen from the road, `u` runs to the left.
    const p = ([right, up]: readonly [number, number], way: number): V3 => s.p(long / 2 - right - nx * way, 1.68, top + 0.7 + up + ny * way);
    s.faces.quad(p(a, 1), p(b, 1), p(b, -1), p(a, -1), WHITE);
  });
}

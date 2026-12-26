/**
 * Brno's own pit building, race control and the three gantries over the lap. Outlines and heights are measured from the
 * Czech survey office's aerial photo and surveys, looks from photos (docs/tracks.md). Without the real ones' sponsors.
 */
import type { Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import type * as THREE from 'three';
import { FlatBuilder, hash2, Site, type V3 } from './build';
import { besideLane, finished, frameOf, type OwnPits } from './imolaPits';

type Point = [x: number, z: number];

/** Metres east and north on the map of tracks/source to the track's own metres. */
const place = (east: number, north: number): Point => [east + 259.97, -238.36 - north];

const CONCRETE = '#c6c5bf';
const WHITE = '#ecece7';
const STEEL = '#8d9297';
const DARK = '#23272d';
const GLASS = '#4a6070';
const GREEN = '#86b254';
const LEAF = '#6f9a45';
const RED = '#b5262b';
const ROOF = '#a9a8a2';
const SHIRTS = ['#d33b32', '#2e5aa8', '#f2c230', '#f4f4f0', '#2d2f33', '#3c8d4a'];

/** Garages under one closed floor, with people on the flat roof (m). */
const PITS = { bay: 6.7, door: 3.4, floor: 4.3, top: 8.6, recess: 2.2 };
/** Two floors, and the tower on them up to `tower` (m). */
const CONTROL = { floor: 4, top: 8, tower: 14.5 };
/** Paving from the edge of the pit lane to the garages, along this stretch of it (m). */
const PAVED = { from: 418, to: 672, across: 12.8, step: 6 };

/** Fronts on the map, from right to left as seen from the pit lane, and how deep they are (m). */
const BUILDINGS = {
  control: { from: place(-240, -219), to: place(-277, -202), deep: 35 },
  pits: { from: place(-277, -202), to: place(-459, -121), deep: 18 },
};

/** A place in the paddock: metres along the front of the pits from their right end, and behind it. */
const behind = (u: number, v: number): Point => {
  const { frame } = frameOf(BUILDINGS.pits);
  return [frame.x + frame.dirX * u - frame.dirZ * v, frame.z + frame.dirZ * u + frame.dirX * v];
};
const row = (u: number, v: number) => frameOf({ from: behind(u, v), to: behind(u + 36, v) });

export const BRNO: OwnPits = {
  taken: Object.values(BUILDINGS).map((b) => ({ ...frameOf(b), deep: b.deep })),
  trucks: [12, 52, 92, 132].map((u) => row(u, 27)),
  tents: [32, 72, 112].map((u) => row(u, 47)),
};

/** What reaches over the lap, on the map: both ends, how wide it is and how high above the road, and how it looks. */
const GANTRIES = [
  { ends: [place(-495, -160), place(-477, -113)], wide: 7, up: 7, tall: 1.6, colour: DARK, edge: RED },
  { ends: [place(536, 160), place(510, 109)], wide: 2.4, up: 6.6, tall: 2.2, colour: '#e3b72f', edge: '#e3b72f' },
  { ends: [place(-185, 128), place(-185, 74)], wide: 2, up: 7, tall: 1.5, colour: STEEL, edge: WHITE },
] satisfies { ends: Point[]; wide: number; up: number; tall: number; colour: string; edge: string }[];

export function brnoPits(track: Track): { group: THREE.Group; solids: Solid[] } {
  const faces = new FlatBuilder();
  const heightAt = besideLane(track);
  const { pits, control } = BUILDINGS;
  const [a, b] = [frameOf(pits), frameOf(control)];
  garages(new Site(a.frame, faces, heightAt), a.long, pits.deep);
  raceControl(new Site(b.frame, faces, heightAt), b.long, control.deep);
  for (const gantry of GANTRIES) over(track, faces, gantry);
  return finished(track, faces, PAVED, 'BrnoPits');
}

function garages(s: Site, long: number, deep: number): void {
  const { door, floor, top, recess } = PITS;
  const { hi } = s.ground(0, long, 0, 1);
  const count = Math.round(long / PITS.bay);
  const bay = long / count;
  for (let i = 0; i < count; i++) {
    const [u, um] = [i * bay, (i + 0.5) * bay];
    const { lo, hi: step } = s.ground(u, u + bay, 0, 1);
    s.box(um, (recess + deep) / 2, lo - 2, [bay, deep - recess, hi + floor - lo + 2], CONCRETE);
    s.box(um, recess - 0.05, step, [bay - 0.9, 0.12, door], DARK);
    const shut = hash2(i, 11);
    if (shut > 0.6) s.box(um, recess - 0.13, step + (shut > 0.82 ? 0 : door / 2), [bay - 1, 0.1, shut > 0.82 ? door : door / 2], WHITE);
    s.box(u + 0.1, 0.5, lo - 0.5, [0.5, 0.5, hi + floor - lo + 0.5], STEEL);
    // A window over each garage, dark behind the glass.
    s.box(um, 0.42, hi + floor + 1.1, [bay - 0.5, 0.14, 1.9], GLASS);
    s.box(um, deep + 0.05, step, [3.2, 0.12, 3], STEEL);
    s.box(um, deep + 0.05, hi + floor + 1.2, [bay - 1.4, 0.12, 1.5], GLASS);
  }
  const roof = hi + top;
  s.box(long / 2, (0.5 + deep) / 2, hi + floor, [long, deep - 0.5, top - floor], '#3b4046', ROOF);
  // Bands under and over the windows, and the rail round the roof.
  s.box(long / 2, 0.35, hi + floor - 0.1, [long + 0.2, 0.5, 0.9], WHITE);
  s.box(long / 2, 0.35, roof - 0.7, [long + 0.2, 0.5, 0.8], WHITE);
  for (const v of [0.4, deep - 0.2]) s.box(long / 2, v, roof + 0.95, [long, 0.07, 0.07], STEEL);
  for (let u = 0.2; u < long; u += 5) for (const v of [0.4, deep - 0.2]) s.box(u, v, roof, [0.07, 0.07, 1], STEEL);
  // The two stair heads.
  for (const u of [94, long - 6]) s.box(u, 13, roof, [6, 5, 2.6], '#8f8d86', STEEL);
  for (let u = 6, k = 0; u < long - 4; u += 0.8, k++) {
    if (hash2(k, 21) < 0.5 || Math.sin(u / 9) < -0.6) continue;
    s.box(u, 0.9 + hash2(k, 22) * 1.8, roof, [0.5, 0.4, 0.95], SHIRTS[Math.floor(hash2(k, 23) * SHIRTS.length)]!);
  }
  for (let u = 14, k = 0; u < long - 12; u += 13, k++) {
    if (Math.abs(u - 94) < 6) continue;
    const y = roof + 2.2;
    s.box(u, 8, roof, [0.12, 0.12, 2.4], STEEL);
    s.hipRoof([u - 2, u + 2], [6, 10], y, 0.8, 0, k % 3 ? WHITE : RED);
  }
}

/** Two floors, white below and green above, and the tower with its windows leaning out over the pit lane. */
function raceControl(s: Site, long: number, deep: number): void {
  const { floor, top, tower } = CONTROL;
  const { lo, hi: y } = s.ground(0, long, 0, 1);
  /** The part beside the garages is only half as deep. */
  const parts = [[0, 25, deep], [25, long, 20]] as const;
  for (const [u0, u1, back] of parts) {
    const [um, wide] = [(u0 + u1) / 2, u1 - u0];
    s.box(um, back / 2 + 0.3, lo - 2, [wide, back - 0.6, y - lo + 2 + floor], WHITE);
    s.box(um, back / 2, y + floor, [wide, back, top - floor], GREEN, ROOF);
    for (const [from, v] of [[y + 1.3, 0.25], [y + floor + 1, -0.04]] as const)
      for (let u = u0 + 2; u < u1 - 1; u += 3) s.box(u, v, from, [2.3, 0.14, 1.6], GLASS);
    // The red band along the edge of the terrace.
    s.box(um, -0.08, y + top - 0.7, [wide + 0.2, 0.2, 1.7], RED);
  }
  for (const u of [-0.04, 25.04])
    for (let v = 3; v < deep - 2; v += 3.2) {
      s.box(u, v, y + floor + 1, [0.14, 2.3, 1.6], GLASS);
      if (u < 0) s.box(u + 0.02, v, y + 1.2, [0.14, 1.6, 1.4], GLASS);
    }
  for (let v = 1; v < deep; v += 4) s.box(0.1, v, y + top, [0.07, 0.07, 1], STEEL);
  s.box(0.1, deep / 2, y + top + 0.95, [0.07, deep, 0.07], STEEL);

  // The tower stands at the right end, its narrow side to the track.
  const [u0, u1, v1, base, high] = [3.5, 12.5, 23, y + top, y + tower];
  const [um, wide] = [(u0 + u1) / 2, u1 - u0];
  s.box(um, v1 / 2 + 0.4, base, [wide, v1 - 0.8, high - base], GREEN, STEEL);
  for (let v = 2; v < v1; v += 1.5) for (const u of [u0 - 0.03, u1 + 0.03]) s.box(u, v, base, [0.08, 0.1, high - base], LEAF);
  s.box(um, 0.1, base + 0.7, [wide + 0.1, 0.8, 1.5], RED);
  const lean = (from: number, to: number, out: number, more: number, colour: string) => {
    const p = (u: number, v: number, h: number): V3 => s.p(u, v, h);
    s.faces.quad(p(u1, -out, from), p(u0, -out, from), p(u0, -more, to), p(u1, -more, to), colour);
    for (const [u, w] of [[u0, u0], [u1, u1]] as const) s.faces.quad(p(u, 0.5, from), p(u, -out, from), p(w, -more, to), p(w, 0.5, to), colour);
  };
  lean(base + 2.2, base + 2.9, 0.3, 0.4, WHITE);
  lean(base + 2.9, high - 1.1, 0.4, 1.3, GLASS);
  lean(high - 1.1, high, 1.3, 1.3, WHITE);
  s.faces.quad(s.p(u1, 0.5, high), s.p(u1, -1.3, high), s.p(u0, -1.3, high), s.p(u0, 0.5, high), STEEL);
  for (const u of [u0 - 0.04, u1 + 0.04]) s.box(u, 4, base + 2.9, [0.12, 6.5, 1.9], GLASS);
  for (let u = u0 + 2.2; u < u1 - 1; u += 2.3) s.beam([u, -0.45, base + 2.9], [u, -1.32, high - 1.1], 0.12, WHITE);

  // The mast on its roof: three legs that lean together, with braces.
  const [mu, mv, mast] = [um, 15, 13];
  const leg = (k: number, h: number): V3 => {
    const r = 0.9 - (0.65 * h) / mast;
    return [mu + r * Math.cos((k * 2 * Math.PI) / 3), mv + r * Math.sin((k * 2 * Math.PI) / 3), high + h];
  };
  for (let h = 0; h < mast; h += 2.6)
    for (let k = 0; k < 3; k++) {
      s.beam(leg(k, h), leg(k, h + 2.6), 0.14, '#b9bcbd');
      s.beam(leg(k, h), leg((k + 1) % 3, h + 2.6), 0.08, STEEL);
    }
  s.box(mu, mv, high + mast - 1.4, [0.7, 0.7, 2.2], WHITE);
}

/** A flat gantry from one end to the other, on legs behind the barriers. */
function over(track: Track, faces: FlatBuilder, { ends, wide, up, tall, colour, edge }: (typeof GANTRIES)[number]): void {
  const { frame, long } = frameOf({ from: ends[0]!, to: ends[1]! });
  const s = new Site(frame, faces, (x, z) => track.heightAt(x, z));
  const { main } = track.paths;
  let road = -Infinity;
  for (let u = 0; u <= long; u += 1) {
    const at = main.project(...s.at(u, 0));
    if (at.dist <= main.halfAt(at.s)) road = Math.max(road, s.g(u, 0));
  }
  const deck = road + up;
  for (const u of [0.5, long - 0.5])
    for (const v of [-wide / 2 + 0.3, wide / 2 - 0.3]) {
      const foot = s.g(u, v) - 0.5;
      s.box(u, v, foot, [0.5, 0.5, deck - foot], '#3a3e43');
    }
  s.box(long / 2, 0, deck, [long, wide, tall], colour);
  // The underside, which cars and low cameras see.
  const [p, q] = [wide / 2, long];
  faces.quad(s.p(0, -p, deck), s.p(q, -p, deck), s.p(q, p, deck), s.p(0, p, deck), DARK);
  for (const v of [-p - 0.06, p + 0.06]) s.box(long / 2, v, deck + tall - 0.45, [long, 0.12, 0.45], edge);
}

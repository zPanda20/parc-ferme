/**
 * Imola's own pit buildings and tower. Outlines are measured from the 2023 aerial photo of Emilia-Romagna and
 * OpenStreetMap, looks from photos, heights partly estimated (docs/tracks.md). Without the real ones' sponsors and logos.
 */
import type { Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import { FlatBuilder, hash2, Site, type Frame, type V3 } from './build';

type Point = [x: number, z: number];

/** Metres east and north on the map of tracks/source to the track's own metres. */
const place = (east: number, north: number): Point => [east - 218.06, 391.57 - north];

const CONCRETE = '#c9c8c2';
const WHITE = '#efefeb';
const ROOF = '#5a6168';
const FASCIA = '#b9b8b2';
const STEEL = '#8d9297';
const DARK = '#23272d';
const GLASS = '#4a6070';
const RED = '#a92330';
const YELLOW = '#e3b72f';
const APRON = '#8b8b86';
const PANELS = '#46536b';

/** The ground floor: garages under a terrace that stands out over them (m). */
const GARAGE = { bay: 7, recess: 1.6, door: 3.4, floor: 4.5, slab: 0.5 };
/** The floor above it, behind glass, under a roof that rises to the back (m above the pit lane). */
const HALL = { glass: 5.2, struts: 3, front: 9.2, back: 12.2, thick: 0.6 };
/** The tower: a closed foot and six floors, each a white band under a row of windows (m). */
const TOWER = { foot: 2.5, floors: 6, storey: 3.2, band: 1.3, deck: 23, top: 30 };

/** Paving from the edge of the pit lane to the garages, along this stretch of it (m). */
const PAVED = { from: 296, to: 792, across: 12.6, step: 6 };

/** Fronts of the buildings on the map, from right to left as seen from the pit lane, and how deep they are (m). */
const BUILDINGS = {
  end: { from: place(247, 418.2), to: place(211, 418.2), deep: 20 },
  long: { from: place(211, 420), to: place(30, 420), deep: 22 },
  hall: { from: place(30, 419.8), to: place(-32, 419.8), deep: 21.5 },
  wing: { from: place(-40.5, 421.8), to: place(-141.5, 443), deep: 22.5 },
  tower: { from: place(-199, 455), to: place(-220, 455), deep: 14 },
};

export function frameOf({ from, to }: { from: Point; to: Point }): { frame: Frame; long: number } {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  return { frame: { x: from[0], z: from[1], dirX: (to[0] - from[0]) / long, dirZ: (to[1] - from[1]) / long }, long };
}

export interface OwnPits {
  /** Ground that nothing else may stand on. */
  taken: { frame: Frame; long: number; deep: number }[];
  /** Paving behind the buildings, if country.ts doesn't lay it: the line down its middle, and how wide it is. */
  line?: Point[];
  wide?: number;
  /** Rows for the trucks and tents. */
  trucks: { frame: Frame; long: number }[];
  tents: { frame: Frame; long: number }[];
  /** More paved strips, in the same form. */
  paved?: { line: Point[]; wide: number }[];
  /** Rows of parked cars. */
  cars?: { frame: Frame; long: number }[];
  /** Grass banks with rows of concrete steps to sit on, along the lowest step. They rise to the left of the line. */
  terraces?: { line: Point[]; rows: number }[];
  /** Lines along which people stand on the grass. */
  crowds?: Point[][];
  /** Open stands along the walls, with a debris fence in front: how many rows, and the colour of the seats. */
  stands?: { frame: Frame; long: number; rows: number; seats: string }[];
  /** A stand of its own, with people on it. */
  stand?: { frame: Frame; long: number; deep: number; build: (site: Site, people: V3[], rng: () => number) => void };
}

/** Where they stand, and the paddock behind them: the line down its middle, how wide it is, and rows for the trucks. */
export const PADDOCK: OwnPits = {
  taken: Object.values(BUILDINGS).map((b) => ({ ...frameOf(b), deep: b.deep })),
  line: [place(-150, 478), place(-20, 467), place(250, 466)],
  wide: 44,
  trucks: [[-128, 474], [-84, 466], [-28, 455], [14, 455], [70, 457], [114, 457], [162, 457]].map(([e, n]) => frameOf({ from: place(e! + 38, n!), to: place(e!, n!) })),
  tents: [[-28, 472.5], [14, 472.5], [70, 474], [114, 474], [162, 474]].map(([e, n]) => frameOf({ from: place(e! + 38, n!), to: place(e!, n!) })),
};

export function imolaPits(track: Track): { group: THREE.Group; solids: Solid[] } {
  const faces = new FlatBuilder();
  const heightAt = besideLane(track);
  const site = (building: { from: Point; to: Point }): { s: Site; long: number } => {
    const { frame, long } = frameOf(building);
    return { s: new Site(frame, faces, heightAt), long };
  };

  const { end, long, hall, wing } = BUILDINGS;
  raceControl(site(end).s, site(end).long, end.deep);
  terrace(site(long).s, site(long).long, long.deep);
  hallBlock(site(hall).s, site(hall).long, hall.deep, false);
  hallBlock(site(wing).s, site(wing).long, wing.deep, true);
  // A closed bridge joins the two halls. Below it is the way through to the paddock.
  const link = site({ from: place(-31.5, 425), to: place(-43, 425) });
  const y = link.s.g(link.long / 2, 0);
  link.s.box(link.long / 2, 3.5, y + GARAGE.floor, [link.long, 7, 3.6], STEEL, ROOF);
  link.s.box(link.long / 2, 3.5, y + GARAGE.floor + 1.1, [link.long - 3, 7.1, 1.5], GLASS);
  tower(faces, heightAt);
  return finished(track, faces, PAVED, 'ImolaPits');
}

/** Height of the pit lane beside a place: garages stand level with it. */
export const besideLane = (track: Track) => (x: number, z: number): number => {
  const lane = track.paths.pit!;
  const { s } = lane.project(x, z);
  return track.heightOn('pit', s, ...lane.pointAt(s, 0));
};

/** The buildings as a mesh, and paving from the edge of the pit lane to `across` metres from its middle, along a stretch of it. */
export function finished(track: Track, faces: FlatBuilder, paved: typeof PAVED, name: string): { group: THREE.Group; solids: Solid[] } {
  const lane = track.paths.pit!;
  const paving = new FlatBuilder();
  const side = Math.sign((track.def.data as { pitBoxes: { side: number } }).pitBoxes.side);
  const at = (s: number, across: number): V3 => {
    const [x, z] = lane.pointAt(s, side * across);
    return [x, track.heightOn('pit', s, x, z) + 0.03, z];
  };
  for (let s = paved.from; s < paved.to - 0.1; s += paved.step) {
    const next = Math.min(paved.to, s + paved.step);
    paving.quad(at(s, lane.width / 2), at(next, lane.width / 2), at(next, paved.across), at(s, paved.across), APRON);
  }

  const group = new THREE.Group();
  group.name = name;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  for (const builder of [faces, paving]) {
    const mesh = new THREE.Mesh(builder.build(), material);
    mesh.castShadow = builder === faces;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return { group, solids: [{ positions: new Float32Array(faces.positions), index: null }] };
}

/** A row of garages with their doors, and the slab over them. */
function garages(s: Site, long: number, depth: number): void {
  const { recess, door, floor, slab } = GARAGE;
  const bays = Math.round(long / GARAGE.bay);
  const bay = long / bays;
  for (let i = 0; i < bays; i++) {
    const [u, um] = [i * bay, (i + 0.5) * bay];
    const { lo, hi } = s.ground(u, u + bay, 0, 4);
    s.box(um, (recess + 0.4 + depth) / 2, lo - 2, [bay, depth - recess - 0.4, hi - lo + 2 + floor], CONCRETE);
    // An open door shows the dark inside. Some shutters are half down.
    s.box(um, recess + 0.35, hi, [bay - 0.9, 0.12, door], DARK);
    const shut = hash2(i, Math.round(long));
    if (shut > 0.55) s.box(um, recess + 0.27, hi + (shut > 0.8 ? 0 : door / 2), [bay - 1, 0.1, shut > 0.8 ? door : door / 2], WHITE);
    s.box(um, recess + 0.25, hi + door, [bay - 0.9, 0.3, floor - door], WHITE);
    // Each has a door to the paddock too.
    s.box(um, depth + 0.02, hi, [3.4, 0.12, 3], STEEL);
    s.box(u, recess + 0.1, lo - 0.5, [0.7, 1, hi - lo + 0.5 + floor], i % 2 ? STEEL : RED);
  }
  const top = s.ground(0, long, 0, 4).hi + floor;
  s.box(long / 2, depth / 2, top, [long, depth, slab], CONCRETE, '#a9a8a2');
}

/** Garages, and over them a glass hall behind a terrace: slanting struts carry a long roof that rises to the back. */
function hallBlock(s: Site, long: number, depth: number, panels: boolean): void {
  garages(s, long, depth);
  const ground = s.ground(0, long, 0, 4).hi;
  const floor = ground + GARAGE.floor + GARAGE.slab;
  const { glass, struts, front, back, thick } = HALL;
  /** Underside of the roof. */
  const under = (v: number) => ground + front + ((back - front) * v) / depth;
  /** Upright faces up to the roof. */
  const upright = ([u0, v0]: Point, [u1, v1]: Point, colour: string, from = floor) =>
    faces.quad(s.p(u0, v0, from), s.p(u1, v1, from), s.p(u1, v1, under(v1)), s.p(u0, v0, under(v0)), colour);
  const { faces } = s;
  upright([0.6, glass], [long - 0.6, glass], GLASS);
  upright([0.6, glass], [0.6, depth - 0.6], GLASS);
  upright([long - 0.6, depth - 0.6], [long - 0.6, glass], GLASS);
  upright([long - 0.6, depth - 0.6], [0.6, depth - 0.6], CONCRETE);
  s.box(long / 2, depth - 0.58, floor + 1, [long - 6, 0.12, 2.2], GLASS);
  // The frames of the glass, and red walls behind it here and there.
  s.box(long / 2, glass - 0.05, floor + 2.6, [long - 1.2, 0.14, 0.14], STEEL);
  for (let u = GARAGE.bay; u < long - 4; u += GARAGE.bay) {
    s.beam([u, glass - 0.05, floor], [u, glass - 0.05, under(glass)], 0.14, STEEL);
    if (hash2(Math.round(u), panels ? 5 : 2) > 0.7) upright([u + 0.2, glass - 0.03], [u + GARAGE.bay - 0.2, glass - 0.03], RED);
  }

  // The edge of the terrace: boards, or a rail.
  s.box(long / 2, 0.08, floor, [long, 0.12, 1.1], panels ? STEEL : RED, FASCIA);
  for (const u of [0.1, long - 0.1]) s.box(u, glass / 2, floor, [0.12, glass, 1.1], STEEL);

  const pairs = Math.round(long / 9);
  for (let i = 0; i < pairs; i++) {
    const u = ((i + 0.5) * long) / pairs;
    for (const lean of [-3.2, 3.2]) strut(s, [u, struts, floor], [u + lean, 0.9, under(0.9)], 0.17);
  }

  // The roof stands out on all sides.
  const [u0, u1, v0, v1] = [-1.2, long + 1.2, -0.3, depth + 0.8];
  const edge = (u: number, v: number, up: number) => s.p(u, v, under(v) + up);
  const slab = (a: number, b: number, colour: string) => faces.quad(edge(a, v0, thick), edge(a, v1, thick), edge(b, v1, thick), edge(b, v0, thick), colour);
  slab(u0, u1, ROOF);
  faces.quad(edge(u0, v0, 0), edge(u1, v0, 0), edge(u1, v1, 0), edge(u0, v1, 0), FASCIA);
  for (const [[a, b], [c, d]] of [[[u0, v0], [u1, v0]], [[u1, v0], [u1, v1]], [[u1, v1], [u0, v1]], [[u0, v1], [u0, v0]]] as [Point, Point][])
    faces.quad(edge(a, b, 0), edge(c, d, 0), edge(c, d, thick), edge(a, b, thick), FASCIA);
  if (!panels) {
    s.box(18, 9, under(9) + thick - 0.3, [5, 5, 1.5], CONCRETE, STEEL);
    return;
  }
  // Two rows of solar panels, with a gap between them.
  const flat = (a: number, b: number, c: number, d: number, colour: string) =>
    faces.quad(edge(a, c, thick + 0.12), edge(a, d, thick + 0.12), edge(b, d, thick + 0.12), edge(b, c, thick + 0.12), colour);
  for (const [c, d] of [[0.8, 11], [12.2, 21.6]] as Point[])
    for (let u = 2; u < long - 6; u += 8.2) flat(u, u + 7.8, c, d, PANELS);
}

/** A round-ish steel strut between two points, each [u, v, y]. */
function strut(s: Site, from: V3, to: V3, half: number): void {
  const at = ([u, v, y]: V3, du: number, dv: number) => s.p(u + du * half, v + dv * half, y);
  const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  ring.forEach(([a, b], i) => {
    const [c, d] = ring[(i + 1) % 4]!;
    s.faces.quad(at(from, a, b), at(from, c, d), at(to, c, d), at(to, a, b), FASCIA);
  });
}

/** The long row of garages: one floor, a white cover over its flat roof, and three stair towers behind. */
function terrace(s: Site, long: number, depth: number): void {
  garages(s, long, depth);
  const top = s.ground(0, long, 0, 4).hi + GARAGE.floor + GARAGE.slab;
  s.box(long / 2, 0.08, top, [long, 0.12, 0.7], STEEL);
  const [u0, u1, v0, v1, low, high] = [5, long - 5, 1.6, 18.5, top + 0.9, top + 1.5];
  s.box((u0 + u1) / 2, (v0 + v1) / 2, top, [u1 - u0, v1 - v0, 0.9], '#dcdcd7', WHITE);
  const middle = (v0 + v1) / 2;
  const p = (u: number, v: number, y: number) => s.p(u, v, y);
  s.faces.quad(p(u1, v0, low), p(u0, v0, low), p(u0, middle, high), p(u1, middle, high), WHITE);
  s.faces.quad(p(u1, middle, high), p(u0, middle, high), p(u0, v1, low), p(u1, v1, low), WHITE);
  for (const u of [u0, u1]) s.faces.tri(p(u, v0, low), p(u, v1, low), p(u, middle, high), WHITE);
  // The first starts 53 m from the right.
  for (const u of [56.5, 104.5, 150.5]) {
    const { lo } = s.ground(u - 3, u + 3, depth, depth + 11);
    s.box(u, depth + 5.4, lo - 2, [6.6, 11, top - lo + 6], ROOF, STEEL);
  }
}

/** The end by the way in: three floors with windows all along, and garages under them. */
function raceControl(s: Site, long: number, depth: number): void {
  garages(s, long, depth);
  const base = s.ground(0, long, 0, 4).hi + GARAGE.floor + GARAGE.slab;
  const top = base + 6;
  s.box(long / 2, (depth + 1) / 2, base, [long, depth - 1, top - base], WHITE, CONCRETE);
  for (const y of [base + 0.9, base + 3.9]) {
    s.box(long / 2, (depth + 1) / 2, y, [long + 0.1, depth - 1.2, 1.5], GLASS);
    s.box(long / 2, (depth + 1) / 2, y, [long - 1.2, depth - 0.9, 1.5], GLASS);
    for (let u = 3; u < long - 1; u += 3) s.box(u, 0.98, y, [0.18, 0.12, 1.5], WHITE);
  }
  s.box(long / 2, 0.08, base, [long, 0.12, 1], STEEL);
  for (const [u, v, du, dv] of [[12, 7, 5, 3], [23, 12, 7, 4]] as const) s.box(u, v, top, [du, dv, 1.3], STEEL);
}

/** Corners of the tower's floors, on the map. */
const FLOORS: Point[] = [[-219.8, 455.2], [-211, 456.3], [-202.6, 457.5], [-200.4, 458.9], [-199.2, 461.8], [-204.8, 462.6], [-204.8, 467.2], [-219.4, 467.2]];
/** Its two red frames, on the map: how far east they reach, and north. */
const FRAMES = { east: [[-217.4, -215], [-207.4, -204.9]] as Point[], north: [460.6, 468.8] as Point };

/** The tower at the end of the pit lane: white floors with a pointed and a round end, between two red frames with arches. */
function tower(faces: FlatBuilder, heightAt: (x: number, z: number) => number): void {
  const ring = FLOORS.map(([e, n]) => place(e, n));
  const middle = place(-211, 462);
  const y = heightAt(...ring[1]!);
  const { foot, floors, storey, band, deck, top } = TOWER;
  const shrunk = (by: number) => ring.map(([x, z]): Point => {
    const l = Math.hypot(middle[0] - x, middle[1] - z);
    return [x + ((middle[0] - x) * by) / l, z + ((middle[1] - z) * by) / l];
  });
  const walls = (corners: Point[], from: number, to: number, colour: string) =>
    corners.forEach(([x, z], i) => {
      const [p, q] = corners[(i + 1) % corners.length]!;
      faces.quad([x, y + from, z], [p, y + from, q], [p, y + to, q], [x, y + to, z], colour);
    });
  const lid = (corners: Point[], at: number, colour: string) => {
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(corners.map(([x, z]) => new THREE.Vector2(x, z)), []) as [number, number, number][])
      faces.tri(...([a, c, b].map((k): V3 => [corners[k]![0], y + at, corners[k]![1]]) as [V3, V3, V3]), colour);
  };

  const inside = shrunk(0.9);
  walls(ring, -2, foot, WHITE);
  lid(ring, foot, WHITE);
  for (let f = 0; f < floors; f++) {
    const from = foot + f * storey;
    const to = from + storey;
    // The top three are open terraces in front of their windows.
    const open = f >= 3;
    walls(open ? shrunk(2.6) : inside, from, to, open ? DARK : GLASS);
    // The band keeps to the outside all round, with a floor and a ceiling.
    lid(ring, to - band, '#d8d7d0');
    walls(ring, to - band, to, WHITE);
    lid(ring, to, '#d8d7d0');
    ring.forEach(([x, z], i) => {
      const [p, q] = ring[(i + 1) % ring.length]!;
      const n = Math.max(1, Math.round(Math.hypot(p - x, q - z) / 2.4));
      for (let k = 0; k < n; k++) {
        const [a, b] = [x + ((p - x) * k) / n, z + ((q - z) * k) / n];
        faces.box([a + (middle[0] - a) * 0.02, y + from, b + (middle[1] - b) * 0.02], 0, [0.16, storey - band, 0.16], WHITE);
      }
    });
  }
  walls(ring, foot + floors * storey, deck, WHITE);
  lid(ring, deck - 0.35, '#c4584c');

  /** A box on the map, with its sides to the compass. */
  const box = (e0: number, e1: number, n0: number, n1: number, from: number, to: number, colour: string) =>
    faces.box([...at((e0 + e1) / 2, (n0 + n1) / 2, from)] as V3, 0, [e1 - e0, to - from, n1 - n0], colour);
  const at = (e: number, n: number, up: number): V3 => {
    const [x, z] = place(e, n);
    return [x, y + up, z];
  };
  /** An arched panel on a wall that looks east or west. */
  const arch = (e: number, n0: number, n1: number, from: number, to: number, colour: string) => {
    const [r, m] = [(n1 - n0) / 2, (n0 + n1) / 2];
    faces.quad(at(e, n0, from), at(e, n1, from), at(e, n1, to - r), at(e, n0, to - r), colour);
    for (let k = 0; k < 6; k++) {
      const [a, b] = [(k * Math.PI) / 6, ((k + 1) * Math.PI) / 6];
      faces.tri(at(e, m, to - r), at(e, m + r * Math.cos(a), to - r + r * Math.sin(a)), at(e, m + r * Math.cos(b), to - r + r * Math.sin(b)), colour);
    }
  };
  // The room on the deck, and its flat roof that stands out to the track.
  const [n0, n1] = FRAMES.north;
  box(-215, -207.4, n0, n1, deck - 0.4, deck + 3, WHITE);
  box(-215, -207.4, n0 - 0.05, n0 + 0.1, deck + 0.8, deck + 2.5, GLASS);
  box(-215.2, -207.2, n0 - 3.6, n1 + 0.2, deck + 3, deck + 3.3, WHITE);
  const wide = 1.1;
  const span = (n1 - n0) / 2;
  FRAMES.east.forEach(([e0, e1], f) => {
    box(e0, e1, n0, n1, -2, deck + 3.2, RED);
    // Above the deck they are open: four posts, tied together below their tops.
    for (const e of [e0 + 0.35, e1 - 0.35])
      for (const n of [n0 + 0.4, n0 + span - wide / 2, n0 + span + wide / 2, n1 - 0.4]) box(e - 0.35, e + 0.35, n - 0.4, n + 0.4, deck + 3.2, top, RED);
    box(e0, e1, n0, n1, top - 2, top - 1.5, RED);
    for (const outside of [e0 - 0.06, e1 + 0.06])
      for (const k of [0, 1]) {
        const [a, b] = [n0 + k * span + 0.8, n0 + (k + 1) * span - 0.8];
        // On the side of the floors most of them are hidden.
        const hidden = outside > e0 === (f === 0);
        for (let h = hidden ? floors : 0; h < floors + 1; h++) arch(outside, a, b, foot + h * storey - (h ? 0.6 : 2), foot + (h + 1) * storey - 1, WHITE);
        if (k === 0) arch(outside, a, b, deck + 3.7, top - 0.7, YELLOW);
      }
  });
  // The fire stairs beside the frame on the pits' side.
  for (let f = 1; f <= floors; f++) {
    const up = foot + f * storey - band;
    box(-204.8, -200.8, 463, 466.4, up, up + 0.15, DARK);
    box(-204.8, -200.8, 463, 463.1, up, up + 1, DARK);
  }
  for (const n of [463.1, 466.3]) box(-201, -200.8, n - 0.1, n + 0.1, -2, foot + floors * storey, DARK);
}

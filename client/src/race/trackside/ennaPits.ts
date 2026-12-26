/**
 * The pits at Enna-Pergusa: the white garages under their scalloped cover, the control tower, the two bridges and the
 * big concrete stand across the road. Outlines are from OpenStreetMap, looks from photos on Wikimedia Commons,
 * heights are estimated from those (docs/tracks.md). Without the real ones' sponsors.
 */
import { barriersOf, type Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import { runoff } from '../../../../rules/openwheel/runoff';
import { FlatBuilder, hash2, Site, type Frame, type V3 } from './build';
import type { OwnPits } from './imolaPits';

type Point = [x: number, z: number];

/** Metres east and north on the map of tracks/source to the track's own metres. */
const place = (east: number, north: number): Point => [east + 58, 790 - north];

const WHITE = '#eeede6';
const COVER = '#f3efe2';
const SHADE = '#d6d3c8';
const SHUTTER = '#dcdcd6';
const GREEN = '#2f6b52';
const GLASS = '#27375c';
const DARK = '#23272d';
const STEEL = '#8d9297';
const APRON = '#77797a';
const TEAL = '#4f9a98';
const RED = '#b8342e';
const CONCRETE = '#b3a78f';
const SEATS = ['#c9bb98', '#bfb08c'] as const;
const BRICK = '#8e5a43';
const OCHRE = '#d3a673';

const GARAGE = { front: 4.6, roof: 3.7, cover: 2.1, scallop: 4.5 };

/** Fronts of the buildings on the map, from right to left as seen from the track, and how deep they are (m). */
const BUILDINGS = {
  far: { from: place(-196.8, 685.7), to: place(-125.8, 727.6), deep: 13.5, bays: 15 },
  near: { from: place(-120.8, 725.9), to: place(-43.3, 775.5), deep: 13, bays: 10 },
  tower: { from: place(-30.2, 767.9), to: place(-9.6, 778.9), deep: 18.5, bays: 0 },
  hut: { from: place(-1, 787.1), to: place(9.6, 792.9), deep: 11, bays: 0 },
};

function frameOf({ from, to }: { from: Point; to: Point }): { frame: Frame; long: number } {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  return { frame: { x: from[0], z: from[1], dirX: (to[0] - from[0]) / long, dirZ: (to[1] - from[1]) / long }, long };
}

const BIG_STAND = { ...frameOf({ from: place(-28.7, 846.9), to: place(-163.4, 765.8) }), deep: 34.6 };

export const ENNA: OwnPits = {
  taken: Object.values(BUILDINGS).map((b) => ({ ...frameOf(b), deep: b.deep })),
  // The big car park on the lake side of the straight.
  line: [place(52, 806), place(150, 865), place(262, 932)] as Point[],
  wide: 32,
  trucks: [[62, 806], [100, 829], [138, 852]].map(([e, n]) => frameOf({ from: place(e!, n!), to: place(e! + 32, n! + 19.4) })),
  tents: [[182, 880], [218, 902]].map(([e, n]) => frameOf({ from: place(e!, n!), to: place(e! + 30, n! + 18.2) })),
  stand: { ...BIG_STAND, build: ennaStand },
};

export function ennaPits(track: Track): { group: THREE.Group; solids: Solid[] } {
  const faces = new FlatBuilder();
  const lane = track.paths.pit!;
  /** Height of the pit lane beside a place: the buildings stand level with it. */
  const heightAt = (x: number, z: number) => {
    const { s } = lane.project(x, z);
    return track.heightOn('pit', s, ...lane.pointAt(s, 0));
  };
  for (const [name, building] of Object.entries(BUILDINGS)) {
    const { frame, long } = frameOf(building);
    const site = new Site(frame, faces, heightAt);
    if (building.bays) garages(site, long, building.deep, building.bays);
    else if (name === 'tower') tower(site, long, building.deep);
    else hut(site, long, building.deep);
  }
  bridge(track, faces, place(-28, 815), true);
  bridge(track, faces, place(148, 916), false);

  // Tarmac from the pit lane to the buildings.
  const paving = new FlatBuilder();
  const side = Math.sign((track.def.data as { pitBoxes: { side: number } }).pitBoxes.side);
  const at = (s: number, across: number): V3 => {
    const [x, z] = lane.pointAt(s, side * across);
    return [x, track.heightOn('pit', s, x, z) + 0.04, z];
  };
  const { s: first } = lane.project(...BUILDINGS.far.from);
  const { s: last } = lane.project(...BUILDINGS.hut.to);
  /** How far it is from the middle of the lane to the front of the buildings. */
  const front = (s: number) => {
    let nearest = 14;
    for (const { from, to } of Object.values(BUILDINGS))
      for (let t = 0; t <= 1; t += 0.1) {
        const { s: along, dist } = lane.project(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t);
        if (Math.abs(along - s) < 12) nearest = Math.min(nearest, dist + 1);
      }
    return nearest;
  };
  const edges = Array.from({ length: Math.ceil((last - first) / 6) + 1 }, (_, i) => Math.min(last, first + i * 6)).map((s) => ({ s, out: front(s) }));
  edges.slice(1).forEach((b, i) => {
    const a = edges[i]!;
    paving.quad(at(a.s, lane.halfAt(a.s)), at(b.s, lane.halfAt(b.s)), at(b.s, b.out), at(a.s, a.out), APRON);
  });

  const group = new THREE.Group();
  group.name = 'EnnaPits';
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  for (const builder of [faces, paving]) {
    const mesh = new THREE.Mesh(builder.build(), material);
    mesh.castShadow = builder === faces;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return { group, solids: [{ positions: new Float32Array(faces.positions), index: null }] };
}

/** A row of garages with white shutters, a board over them, and the white cover in scallops on top. */
function garages(s: Site, long: number, depth: number, bays: number): void {
  const { lo, hi } = s.ground(0, long, 0, 2);
  const { roof, cover, scallop } = GARAGE;
  s.box(long / 2, (depth + 1.4) / 2, lo - 1.5, [long, depth - 1.4, hi - lo + 1.5 + roof], WHITE);
  const bay = long / bays;
  for (let i = 0; i < bays; i++) {
    const open = hash2(i, bays) > 0.68;
    s.box((i + 0.5) * bay, 1.36, hi, [bay - 0.9, 0.1, 3], open ? DARK : SHUTTER);
    s.box(i * bay, 1.2, lo - 0.5, [0.5, 0.5, hi - lo + 0.5 + roof], WHITE);
  }
  // The roof stands out over the doors, with a board along its edge.
  s.box(long / 2, 0.7, hi + roof - 0.2, [long + 1, 1.6, 0.25], SHADE);
  s.box(long / 2, 0, hi + roof - 0.3, [long + 1, 0.12, 1.1], WHITE);
  const hoops = Math.round(long / scallop);
  const wide = long / hoops;
  const base = hi + roof;
  /** Across the building: up from the front, flat, and down behind. */
  const profile: Point[] = [[0.3, 0.75], [1.5, cover * 0.9], [depth / 2, cover], [depth - 1.2, cover * 0.9], [depth, 0.3]];
  for (let i = 0; i < hoops; i++) {
    const [a, m, b] = [i * wide, (i + 0.5) * wide, (i + 1) * wide];
    // Between the hoops the cloth sags.
    const p = (u: number, k: number, sag: number) => s.p(u, profile[k]![0], base + profile[k]![1] - sag);
    for (let k = 0; k + 1 < profile.length; k++) {
      s.faces.quad(p(m, k, 0), p(a, k, 0.5), p(a, k + 1, 0.5), p(m, k + 1, 0), COVER);
      s.faces.quad(p(b, k, 0.5), p(m, k, 0), p(m, k + 1, 0), p(b, k + 1, 0.5), COVER);
    }
  }
  for (const u of [0, long]) {
    const end = profile.map(([v, y]) => s.p(u, v, base + y - 0.5));
    for (let k = 0; k + 1 < end.length; k++) s.faces.quad(end[k]!, end[k + 1]!, s.p(u, profile[k + 1]![0], base - 0.1), s.p(u, profile[k]![0], base - 0.1), SHADE);
  }
}

/** The tower: three white floors with green shutters under a glazed one that stands out, and a lower wing beside it. */
function tower(s: Site, long: number, depth: number): void {
  const { lo, hi } = s.ground(0, long, 0, 2);
  const wide = 12.4;
  const [storey, room] = [3.1, 3.4];
  const top = hi + 3 * storey;
  s.box(wide / 2, depth / 2, lo - 1.5, [wide, depth, top - lo + 1.5], WHITE);
  for (let f = 0; f < 3; f++) {
    const y = hi + f * storey + 1;
    for (const u of [2.6, wide - 2.6]) {
      s.box(u, 0, y, [3.2, 0.14, 1.5], GLASS);
      s.box(u, -0.03, y + (f ? 0.9 : 0), [3.3, 0.14, f ? 0.7 : 1.6], GREEN);
    }
    // On the side that the photos show, three windows a floor.
    for (const v of [3, 8, 13]) s.box(0, v, y, [0.14, 2.4, 1.5], f % 2 ? GREEN : GLASS);
  }
  // A glass bay up the middle.
  s.box(wide / 2, -0.35, hi + storey + 0.4, [2.4, 1, 2 * storey - 0.7], GLASS);
  for (const y of [hi + storey + 0.2, hi + 2 * storey + 0.1, hi + 3 * storey - 0.4]) s.box(wide / 2, -0.4, y, [2.6, 1.1, 0.4], WHITE);
  // Race control.
  const deck = depth * 0.62;
  s.box(wide / 2, deck / 2 - 0.5, top, [wide + 1.8, deck + 1.4, 1.1], WHITE);
  s.box(wide / 2, deck / 2 - 0.4, top + 1.1, [wide + 1.3, deck + 0.9, room - 1.6], GLASS);
  for (let k = 0; k <= 8; k++) s.box(((wide + 1.3) * k) / 8 - 0.65, -0.88, top + 1.1, [0.1, 0.08, room - 1.6], WHITE);
  s.box(wide / 2, deck / 2 - 0.5, top + room - 0.5, [wide + 1.8, deck + 1.4, 1], WHITE, SHADE);
  for (const [u, v, up] of [[3, 5, 5.5], [8, 7, 7]] as const) s.box(u, v, top + room, [0.12, 0.12, up], STEEL);

  const wing = long - wide;
  const middle = wide + wing / 2;
  const low = hi + 2 * storey;
  s.box(middle, depth / 2, lo - 1.5, [wing, depth, low - lo + 1.5], WHITE, SHADE);
  for (let u = wide + 1.9; u < long - 1; u += 3.6) {
    s.box(u, 0, hi + storey + 0.5, [2.8, 0.14, 1.5], GLASS);
    s.box(u, -0.03, hi + storey + 1.3, [2.9, 0.14, 0.8], GREEN);
    s.box(u, 0, hi + 0.9, [2.2, 0.14, 1.4], GLASS);
  }
  // The terrace on it: a board along the front, and a white awning.
  s.box(middle, 0.1, low, [wing, 0.14, 1.4], WHITE);
  s.box(middle, 5, low + 2.6, [wing - 1, 7, 0.16], COVER);
  for (const u of [wide + 0.8, long - 0.8]) for (const v of [1.8, 8.2]) s.box(u, v, low, [0.12, 0.12, 2.6], STEEL);
  // The chequered board for the winners.
  const [w, h] = [2.6, 3.6];
  s.box(long - 0.6, -0.25, hi + storey, [w + 0.3, 0.16, h + 1.2], DARK);
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 7; j++)
      if ((i + j) % 2) s.box(long - 0.6 + ((i - 2) * w) / 5, -0.36, hi + storey + 0.1 + (j * h) / 7, [w / 5, 0.06, h / 7], WHITE);
  // The flag.
  const pole = hi + storey + 7;
  s.box(long + 1.3, 0.4, hi, [0.1, 0.1, pole - hi], STEEL);
  for (const [k, colour] of ['#2f8a4b', '#f3f3ee', '#c5352f'].entries()) s.box(long + 1.7 + k * 0.7, 0.4, pole - 1.5, [0.7, 0.06, 1.4], colour);
}

function hut(s: Site, long: number, depth: number): void {
  const { lo, hi } = s.ground(0, long, 0, depth);
  s.box(long / 2, depth / 2, lo - 1, [long, depth, hi - lo + 4], WHITE);
  s.hipRoof([-0.5, long + 0.5], [-0.5, depth + 0.5], hi + 3, 1.6, long * 0.3, '#a9473a');
  for (const u of [3, long - 3]) s.box(u, 0, hi + 0.9, [2, 0.12, 1.3], GREEN);
}

/** Over the lap and the pit lane beside a place: a blue-green lattice, or a white one with red panels. */
function bridge(track: Track, faces: FlatBuilder, [x, z]: Point, lattice: boolean): void {
  const { main, pit } = track.paths;
  const { s } = main.project(x, z);
  const barriers = barriersOf(track, runoff.width);
  const i = main.indexAt(s);
  const [px, pz] = main.pointAt(s);
  const lane = pit!.project(px, pz);
  const pitSide = Math.sign(main.project(...pit!.pointAt(lane.s)).lateral);
  const over = Math.max(pitSide > 0 ? barriers.right[i]! : barriers.left[i]!, lane.dist + pit!.halfAt(lane.s) + 2) + 1.4;
  const [left, right] = pitSide > 0 ? [barriers.left[i]! + 1.4, over] : [over, barriers.right[i]! + 1.4];
  const { tx, tz } = main.sample(s);
  const [fx, fz] = main.pointAt(s, -left);
  const site = new Site({ x: fx, z: fz, dirX: -tz, dirZ: tx }, faces, (a, b) => track.heightAt(a, b));
  const long = left + right;
  const deck = Math.max(...[-7, 0, 7, lane.dist * pitSide].map((off) => track.heightAt(...main.pointAt(s, off)))) + 6.3;
  const colour = lattice ? TEAL : WHITE;
  for (const u of [0, long]) for (const v of [-1.1, 1.1]) site.box(u, v, site.g(u, v) - 0.8, [0.45, 0.35, deck - site.g(u, v) + 0.8], lattice ? TEAL : STEEL);
  site.box(long / 2, 0, deck, [long + 1, 2.6, 0.35], lattice ? '#3d7776' : SHADE);
  if (!lattice) {
    const panels = Math.round(long / 3.4);
    for (let k = 0; k < panels; k++)
      for (const v of [-1.25, 1.25]) site.box(((k + 0.5) * long) / panels, v, deck + 0.35, [long / panels, 0.12, 1.5], k % 4 < 2 ? RED : WHITE);
  } else {
    const bays = Math.round(long / 2.4);
    for (const v of [-1.2, 1.2]) {
      site.box(long / 2, v, deck + 1.9, [long + 1, 0.16, 0.16], colour);
      for (let k = 0; k < bays; k++) {
        const [a, b] = [(k * long) / bays, ((k + 1) * long) / bays];
        site.beam([a, v, deck + (k % 2 ? 1.9 : 0.35)], [b, v, deck + (k % 2 ? 0.35 : 1.9)], 0.12, colour);
        site.box(a, v, deck + 0.35, [0.1, 0.1, 1.6], colour);
      }
    }
  }
  // Stairs down on the outside.
  const out = pitSide > 0 ? 0 : long;
  const way = pitSide > 0 ? -1 : 1;
  const foot = site.g(out + way * 8, 0);
  const steps = 8;
  for (let k = 0; k < steps; k++) {
    const y = deck + 0.3 - ((k + 1) / steps) * (deck + 0.3 - foot);
    site.box(out + way * (k + 0.5), 0, Math.max(foot - 0.5, y - 0.7), [1, 1.8, y - Math.max(foot - 0.5, y - 0.7)], colour);
  }
}

/** The big stand on the hillside: concrete rows under a roof that reaches far out and rises to the track, and rooms behind. */
function ennaStand(s: Site, people: V3[], rng: () => number): void {
  const { long, deep } = BIG_STAND;
  const { lo, hi } = s.ground(0, long, 0, 16);
  const [rows, row, rise] = [17, 0.95, 0.5];
  // The front row looks over the bushes and the road below it.
  const front = Math.max(lo + 3.2, hi - 3);
  const back = front + rows * rise;
  const seats = rows * row;
  s.box(long / 2, 0.1, lo - 1.5, [long, 0.3, front - lo + 2.4], SHADE);
  for (let t = 0; t < rows; t++) {
    const y = front + t * rise;
    s.box(long / 2, (t + 0.5) * row, y - rise - 0.1, [long, row, rise + 0.1], CONCRETE, SEATS[t % 2]!);
    for (let u = 0.7; u < long - 0.5; u += 0.72) if (u % 15 > 1.3 && rng() < 0.6) people.push(s.p(u, t * row + 0.5, y));
  }
  // The ends, down to the ground.
  for (const u of [0.15, long - 0.15]) {
    const under = Math.min(s.g(u, 0), s.g(u, seats)) - 1.5;
    s.faces.quad(s.p(u, 0, under), s.p(u, seats, under), s.p(u, seats, back), s.p(u, 0, front), CONCRETE);
  }
  // Behind the seats: dark openings between brown pillars, and the rooms.
  const wall = 5.6;
  const base = Math.min(back, s.ground(0, long, seats, deep).lo) - 1.5;
  s.box(long / 2, (seats + deep) / 2, base, [long, deep - seats, back + wall - base], OCHRE, SHADE);
  s.box(long / 2, seats - 0.05, back + 0.3, [long - 1, 0.12, wall - 1.4], DARK);
  for (let u = 1; u < long; u += 4) s.box(u, seats - 0.35, back, [0.7, 0.7, wall], BRICK);
  for (let u = 6; u < long - 4; u += 8) s.box(u, deep + 0.02, back + 1.6, [4.5, 0.12, 1.8], GLASS);
  // The roof is thin at its edge and thick over the pillars.
  const [v0, v1, v2] = [0.5, seats, seats + 6];
  const [edge, over] = [back + wall + 2.6, back + wall];
  const [a, b] = [-1.5, long + 1.5];
  const top = (v: number) => (v === v0 ? edge + 0.35 : over + 1.1);
  s.faces.quad(s.p(a, v0, edge), s.p(b, v0, edge), s.p(b, v1, over), s.p(a, v1, over), '#c3ab86');
  s.faces.quad(s.p(b, v0, top(v0)), s.p(a, v0, top(v0)), s.p(a, v1, top(v1)), s.p(b, v1, top(v1)), '#a7a08c');
  s.faces.quad(s.p(a, v0, edge), s.p(a, v0, top(v0)), s.p(b, v0, top(v0)), s.p(b, v0, edge), '#cfc6b2');
  for (const u of [a, b]) s.faces.quad(s.p(u, v0, edge), s.p(u, v1, over), s.p(u, v1, top(v1)), s.p(u, v0, top(v0)), '#cfc6b2');
  s.box(long / 2, (v1 + v2) / 2, over, [long + 3, v2 - v1, 1.1], '#a7a08c');
}

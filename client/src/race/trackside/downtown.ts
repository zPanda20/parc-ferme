/**
 * What people know Cleveland by, behind the airport: Key Tower, the Terminal Tower, the football stadium by the lake, the
 * Rock & Roll Hall of Fame with its glass pyramid, and the lake freighter William G. Mather. All other buildings are plain
 * blocks (city.ts). Outlines and places are from the map. The heights of the towers are the real ones, on the bluff
 * that downtown stands on, 20 m above the airport. The shapes are our own impression of them.
 */
import * as THREE from 'three';
import { FlatBuilder, Site, type V3 } from './build';
import { block as box, FRAME } from './burke';
import { block, middleOf, ringOf, shrunk, turned, type Ring } from './landmarks';

export type Skyline = Record<'key tower' | 'stadium' | 'rock hall', number[]>;

const BLUFF = 20;
const GRANITE = '#d9d2c8';
const STONE = '#cfc3ab';
const WHITE = '#efeee9';
const STEEL = '#aab4bb';
const GLASS = '#58788a';
const SEATS = '#c4662e';

/** One mesh, without shadows: the sun's reach only 90 m from the picture's subject. */
export function downtown(outlines: Skyline, sea: number): THREE.Mesh {
  const faces = new FlatBuilder();
  const site = new Site(FRAME, faces, () => 0);
  keyTower(faces, outlines['key tower']);
  terminalTower(site);
  stadium(faces, outlines.stadium);
  rockHall(site, sea);
  freighter(site, sea);
  const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }));
  mesh.name = 'Skyline';
  return mesh;
}

/** A ring drawn in from one height to another. */
function slope(faces: FlatBuilder, low: Ring, high: Ring, from: number, to: number, colour: string): void {
  low.forEach((p, i) => {
    const j = (i + 1) % low.length;
    const [q, r, s] = [low[j]!, high[j]!, high[i]!];
    faces.quad([p.x, from, p.y], [s.x, to, s.y], [r.x, to, r.y], [q.x, from, q.y], colour);
  });
}

/** Four corners as they stand on the ground of the airport's grid, which the city's streets here nearly follow. */
const square = (s: Site, u: number, v: number, half: number): Ring =>
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => new THREE.Vector2(...s.at(u + a! * half, v + b! * half)));

/** Rows of windows, as dark bands round a tower. */
function bands(faces: FlatBuilder, ring: Ring, from: number, to: number, step: number): void {
  for (let y = from; y + step * 0.45 < to; y += step) block(faces, shrunk(ring, -0.006), y, y + step * 0.42, GLASS, null);
}

/** 289 m with its spire: a shaft of pale granite that steps in, under a pyramid of steel. */
function keyTower(faces: FlatBuilder, outline: readonly number[]): void {
  const ring = ringOf(outline);
  const middle = middleOf(ring);
  block(faces, ring, -1, BLUFF + 173, GRANITE, '#c9c6bf');
  bands(faces, ring, BLUFF + 8, BLUFF + 170, 11);
  const upper = shrunk(ring, 0.16);
  block(faces, upper, BLUFF + 173, BLUFF + 205, GRANITE, '#c9c6bf');
  bands(faces, upper, BLUFF + 177, BLUFF + 203, 11);
  const crown = shrunk(ring, 0.27);
  block(faces, crown, BLUFF + 205, BLUFF + 224, GRANITE, null);
  slope(faces, crown, shrunk(ring, 0.97), BLUFF + 224, BLUFF + 271, STEEL);
  turned(faces, middle.x, middle.y, BLUFF, [[1.2, 268], [0.2, 289]], 6, STEEL);
}

/** 216 m, and 235 m with its flag pole: once the tallest outside New York. A slim shaft that steps in to a cone. */
function terminalTower(s: Site): void {
  const [u, v] = [-1067, 1410];
  const { faces } = s;
  for (const [half, from, to] of [[15, -1, 128], [12, 128, 156], [9, 156, 172]] as const) {
    const ring = square(s, u, v, half);
    block(faces, ring, from === -1 ? from : BLUFF + from, BLUFF + to, STONE, '#bdb29b');
    bands(faces, ring, BLUFF + Math.max(62, from + 3), BLUFF + to - 3, 9);
  }
  const [x, z] = s.at(u, v);
  turned(faces, x, z, BLUFF, [[8, 172], [8, 188], [6.6, 190], [6.6, 197], [0.8, 214], [0.25, 235]], 12, STONE);
}

/** A bowl with its open corners: stands to the long sides higher than those behind the ends. */
function stadium(faces: FlatBuilder, outline: readonly number[]): void {
  const ring = ringOf(outline);
  const middle = middleOf(ring);
  const far = Math.max(...ring.map((p) => p.distanceTo(middle)));
  const top = (p: THREE.Vector2) => 51 - 17 * Math.max(0, p.distanceTo(middle) / far - 0.62) / 0.38;
  const at = (p: THREE.Vector2, y: number): V3 => [p.x, y, p.y];
  const [rim, field] = [shrunk(ring, 0.05), shrunk(ring, 0.52)];
  ring.forEach((p, i) => {
    const j = (i + 1) % ring.length;
    const q = ring[j]!;
    faces.quad(at(p, -1), at(p, top(p)), at(q, top(q)), at(q, -1), WHITE);
    // A dark gap under the upper deck.
    const [a, b] = [p.clone().lerp(middle, -0.004), q.clone().lerp(middle, -0.004)];
    faces.quad(at(a, 13), at(a, 19), at(b, 19), at(b, 13), GLASS);
    faces.quad(at(p, top(p)), at(rim[i]!, top(p)), at(rim[j]!, top(q)), at(q, top(q)), STEEL);
    faces.quad(at(rim[i]!, top(p)), at(field[i]!, 3), at(field[j]!, 3), at(rim[j]!, top(q)), SEATS);
  });
  block(faces, field, 2, 3, '#4f8045', '#4f8045');
}

/** A white tower by the water, a round hall beside it, and the glass that leans against the tower from the square in front. */
function rockHall(s: Site, sea: number): void {
  const { faces } = s;
  box(s, [-616, -536, 346, 426], sea - 1, 4.5, WHITE, '#cfccc4');
  box(s, [-590, -564, 344, 366], 4.5, 49, WHITE);
  // Two halves, a narrow gap between them.
  for (const [a, b, peak] of [[-611, -579, -581], [-575, -543, -573]] as const) {
    const [top, front0, front1, back0, back1] = [s.p(peak, 366, 38), s.p(a, 424, 4.5), s.p(b, 424, 4.5), s.p(a, 366, 4.5), s.p(b, 366, 4.5)];
    faces.tri(front0, front1, top, GLASS);
    faces.tri(back0, front0, top, '#6b8b9c');
    faces.tri(front1, back1, top, '#4a6878');
  }
  const [x, z] = s.at(-606, 352);
  turned(faces, x, z, 0, [[1.8, sea - 1], [1.8, 12], [10, 12], [10, 24], [0, 24.5]], 12, WHITE);
  box(s, [-556, -532, 350, 364], 4.5, 22, WHITE);
}

/** 188 m long, a museum since 1991: a red-brown hull with the pilot house on the bow and the cabins and funnel at the stern. */
function freighter(s: Site, sea: number): void {
  // Moored along a pier, the bow to the north.
  const [u, bow, stern] = [-711.5, 91, 279];
  const p = (along: number, side: number, up: number): V3 => s.p(u + side, along, sea + up);
  const RIBS = [[bow, 0.4], [bow + 8, 6.5], [bow + 20, 9.2], [stern - 14, 9.2], [stern - 4, 6.5], [stern, 3.5]] as const;
  RIBS.slice(1).forEach(([a, w], i) => {
    const [b, h] = RIBS[i]!;
    for (const side of [-1, 1]) s.faces.quad(p(b, side * h, -0.5), p(a, side * w, -0.5), p(a, side * w, 7.5), p(b, side * h, 7.5), '#6e2f28');
    s.faces.quad(p(b, -h, 7.5), p(a, -w, 7.5), p(a, w, 7.5), p(b, h, 7.5), '#8d5a4c');
  });
  s.faces.quad(p(stern, -3.5, -0.5), p(stern, 3.5, -0.5), p(stern, 3.5, 7.5), p(stern, -3.5, 7.5), '#6e2f28');
  const house = (from: number, to: number, half: number, low: number, high: number, colour = WHITE) => box(s, [u - half, u + half, from, to], sea + low, sea + high, colour, colour);
  house(bow + 9, bow + 23, 7, 7.5, 12.5);
  house(bow + 11, bow + 19, 5, 12.5, 16);
  house(bow + 10.9, bow + 19.1, 5.1, 13.6, 15, GLASS);
  house(stern - 30, stern - 7, 7.5, 7.5, 11.5);
  const [x, z] = s.at(u, stern - 20);
  turned(s.faces, x, z, sea, [[2.6, 11.5], [2.4, 21]], 10, '#23262a');
  for (let v = bow + 32; v < stern - 36; v += 9) house(v, v + 5, 6, 7.5, 8.3, '#a8715f');
}

/**
 * What makes the district around the circuit São Paulo's Anhembi: the exhibition hall under its great flat roof, the
 * round auditorium, the Tietê and the Tamanduateí, and the paint beside the corners. Outlines are the map's, heights the
 * city's laser survey of 2017. The stands of the Sambadrome are in sambadrome.ts.
 */
import type { Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { layer } from './airfield';
import { FlatBuilder, type V3 } from './build';
import type { Paints } from './city';
import { block, ringOf, turned, type HeightAt } from './landmarks';
import { runOffPaint } from './runOffPaint';

/** Outlines, as x, z of each corner. */
export type AnhembiOutlines = Record<'pavilion', number[]>;

const pair = (a: string, b: string) => [new THREE.Color(a), new THREE.Color(b)] as const;
/** The ground: concrete, and grass on the airfield and in the parks. Nothing is sand. */
export const ANHEMBI = {
  plain: '#8d9284',
  covers: [pair('#a7a59d', '#afada5'), pair('#6c8a45', '#7c954f'), pair('#a7a59d', '#afada5')],
};

/** Towers of white, cream and pale grey, some of brick or blue tiles, over low houses with roofs of clay and grey sheets. */
export const SAMPA: Paints = {
  walls: ['#e4dfd3', '#d6d2c8', '#dcd0ba', '#cfd3d2', '#d9c3a8', '#c7bfb2', '#e8e4db'],
  tall: ['#eceae4', '#e2ddd0', '#d3d6d6', '#cfc5b4', '#b9c1c6', '#e6dccb', '#c49a80', '#a9b9c4'],
  roofs: ['#a9a69d', '#b5b2a9', '#989791', '#bdb9ae'],
  tiles: ['#b0694c', '#a3a099', '#bb7756', '#8f8d88', '#9d5f47'],
  houses: 9,
  shops: ['#8f9a9d', '#a89a86', '#7f8a8c'],
  windows: [3.6, 1.7],
  block: 1000,
};

const WHITE = '#eceeed';
const RIB = '#cfd3d3';
const GLASS = '#5b7280';
const WATER = '#6d7f78';
const RED = '#d2352b';
const ORANGE = '#ee7a2c';

/** The round auditorium of the Palácio das Convenções, on its deck. */
const AUDITORIUM = { x: 555, z: -40.7, r: 32, high: 14 };

/** The exhibition hall: 240 by 225 m of roof on a steel grid, 21 m up. */
function pavilion(faces: FlatBuilder, outline: readonly number[], heightAt: HeightAt): void {
  const [HIGH, EDGE, CELLS] = [19.5, 2.6, 12];
  const ring = ringOf(outline);
  const grounds = ring.map(({ x, y }) => heightAt(x, y));
  const [low, base] = [Math.min(...grounds) - 1, Math.max(...grounds)];
  block(faces, ring, low, base + HIGH - EDGE, RIB, null);
  block(faces, ring, base + HIGH - EDGE, base + HIGH, WHITE, '#d4d6d4');
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]!;
    const long = p.distanceTo(q);
    const [wx, wz] = [(q.x - p.x) / long, (q.y - p.y) / long];
    const at = (u: number, y: number): V3 => [p.x + wx * u + wz * 0.12, base + y, p.y + wz * u - wx * 0.12];
    const bays = Math.round(long / 15);
    for (let k = 0; k < bays; k++) {
      const [a, b] = [((k + 0.12) * long) / bays, ((k + 0.88) * long) / bays];
      faces.quad(at(a, 11), at(a, 15), at(b, 15), at(b, 11), GLASS);
      if (k % 3 === 1) faces.quad(at(a, 0), at(a, 5), at(b, 5), at(b, 0), GLASS);
    }
  });
  // Domed lights in the roof, one in each square of the grid.
  const [a, b, , d] = ring as [THREE.Vector2, THREE.Vector2, THREE.Vector2, THREE.Vector2];
  const top = (u: number, v: number, y: number): V3 => [a.x + (b.x - a.x) * u + (d.x - a.x) * v, base + HIGH + y, a.y + (b.y - a.y) * u + (d.y - a.y) * v];
  for (let i = 1; i < CELLS; i++)
    for (let j = 1; j < CELLS; j++) {
      const [u, v, r] = [i / CELLS, j / CELLS, 0.2 / CELLS];
      const corners = [top(u - r, v - r, 0.05), top(u + r, v - r, 0.05), top(u + r, v + r, 0.05), top(u - r, v + r, 0.05)];
      corners.forEach((c, k) => faces.tri(c, top(u, v, 1.6), corners[(k + 1) % 4]!, k % 2 ? '#f3f5f4' : '#e2e7e8'));
    }
}

/** The rivers lie in their beds, at one level (m, as heights of the track are). Bridges go over them. */
export const RIVER_LEVEL = -4.4;

function river(rings: readonly number[][]): THREE.Mesh {
  const faces = new FlatBuilder();
  for (const flat of rings) {
    const ring = ringOf(flat);
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(ring, [])) {
      const at = (n: number): V3 => [ring[n]!.x, RIVER_LEVEL, ring[n]!.y];
      faces.tri(at(i!), at(k!), at(j!), WATER);
    }
  }
  const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide }));
  mesh.name = 'River';
  mesh.receiveShadow = true;
  return mesh;
}

/** After Luke's photos: white all the way to the walls where the run-off is wide, with big red words or orange and red stripes. */
function besideCorners(track: Track): THREE.Mesh[] {
  const [paint, words] = [new FlatBuilder(), new FlatBuilder()];
  const { band, depth, word, where, outside } = runOffPaint(track, paint, words);
  for (const n of [1, 7, 11]) {
    const s = where(n);
    const side = outside(s);
    const edge = (at: number) => depth(at, side) - 0.5;
    band(s - 48, s + 48, side, 1.3, edge, WHITE);
    if (n === 11) for (let k = 0; k < 4; k++) band(s - 42, s + 30, side, 2.4 + k * 2.4, (at) => Math.min(3.5 + k * 2.4, edge(at)), k % 2 ? RED : ORANGE);
    else {
      word('SAMPA', s - 6, side, 2.6, 3, RED);
      band(s - 48, s + 48, side, 0.6, (at) => Math.min(1.3, edge(at)), ORANGE);
    }
  }
  return [layer(paint, 'Paint', 2), layer(words, 'Markings', 5)];
}

/** What is solid first, then the river and the paint. */
export function saoPaulo(track: Track, outlines: AnhembiOutlines, rivers: readonly number[][], heightAt: HeightAt): [solid: THREE.Mesh, ...rest: THREE.Mesh[]] {
  const faces = new FlatBuilder();
  pavilion(faces, outlines.pavilion, heightAt);
  const { x, z, r, high } = AUDITORIUM;
  turned(faces, x, z, heightAt(x, z), [[r, 0], [r, 5], [r * 0.93, 6.6], [r * 0.7, 9.8], [r * 0.42, 12.4], [r * 0.15, high], [0, high]], 28, WHITE);
  const solid = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, shadowSide: THREE.BackSide }));
  solid.name = 'Landmarks';
  solid.castShadow = solid.receiveShadow = true;
  return [solid, river(rivers), ...besideCorners(track)];
}

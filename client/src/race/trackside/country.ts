/**
 * The real country around a circuit, from tracks/country/ (made from the map by tracks/source/country.py): its woods,
 * houses with tiled roofs, and a river. Trees keep their places on the map; houses are plain blocks of the right size.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import enna from '../../../../tracks/country/enna-pergusa.json';
import imola from '../../../../tracks/country/imola.json';
import { FlatBuilder, hash2, Site, type Frame, type V3 } from './build';
import type { Palette } from './looks';
import type { Room } from './room';
import type { Tree } from './trees';

type HeightAt = (x: number, z: number) => number;

interface CountryMap {
  river?: { width: number; line: number[][] };
  /** Middle, length, depth, and the angle its length runs at. */
  houses: number[][];
  /** x, z of each. */
  trees: number[];
  /** The real roads outside the lap: width, then x, z of each point. */
  roads?: number[][];
}

interface HillGrid {
  /** Side of a square (m). */
  size: number;
  heights: number[];
}

/** The country around a lake, with the hills it lies between: see ../basin.ts. */
export interface BasinMap extends CountryMap {
  lake: {
    /** Height of the water, like all heights from the start line (m). */
    level: number;
    /** x, z of each corner of the water's edge. */
    outline: number[];
    /** How high the land is `bank` metres outside each corner. */
    bank: number;
    edge: number[];
  };
  middle: [x: number, z: number];
  /** Heights (dm) in rows of squares about the middle, from the north-west. Every grid reaches further than the one before. */
  hills: [HillGrid, ...HillGrid[]];
  /** A letter for what covers each corner of the finest squares. */
  cover: string[];
  /** x, z of each clump. */
  reeds: number[];
}

const BASINS: Record<string, BasinMap> = { 'enna-pergusa': enna as unknown as BasinMap };
const MAPS: Record<string, CountryMap> = { imola, ...BASINS };

export const basinOf = (id: string): BasinMap | undefined => BASINS[id];

const WALLS = ['#ecdcb9', '#e6cda0', '#f0e8d8', '#dfb995', '#e9d7c6'];
const TILES = ['#b0634a', '#a8583f', '#bb7256'];
const WATER = '#7f9a86';
const ASPHALT = '#8b8a85';
/** Flat things are drawn in pieces this long (m), this far above the ground around them. */
const PIECE = 7;
const LIFT = 0.3;
/** Trees keep this far from every road (m). By a lake they stand close beside it, or they would be in the reeds. */
const CLEARING = 22;
const CLEARING_BY_LAKE = 11;

export function buildHouses(id: string, room: Room, siteOf: (frame: Frame) => { site: Site }): void {
  for (const [x, z, long, deep, way] of (MAPS[id]?.houses ?? []) as [number, number, number, number, number][]) {
    const [dirX, dirZ] = [Math.cos(way), Math.sin(way)];
    const frame = { x: x - (dirX * long) / 2 + (dirZ * deep) / 2, z: z - (dirZ * long) / 2 - (dirX * deep) / 2, dirX, dirZ };
    if (!room.fits(frame, long, deep, 1)) continue;
    room.takeRect(frame, long, deep, 1);
    const { site } = siteOf(frame);
    const { lo, hi } = site.ground(0, long, 0, deep);
    const luck = hash2(Math.round(x), Math.round(z));
    const eaves = hi + (luck > 0.25 ? 6.2 : 3.4);
    site.box(long / 2, deep / 2, lo - 0.5, [long, deep, eaves - lo + 0.5], WALLS[Math.floor(luck * 97) % WALLS.length]!);
    site.hipRoof([-0.6, long + 0.6], [-0.6, deep + 0.6], eaves, Math.min(2.6, deep * 0.2), Math.max(0, long - deep * 0.8), TILES[Math.floor(luck * 61) % TILES.length]!);
  }
}

export function treesOf(id: string, room: Room, { round }: Palette): Tree[] {
  const { trees = [] } = MAPS[id] ?? {};
  const clearing = basinOf(id) ? CLEARING_BY_LAKE : CLEARING;
  const out: Tree[] = [];
  for (let i = 0; i < trees.length; i += 2) {
    const [x, z] = [trees[i]!, trees[i + 1]!];
    if (room.fromRoad(x, z, clearing) < clearing || !room.free(x, z, 2.5)) continue;
    out.push({ x, z, size: 0.95 + hash2(i, 3) * 0.75, round: hash2(i, 4) < round });
  }
  return out;
}

/** The river. */
export function buildRiver(id: string, heightAt: HeightAt): THREE.Mesh[] {
  const river = MAPS[id]?.river;
  if (!river) return [];
  const mesh = laid(river.line.map(([x, z]) => [x!, z!]), river.width, WATER, heightAt, 0.45);
  mesh.name = 'River';
  return [mesh];
}

/** The roads outside the lap, wherever nothing else is in the way. */
export function buildRoads(id: string, room: Room, heightAt: HeightAt): THREE.Mesh[] {
  const pieces: THREE.Mesh[] = [];
  for (const [wide, ...flat] of MAPS[id]?.roads ?? []) {
    const corners = Array.from({ length: flat.length / 2 }, (_, i): [number, number] => [flat[i * 2]!, flat[i * 2 + 1]!]);
    let line: [number, number][] = [];
    const end = () => {
      if (line.length > 3) {
        pieces.push(paving(line, wide!, heightAt));
        keepClear(room, line, wide!);
      }
      line = [];
    };
    corners.slice(1).forEach(([x1, z1], i) => {
      const [x0, z0] = corners[i]!;
      const steps = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 8);
      for (let k = i ? 1 : 0; k <= steps; k++) {
        const [x, z] = [x0 + ((x1 - x0) * k) / steps, z0 + ((z1 - z0) * k) / steps];
        if (room.free(x, z, wide! / 2 + 1)) line.push([x, z]);
        else end();
      }
    });
    end();
  }
  if (pieces.length === 0) return [];
  const [first] = pieces;
  const joined = mergeGeometries(pieces.map(({ geometry }) => geometry));
  const mesh = new THREE.Mesh(joined, first!.material);
  mesh.name = 'Roads';
  mesh.receiveShadow = true;
  return [mesh];
}

/** Keeps trees and houses off a strip along a line. */
export function keepClear(room: Room, line: readonly [x: number, z: number][], wide: number): void {
  line.slice(1).forEach(([x1, z1], i) => {
    const [x0, z0] = line[i]!;
    const steps = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / (wide / 3));
    for (let k = 0; k <= steps; k++) room.take(x0 + ((x1 - x0) * k) / steps, z0 + ((z1 - z0) * k) / steps, wide / 2 + 1);
  });
}

export const keepRiverClear = (id: string, room: Room): void => {
  const river = MAPS[id]?.river;
  if (river) keepClear(room, river.line as [number, number][], river.width);
};

/** Paving `wide` metres wide along a line. */
export const paving = (line: readonly [x: number, z: number][], wide: number, heightAt: HeightAt): THREE.Mesh =>
  laid(line, wide, ASPHALT, heightAt, 1);

/** A flat strip that follows the ground, a little above the highest of it nearby. */
function laid(line: readonly [x: number, z: number][], wide: number, colour: string, heightAt: HeightAt, roughness: number): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(line.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const steps = Math.ceil(curve.getLength() / PIECE);
  const lanes = Math.ceil(wide / PIECE);
  const faces = new FlatBuilder();
  const top = (x: number, z: number) =>
    LIFT + Math.max(heightAt(x, z), ...[[-5, 0], [5, 0], [0, -5], [0, 5]].map(([a, b]) => heightAt(x + a!, z + b!)));
  const rows = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const [p, way] = [curve.getPointAt(t), curve.getTangentAt(t)];
    return Array.from({ length: lanes + 1 }, (_, k): V3 => {
      const off = wide * (k / lanes - 0.5);
      const [x, z] = [p.x - way.z * off, p.z + way.x * off];
      return [x, top(x, z), z];
    });
  });
  for (let i = 0; i < steps; i++)
    for (let k = 0; k < lanes; k++) faces.quad(rows[i]![k + 1]!, rows[i + 1]![k + 1]!, rows[i + 1]![k]!, rows[i]![k]!, colour);
  const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness, side: THREE.DoubleSide }));
  mesh.receiveShadow = true;
  return mesh;
}

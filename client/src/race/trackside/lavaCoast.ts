/**
 * What stands on Lava Coast besides the land itself (tracks/land/lava-coast.json, made by tracks/source/lava.py): the
 * lighthouse outside the first corner, the mole that shelters the harbour, and a stream of lava that runs down to the
 * sea west of the Chute. All invented, like the circuit.
 */
import type { Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import land from '../../../../tracks/land/lava-coast.json';
import { FlatBuilder, hash2, type V3 } from './build';

export const LAVA_COAST = 'lava-coast';

/** Places are metres east and north on the circuit's drawing, as in lava.py. */
type Place = readonly [east: number, north: number];
const LIGHTHOUSE: Place = [806, -596];
const TOWER = { high: 31, foot: 4.6, top: 3.1, sides: 10 };
const MOLE: readonly Place[] = [[-818, -612], [-860, -690], [-880, -770], [-850, -840]];
const STREAM: readonly Place[] = [[-770, 470], [-790, 330], [-835, 180], [-870, 30], [-850, -130], [-865, -300], [-905, -450], [-930, -560], [-945, -650]];
const WHITE = '#e9e6dc';
const RED = '#c8402c';
const CONCRETE = ['#8e8a80', '#99958b'];
const MOLTEN = ['#ff5a12', '#ff8a1e', '#ffc24a'];
const CRUST = '#1b1817';

export function buildLavaCoast(track: Track): { meshes: THREE.Mesh[]; solids: Solid[] } | null {
  if (track.def.id !== LAVA_COAST) return null;
  const [east, north] = land.origin as [number, number];
  const sea = land.sea;
  const at = ([e, n]: Place, up = 0): V3 => [e - east, Math.max(track.heightAt(e - east, north - n), sea) + up, north - n];

  const solid = new FlatBuilder();
  const glow = new FlatBuilder();

  // The lighthouse: a white tower with red bands that narrows upwards, a gallery, a lantern and a cap.
  const [lx, ly, lz] = at(LIGHTHOUSE);
  const ring = (y: number, r: number): V3[] => Array.from({ length: TOWER.sides }, (_, k) => {
    const a = (k / TOWER.sides) * Math.PI * 2;
    return [lx + Math.cos(a) * r, ly + y, lz + Math.sin(a) * r];
  });
  const drum = (b: FlatBuilder, y0: number, r0: number, y1: number, r1: number, colour: string) => {
    const [low, high] = [ring(y0, r0), ring(y1, r1)];
    for (let k = 0; k < TOWER.sides; k++) {
      const j = (k + 1) % TOWER.sides;
      b.quad(low[k]!, high[k]!, high[j]!, low[j]!, colour);
    }
  };
  const radius = (y: number) => TOWER.foot + ((TOWER.top - TOWER.foot) * y) / TOWER.high;
  const bands = 5;
  for (let k = 0; k < bands; k++) {
    const [y0, y1] = [(k / bands) * TOWER.high, ((k + 1) / bands) * TOWER.high];
    drum(solid, y0 - (k ? 0 : 3), radius(y0), y1, radius(y1), k % 2 ? RED : WHITE);
  }
  drum(solid, TOWER.high, TOWER.top + 1.3, TOWER.high + 0.5, TOWER.top + 1.3, CRUST);
  const gallery = ring(TOWER.high + 0.5, TOWER.top + 1.3);
  for (let k = 1; k + 1 < TOWER.sides; k++) solid.tri(gallery[0]!, gallery[k + 1]!, gallery[k]!, '#55504b');
  drum(glow, TOWER.high + 0.5, TOWER.top - 0.9, TOWER.high + 4, TOWER.top - 0.9, '#fff3c4');
  drum(solid, TOWER.high + 4, TOWER.top - 0.4, TOWER.high + 6.6, 0.15, RED);
  // The keeper's house at its foot.
  solid.box([lx + 9, ly - 2, lz + 3], 0.5, [9, 6.5, 6.5], WHITE, RED);

  // The mole: blocks of concrete out into the sea, with a small light at its end.
  for (let k = 0; k + 1 < MOLE.length; k++) {
    const [a, b] = [MOLE[k]!, MOLE[k + 1]!];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const pieces = Math.ceil(long / 12);
    for (let p = 0; p < pieces; p++) {
      const t = (p + 0.5) / pieces;
      const [e, n] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const high = 3.2 + hash2(k * 31 + p, 5) * 0.9;
      solid.box([e - east, sea - 4, north - n], Math.atan2(b[0] - a[0], -(b[1] - a[1])) + Math.PI / 2, [long / pieces + 0.4, high + 4, 9], CONCRETE[p % 2]!);
    }
  }
  const [ex, , ez] = at(MOLE[MOLE.length - 1]!);
  solid.box([ex, sea, ez], 0, [1.6, 9, 1.6], RED, WHITE);
  glow.box([ex, sea + 9, ez], 0, [1.1, 1.1, 1.1], '#7dffb0');

  // The stream: molten rock between dark levees, brightest in the middle, in pieces that follow the ground.
  const pts: Place[] = [];
  for (let k = 0; k + 1 < STREAM.length; k++) {
    const [a, b] = [STREAM[k]!, STREAM[k + 1]!];
    const pieces = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 14);
    for (let p = 0; p < pieces; p++) pts.push([a[0] + ((b[0] - a[0]) * p) / pieces, a[1] + ((b[1] - a[1]) * p) / pieces]);
  }
  pts.push(STREAM[STREAM.length - 1]!);
  const across = (k: number): [number, number] => {
    const [a, b] = [pts[Math.max(0, k - 1)]!, pts[Math.min(pts.length - 1, k + 1)]!];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
  };
  const wide = (k: number) => 5 + 3.5 * hash2(k, 11) + (k / pts.length) * 5;
  const beside = (k: number, lateral: number, up: number): V3 => {
    const [nx, nn] = across(k);
    return at([pts[k]![0] + nx * lateral, pts[k]![1] + nn * lateral], up);
  };
  for (let k = 0; k + 1 < pts.length; k++) {
    const [w0, w1] = [wide(k), wide(k + 1)];
    for (const side of [-1, 1]) {
      // A levee of cooled crust, then the glowing edge, then the bright middle.
      solid.quad(beside(k, side * (w0 + 5), 0.2), beside(k + 1, side * (w1 + 5), 0.2), beside(k + 1, side * w1, 1.5), beside(k, side * w0, 1.5), CRUST);
      solid.quad(beside(k, side * w0, 1.5), beside(k + 1, side * w1, 1.5), beside(k + 1, side * (w1 + 5), 0.2), beside(k, side * (w0 + 5), 0.2), CRUST);
      const [a, b, c, d] = [beside(k, side * w0, 1.1), beside(k + 1, side * w1, 1.1), beside(k + 1, side * w1 * 0.4, 1.1), beside(k, side * w0 * 0.4, 1.1)];
      const edge = MOLTEN[hash2(k, side + 3) > 0.7 ? 1 : 0]!;
      if (side > 0) glow.quad(d, c, b, a, edge);
      else glow.quad(a, b, c, d, edge);
    }
    glow.quad(beside(k, -w0 * 0.4, 1.1), beside(k + 1, -w1 * 0.4, 1.1), beside(k + 1, w1 * 0.4, 1.1), beside(k, w0 * 0.4, 1.1), MOLTEN[hash2(k, 9) > 0.5 ? 2 : 1]!);
  }

  // Inside the lava tube: cracks in the rock that still glow, low on both walls.
  const { main } = track.paths;
  const [from, to] = land.tunnel as [number, number];
  for (let s = from + 30; s < to - 30; s += 8) {
    for (const side of [-1, 1]) {
      const reach = main.halfAt(s) + 4.4;
      const [a, b] = [main.pointAt(s, side * reach), main.pointAt(s + 5 + 7 * hash2(Math.round(s), side + 2), side * reach)];
      const y = track.heightOn('main', s, ...main.pointAt(s, 0)) + 1.2 + 2.6 * hash2(Math.round(s), side + 7);
      glow.quad([a[0], y, a[1]], [b[0], y + 0.5, b[1]], [b[0], y + 0.9, b[1]], [a[0], y + 0.3, a[1]], MOLTEN[Math.floor(hash2(Math.round(s), 4) * 3)]!);
      glow.quad([a[0], y + 0.3, a[1]], [b[0], y + 0.9, b[1]], [b[0], y + 0.5, b[1]], [a[0], y, a[1]], MOLTEN[1]!);
    }
  }

  const built = new THREE.Mesh(solid.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }));
  built.name = 'LavaCoast';
  built.castShadow = true;
  built.receiveShadow = true;
  const lit = new THREE.Mesh(glow.build(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }));
  lit.name = 'LavaCoastGlow';
  return { meshes: [built, lit], solids: [{ positions: built.geometry.attributes.position!.array, index: null }] };
}

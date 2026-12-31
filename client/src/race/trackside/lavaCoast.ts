/**
 * What stands on Lava Coast besides the land itself (tracks/land/lava-coast.json, made by tracks/source/lava.py): the
 * lighthouse outside the first corner, the mole that shelters the harbour, and a stream of lava that runs down to the
 * sea west of the Chute. All invented, like the circuit.
 *
 * Luke asked for Cabo Verde as the inspiration for what else stands there: a town of flat-roofed houses in bright
 * colours with a white church, round houses of lava stone and vines in hollows as in Chã das Caldeiras on Fogo, painted
 * fishing boats, acacias bent by the trade wind, palms, and the country's flag.
 */
import type { Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import land from '../../../../tracks/land/lava-coast.json';
import { palm } from './around';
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
/** House paint as on Santiago and São Vicente, and the paint of the fishing boats. */
const PAINT = ['#f2c230', '#3f8fd0', '#e8734a', '#f3ead8', '#58b08a', '#e79ab0', '#f0a23a', '#7fc4d8', '#d9534f'];
const TRIM = '#f6f3ea';
const BASALT = ['#3a3531', '#463f3a'];
/** Each town: its middle, how far it reaches, and how many houses. */
const TOWNS: readonly (readonly [Place, number, number])[] = [[[470, -395], 150, 70], [[-250, -330], 120, 34], [[110, 30], 90, 22]];
const CHURCH: Place = [520, -410];
/** Chã das Caldeiras: round houses of lava stone, and vines in hollows, on the ash below the crater. */
const CALDEIRAS: readonly (readonly [Place, number, number])[] = [[[-150, 440], 110, 16], [[330, 110], 90, 10]];
const VINES: readonly (readonly [Place, number])[] = [[[-90, 520], 120], [[60, 420], 110], [[420, 120], 100], [[-360, 60], 110], [[200, -120], 90]];
const BOATS: readonly Place[] = [[-600, -672], [-520, -668], [-380, -676], [-200, -680], [0, -674], [330, -672], [500, -676], [640, -668], [-760, -700], [-700, -735], [-640, -690], [-560, -720], [-480, -700], [150, -705], [260, -730], [420, -700], [560, -725], [700, -690], [-930, -720], [880, -640]];
const FLAGS: readonly Place[] = [[-300, -592], [-150, -592], [0, -592], [150, -592], [-742, -610], [-560, -588], [-440, -590], [330, -590], [450, -590], [570, -592], [806, -575], [505, -395]];
const FLAG = { blue: '#003893', white: '#f6f3ea', red: '#cf2027', gold: '#f7d116' };
/** Houses, trees and vines keep this far from any road (m): beyond the barriers and the stands. */
const CLEAR = 52;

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

  const free = (x: number, z: number, margin = CLEAR) => track.roadDistance(x, z) > margin && track.heightAt(x, z) > sea + 1.2;
  const spot = ([e, n]: Place, reach: number, k: number, salt: number): [number, number] => {
    const [a, r] = [hash2(k, salt) * Math.PI * 2, Math.sqrt(hash2(k, salt + 1)) * reach];
    return [e - east + Math.cos(a) * r, north - n + Math.sin(a) * r];
  };

  // The towns: flat-roofed houses of one or two floors, each its own colour, with white round the door and windows.
  TOWNS.forEach(([middle, reach, count], t) => {
    for (let k = 0; k < count; k++) {
      const [x, z] = spot(middle, reach, k, t * 10 + 31);
      if (!free(x, z)) continue;
      const yaw = Math.round(hash2(k, t + 40) * 4) * 0.4;
      const [w, d] = [6 + hash2(k, 41) * 4, 6 + hash2(k, 42) * 3];
      const high = hash2(k, 43) > 0.55 ? 6.2 : 3.4;
      const y = track.heightAt(x, z) - 1.5;
      const colour = PAINT[Math.floor(hash2(k, t + 44) * PAINT.length)]!;
      solid.box([x, y, z], yaw, [w, high + 1.5, d], colour, '#b9b2a4');
      // A parapet round the roof, and the door and windows as white panels just off the wall.
      solid.box([x, y + high + 1.5, z], yaw, [w + 0.3, 0.45, d + 0.3], TRIM, '#b9b2a4');
      const [c, sn] = [Math.cos(yaw), Math.sin(yaw)];
      for (const [lx, up, wide, tall] of [[0, 1.5, 1.3, 2.3], [-w / 4, 2.6, 1.1, 1.2], [w / 4, 2.6, 1.1, 1.2], ...(high > 4 ? [[-w / 4, 5.4, 1.1, 1.3], [w / 4, 5.4, 1.1, 1.3]] : [])] as number[][])
        for (const side of [-1, 1]) solid.box([x + lx! * c + side * (d / 2 + 0.02) * sn, y + up!, z - lx! * sn + side * (d / 2 + 0.02) * c], yaw, [wide!, tall!, 0.12], lx === 0 && side > 0 ? '#3b6ea8' : TRIM);
    }
  });
  // The church: white with blue edges, a gable and a small bell tower.
  {
    const [x, y, z] = at(CHURCH);
    if (free(x, z, 30)) {
      solid.box([x, y - 1.5, z], 0.4, [9, 9, 18], TRIM, '#c7694a');
      solid.box([x + Math.sin(0.4) * 10.5, y - 1.5, z + Math.cos(0.4) * 10.5], 0.4, [5, 15, 4], TRIM, '#3b6ea8');
      solid.box([x + Math.sin(0.4) * 10.5, y + 13.5, z + Math.cos(0.4) * 10.5], 0.4, [5.4, 0.6, 4.4], '#3b6ea8');
      solid.box([x + Math.sin(0.4) * 10.5, y + 14.1, z + Math.cos(0.4) * 10.5], 0.4, [0.3, 2.6, 0.3], '#3b6ea8');
      solid.box([x + Math.sin(0.4) * 10.5, y + 15.6, z + Math.cos(0.4) * 10.5], 0.4, [1.6, 0.3, 0.3], '#3b6ea8');
    }
  }

  // Chã das Caldeiras: round houses of black lava stone under a cone of a roof, with a painted door.
  const cone = (x: number, y: number, z: number, r: number, wall: number, roof: number, k: number) => {
    const sides = 8;
    for (let i = 0; i < sides; i++) {
      const [a, b] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
      const p = (ang: number, rad: number, up: number): V3 => [x + Math.cos(ang) * rad, y + up, z + Math.sin(ang) * rad];
      solid.quad(p(a, r, -1), p(a, r, wall), p(b, r, wall), p(b, r, -1), i === k % sides ? PAINT[k % PAINT.length]! : BASALT[i % 2]!);
      solid.tri(p(a, r + 0.4, wall), [x, y + wall + roof, z], p(b, r + 0.4, wall), i % 2 ? '#8d7a55' : '#9a8760');
    }
  };
  CALDEIRAS.forEach(([middle, reach, count], t) => {
    for (let k = 0; k < count; k++) {
      const [x, z] = spot(middle, reach, k, t * 10 + 61);
      if (free(x, z)) cone(x, track.heightAt(x, z), z, 2.6 + hash2(k, 63) * 1.2, 2.4, 2.2, k);
    }
  });
  // Vines in hollows: a low ring of lava stones with a green bush in it, in loose rows.
  VINES.forEach(([[e, n], reach], t) => {
    for (let i = -reach; i <= reach; i += 12)
      for (let j = -reach; j <= reach; j += 12) {
        if (i * i + j * j > reach * reach || hash2(i + t * 7, j) < 0.3) continue;
        const [x, z] = [e - east + i + hash2(i, j + t) * 3, north - n + j + hash2(j, i + t) * 3];
        if (!free(x, z, 40)) continue;
        const y = track.heightAt(x, z);
        solid.box([x, y - 0.4, z], hash2(i, j) * 3, [3.4, 0.9, 3.4], BASALT[(i + j) & 1 ? 0 : 1]!);
        solid.box([x, y - 0.2, z], hash2(j, i) * 3, [2.2, 1.3, 2.2], hash2(i, j + 5) > 0.5 ? '#5f8a3a' : '#4d7a34', '#6f9a44');
      }
  });

  // Trees: palms in the towns and at the harbour, and acacias with a flat crown that leans with the trade wind.
  const heightAt = (x: number, z: number) => track.heightAt(x, z);
  let planted = 0;
  for (const [middle, reach] of [...TOWNS, [[806, -560], 60], [[-700, -610], 50]] as (readonly [Place, number])[])
    for (let k = 0; k < reach / 5; k++) {
      const [x, z] = spot(middle, reach, k, 81 + planted);
      if (free(x, z, 30)) palm(solid, heightAt, x, z, planted++);
    }
  for (let k = 0; k < 150; k++) {
    const [x, z] = [-800 + hash2(k, 91) * 1700 - east, north - (-420 + hash2(k, 92) * 1000)];
    if (!free(x, z, 36)) continue;
    const y = track.heightAt(x, z);
    const size = 0.8 + hash2(k, 93) * 0.7;
    solid.wall([x, y - 0.5, z], [x + 1.6 * size, y + 2.2 * size, z + 0.5 * size], 1.3 * size, 0.32 * size, '#5a4a3a');
    solid.box([x + 2.6 * size, y + 3.2 * size, z + 0.8 * size], 0.3, [7 * size, 0.9 * size, 5 * size], k % 2 ? '#5d7a3c' : '#6b8743', '#78944a');
  }

  // Fishing boats, at anchor and painted in two colours with a white stripe.
  BOATS.forEach(([e, n], k) => {
    const [x, z] = [e - east, north - n];
    const yaw = hash2(k, 71) * 6.3;
    const [c, sn] = [Math.cos(yaw), Math.sin(yaw)];
    const big = 1.8;
    const p = (along: number, across: number, up: number): V3 => [x + (along * sn + across * c) * big, sea + up * big, z + (along * c - across * sn) * big];
    const [hull, band] = [PAINT[k % PAINT.length]!, PAINT[(k * 4 + 3) % PAINT.length]!];
    for (const side of [-1, 1]) {
      const [a, b, bow] = [p(-3.2, side * 1.1, 0.9), p(1.6, side * 1.25, 0.9), p(4, 0, 1.25)];
      const [la, lb, lbow] = [p(-3, side * 0.7, -0.3), p(1.5, side * 0.8, -0.3), p(3.4, 0, -0.3)];
      const [f, g] = side > 0 ? [0, 1] : [1, 0];
      const face = (q: V3[], colour: string) => (f ? solid.quad(q[0]!, q[1]!, q[2]!, q[3]!, colour) : solid.quad(q[3]!, q[2]!, q[1]!, q[0]!, colour));
      void g;
      face([la, lb, b, a], hull);
      face([lb, lbow, bow, b], hull);
      face([[a[0], a[1] - 0.25, a[2]], [b[0], b[1] - 0.25, b[2]], [b[0], b[1] + 0.02, b[2]], [a[0], a[1] + 0.02, a[2]]].map(([vx, vy, vz]) => [vx! + side * 0.03 * c, vy!, vz! - side * 0.03 * sn] as V3), TRIM);
    }
    solid.quad(p(-3.2, -1.1, 0.9), p(-3.2, 1.1, 0.9), p(-3, 0.7, -0.3), p(-3, -0.7, -0.3), hull);
    solid.quad(p(-3.2, 1.1, 0.55), p(-3.2, -1.1, 0.55), p(1.6, -1.25, 0.55), p(1.6, 1.25, 0.55), band);
    solid.tri(p(1.6, 1.25, 0.55), p(1.6, -1.25, 0.55), p(4, 0, 0.9), band);
  });

  // The flag: blue, a white, red and white band below the middle, and a ring of ten gold stars left of the middle.
  FLAGS.forEach((place, k) => {
    const [x, y, z] = at(place);
    if (track.roadDistance(x, z) < 22) return;
    const high = 15;
    solid.box([x, y - 0.5, z], 0, [0.22, high + 0.5, 0.22], '#d8d5cc');
    const yaw = 0.5 + hash2(k, 75) * 0.3; // the trade wind blows them all one way
    const p = (along: number, up: number, off = 0): V3 => [x + Math.cos(yaw) * along * 1.6 - Math.sin(yaw) * off, y + high - 5.4 + up * 1.6, z + Math.sin(yaw) * along * 1.6 + Math.cos(yaw) * off];
    const band = (from: number, to: number, colour: string) => {
      solid.quad(p(0.1, from), p(5.9, from), p(5.9, to), p(0.1, to), colour);
    };
    band(0, 0.85, FLAG.blue);
    band(0.85, 1.13, FLAG.white);
    band(1.13, 1.41, FLAG.red);
    band(1.41, 1.7, FLAG.white);
    band(1.7, 3.4, FLAG.blue);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      for (const off of [-0.03, 0.03]) solid.box(p(2.2 + Math.cos(a) * 0.95, 1.27 + Math.sin(a) * 0.95 - 0.1, off), yaw, [0.34, 0.34, 0.02], FLAG.gold);
    }
  });

  const built = new THREE.Mesh(solid.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }));
  built.name = 'LavaCoast';
  built.castShadow = true;
  built.receiveShadow = true;
  const lit = new THREE.Mesh(glow.build(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }));
  lit.name = 'LavaCoastGlow';
  return { meshes: [built, lit], solids: [{ positions: built.geometry.attributes.position!.array, index: null }] };
}

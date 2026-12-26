/**
 * Dover: the stands of its biggest years, Miles the Monster, the two bridges over the road, the hotel beside the back
 * straight and the harness track in the infield. Stands, hotel and bridges have their places and sizes from the laser
 * surveys of 2013 and 2023; the harness track and the statue's place are from the aerial photo of 2023. The statue is
 * modelled by eye after Luke's picture. Places are metres east (x) and south (z) of the start line.
 */
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import dover from '../../../../tracks/grounds/dover-oval.json';
import { hash2, Site, type V3 } from './build';
import type { Kit, Speedway } from './speedways';
import { GLASS } from './stands';

type Place = readonly [x: number, z: number];

const LAP = 1656;
const TARMAC = '#8b8d8e';
const WHITE = '#eef0f0';
const RED = '#c4262e';
const BRICK = '#a4604c';
const PALE = '#d3cfc4';

const MONSTER: Place = [140, 155.5];
/** The brick walk to it runs this way, and he looks along it, away from the track. */
const LOOKS = { x: 0.91, z: -0.41 };
const STONE = ['#a9aaa6', '#b5b6b1', '#9c9e9b', '#bcbcb6'];

/** Its middle, all the way round. */
const HARNESS: readonly Place[] = [
  [-309, -82], [-304, -22], [-291, 68], [-276, 123], [-256, 163], [-226, 193], [-186, 210], [-141, 213], [-101, 198], [-71, 168], [-56, 123],
  [-54, 68], [-59, 3], [-66, -52], [-79, -97], [-96, -137], [-121, -165], [-156, -180], [-191, -183], [-226, -175], [-261, -155], [-286, -127],
];
const HARNESS_HALF = 13;

const HOTEL: readonly Place[] = [[-354, 130], [-334, 127], [-324, 175], [-324, 185], [-337, 190], [-323, 272], [-328, 282], [-348, 283], [-358, 212], [-366, 175]];
const HOTEL_HEIGHT = 32.5;

export const DOVER: Speedway = {
  grounds: dover,
  stands: [
    { from: 281, to: 510, depth: 58, rake: 0.5, back: [6.6, 3.8] },
    { from: 513, to: 654, depth: 29, rake: 0.5, back: [6.6, 3.8] },
    { from: 1062 - LAP, to: 1457 - LAP, depth: 58.5, rake: 0.51, back: [6.6, 1.3] },
    { from: 1460 - LAP, to: 1490 - LAP, depth: 31, rake: 0.52, back: [6.6, 1.3] },
    { from: 1496 - LAP, to: 224, depth: [[1496 - LAP, 29], [1550 - LAP, 36], [120, 36], [175, 29], [224, 27]], rake: 0.38, back: [6.6, 1.7] },
  ],
  seats: '#9aa0a5',
  front: '#e8eaeb',
  towers: [
    { from: 1498 - LAP, to: 1551 - LAP, near: 46, depth: 11, height: 30, colour: '#e3e5e6' },
    { from: 1553 - LAP, to: 1603 - LAP, near: 50.5, depth: 12, height: 30, colour: '#e3e5e6' },
    { from: 1605 - LAP, to: -1, near: 50.5, depth: 12, height: 31, colour: '#e9ebec', sign: RED },
    { from: 1, to: 50, near: 50.5, depth: 12, height: 30, colour: '#e3e5e6' },
    { from: 239, to: 264, near: 17, depth: 9, height: 15, colour: '#cfd2d3' },
  ],
  lots: [
    // Everything outside the stands is paved.
    { from: -600, to: 660, side: 1, near: 12, far: 130, ground: TARMAC },
    { from: 660, to: 1060, side: 1, near: 44, far: 190, ground: TARMAC },
    { from: -590, to: -190, side: 1, near: 92, far: 190, what: 'cars', full: 0.7 },
    { from: 290, to: 640, side: 1, near: 92, far: 160, what: 'cars', full: 0.6 },
    { from: 640, to: 800, side: 1, near: 90, far: 190, what: 'cars', full: 0.75 },
    // The teams' garages and haulers inside turns 1 and 2, and those of the second race inside 3 and 4.
    { from: 190, to: 640, side: -1, near: 17, far: 100, ground: TARMAC },
    { from: 210, to: 620, side: -1, near: 46, far: 98, what: 'trucks', full: 0.85 },
    { from: 1040, to: 1440, side: -1, near: 34, far: 100, ground: '#77797c' },
    { from: 1060, to: 1420, side: -1, near: 36, far: 100, what: 'trucks', full: 0.7 },
    // Campers inside the harness track.
    { from: 1500 - LAP, to: 160, side: -1, near: 74, far: 160, what: 'campers', full: 0.85 },
    { from: 640, to: 1010, side: -1, near: 40, far: 160, what: 'campers', full: 0.85 },
  ],
  lane: TARMAC,
  along: 0.3,
  landmarks,
};

function landmarks(kit: Kit): void {
  harness(kit);
  monster(kit);
  hotel(kit);
  // Two round turrets on the hotel's roof.
  for (const [x, z] of [[-362, 178], [-338, 178]] as const) drum(kit, x, z, 4.2, kit.heightAt(x, z) + 32, 5, WHITE, '#c9cdd0');
  // The Monster Bridge, where people sit behind glass over the road, and the footbridge out of turn 2.
  bridge(kit, [-299, 208.2], [-255, 203], 6, { under: 7.4, high: 4, colour: WHITE, band: RED });
  bridge(kit, [-355, -134], [-317, -134], 4, { under: 7, high: 3, colour: '#c9cdd0', band: '#5d6266' });
  pylons(kit);
  hoarding(kit, 634, 653, 0.5, 3.8, '#e9ebec', RED);
  hoarding(kit, 1064, 1086, 0.51, 1.3, '#e9ebec', '#1f4f9c');
}

/** The lifts and stairs up the back of the tall stands: white towers with a red plate, and hoardings between them. */
function pylons({ track, steel, heightAt }: Kit): void {
  const { main } = track.paths;
  const PAINTS = ['#1f4f9c', RED, '#f0c02e', '#f2f1ec', '#2d2f33', '#2f7d46'];
  /** A box behind the stand, `out` metres from the middle of the road. */
  const block = (s: number, out: number, [long, deep, high]: V3, up: number, colour: string) => {
    const at = main.wrap(s);
    const [x, z] = main.pointAt(at, out + deep / 2);
    const { tx, tz } = main.sample(at);
    steel.box([x, heightAt(x, z) + up, z], Math.atan2(tx, tz), [deep, high, long], colour);
  };
  for (const s of [330, 400, 475, 1155, 1230, 1305, 1380, 1452]) {
    block(s, 73.4, [6, 5, 41], -0.5, WHITE);
    block(s, 78.4, [3.6, 0.2, 3.6], 33, RED);
  }
  for (const [from, to] of [[290, 505], [1070, 1450]] as const)
    for (let s = from + 14, i = 0; s < to - 8; s += 17, i++) {
      if (Math.abs(((s - 330) % 72) - 0) < 3) continue;
      block(s, 73.4, [11, 0.4, 5], 17 + (i % 3) * 5, PAINTS[i % PAINTS.length]!);
    }
}

/** A sponsor's board that lies over the seats at the open end of a stand: `low` is how high the front row is above the wall's foot (m). */
function hoarding({ track, steel, heightAt }: Kit, from: number, to: number, rake: number, low: number, colour: string, second: string): void {
  const { main } = track.paths;
  const FIRST_ROW = 14;
  const p = (s: number, v: number): V3 => {
    const [x, z] = main.pointAt(s, FIRST_ROW + v);
    return [x, heightAt(...main.pointAt(s, FIRST_ROW - 6)) + low + v * rake + 1.2, z];
  };
  const middle = from + (to - from) * 0.55;
  steel.quad(p(from, 4), p(middle, 4), p(middle, 28), p(from, 28), colour);
  steel.quad(p(middle, 4), p(to, 4), p(to, 28), p(middle, 28), second);
}

/** A closed bridge from one place to another, with glass along both sides. `under` is over the highest road below it (m). */
function bridge({ track, steel, room, heightAt }: Kit, a: Place, b: Place, wide: number, { under, high, colour, band }: { under: number; high: number; colour: string; band: string }): void {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const site = new Site({ x: a[0], z: a[1], dirX: (b[0] - a[0]) / long, dirZ: (b[1] - a[1]) / long }, steel, heightAt);
  const { main } = track.paths;
  const middle = main.project((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  const low = heightAt(...main.pointAt(middle.s)) + under;
  site.box(long / 2, 0, low, [long, wide, high], colour, '#f7f8f8');
  // A box has no underside, and cars pass below.
  steel.quad(site.p(0, -wide / 2, low), site.p(long, -wide / 2, low), site.p(long, wide / 2, low), site.p(0, wide / 2, low), '#8d9298');
  for (const side of [-1, 1]) {
    site.box(long / 2, side * (wide / 2 + 0.05), low + high * 0.32, [long - 2, 0.1, high * 0.42], GLASS);
    site.box(long / 2, side * (wide / 2 + 0.06), low + 0.2, [long, 0.12, high * 0.14], band);
  }
  for (const u of [1.2, long - 1.2]) {
    const ground = site.g(u, 0) - 0.5;
    site.box(u, 0, ground, [1.8, wide * 0.8, low - ground], '#c3c6c8');
    room.take(...site.at(u, 0), wide / 2 + 1);
  }
}

function hotel({ steel, room, heightAt }: Kit): void {
  const ring = HOTEL;
  const base = Math.max(...ring.map(([x, z]) => heightAt(x, z)));
  const top = base + HOTEL_HEIGHT;
  const flat = ring.map(([x, z]) => new THREE.Vector2(x, z));
  // Walls face away from the middle, whichever way the ring runs.
  const corners = THREE.ShapeUtils.isClockWise(flat) ? [...ring].reverse() : ring;
  const FLOOR = 3.1;
  corners.forEach(([x0, z0], i) => {
    const [x1, z1] = corners[(i + 1) % corners.length]!;
    const long = Math.hypot(x1 - x0, z1 - z0);
    const [dx, dz] = [(x1 - x0) / long, (z1 - z0) / long];
    /** `out` is metres in front of the wall. */
    const p = (u: number, y: number, out = 0): V3 => [x0 + dx * u + dz * out, y, z0 + dz * u - dx * out];
    steel.quad(p(long, base - 1), p(0, base - 1), p(0, top + 1.2), p(long, top + 1.2), WHITE);
    const windows = Math.floor((long - 2) / 3.7);
    const first = (long - windows * 3.7) / 2;
    for (let y = base + 9; y < top - 2.4; y += FLOOR)
      for (let k = 0; k < windows; k++) {
        const u = first + k * 3.7 + 0.7;
        steel.quad(p(u + 2.3, y, 0.07), p(u, y, 0.07), p(u, y + 1.7, 0.07), p(u + 2.3, y + 1.7, 0.07), GLASS);
      }
    for (let u = 4; u < long; u += 8) room.take(x0 + dx * u, z0 + dz * u, 5);
  });
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(flat, []) as [number, number, number][]) {
    const at = (i: number): V3 => [flat[i]!.x, top, flat[i]!.y];
    steel.tri(at(a), at(b), at(c), '#b9bbb9');
  }
}

function harness({ steel, ground, lap, room, heightAt }: Kit): void {
  const curve = new THREE.CatmullRomCurve3(HARNESS.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
  const count = 150;
  const slices = Array.from({ length: count }, (_, i) => {
    const [p, t] = [curve.getPointAt(i / count), curve.getTangentAt(i / count)];
    const place = (across: number): Place => [p.x - t.z * across, p.z + t.x * across];
    // Beside the back straight it squeezes past the wall.
    const reach = [-1, 1].map((side) => {
      let half = HARNESS_HALF;
      while (half > 2 && !lap.free(...place(side * half), 1.2)) half -= 0.5;
      return half;
    });
    return { place, reach };
  }).map(({ place, reach: [left, right] }) => {
    room.take(...place((right! - left!) / 2), (left! + right!) / 2 + 1);
    /** `side` is -1 at the left edge and 1 at the right one. */
    return (side: number, up = 0.2): V3 => {
      const [x, z] = place(side * (side < 0 ? left! : right!));
      return [x, heightAt(x, z) + up, z];
    };
  });
  slices.forEach((a, i) => {
    const b = slices[(i + 1) % count]!;
    for (const [from, to, colour] of [[-1, -0.5, '#94979a'], [-0.5, 0, '#94979a'], [0, 0.5, '#9b9ea0'], [0.5, 1, '#9b9ea0']] as const) ground.quad(a(from), a(to), b(to), b(from), colour);
    // White rails along both sides.
    for (const side of [-1, 1]) steel.wall(a(side, 0.7), b(side, 0.7), 0.25, 0.12, WHITE);
  });
  // The paved strips between the campers.
  for (const [x0, x1, z0, z1] of [[-241, -71, -12, 8], [-171, -147, 8, 143]] as const) {
    const [across, down] = [Math.round((x1 - x0) / 12), Math.round((z1 - z0) / 12)];
    const p = (i: number, k: number): V3 => {
      const [x, z] = [x0 + ((x1 - x0) * i) / across, z0 + ((z1 - z0) * k) / down];
      return [x, heightAt(x, z) + 0.1, z];
    };
    for (let i = 0; i < across; i++)
      for (let k = 0; k < down; k++) {
        ground.quad(p(i, k), p(i + 1, k), p(i + 1, k + 1), p(i, k + 1), TARMAC);
        const [x, , z] = p(i + 0.5, k + 0.5);
        room.take(x, z, 6);
      }
  }
}

/** An upright cylinder of sixteen sides. */
function drum({ steel }: Kit, x: number, z: number, r: number, low: number, high: number, colour: string, top: string): void {
  const SIDES = 16;
  const p = (i: number, y: number): V3 => [x + Math.cos((i / SIDES) * 2 * Math.PI) * r, y, z + Math.sin((i / SIDES) * 2 * Math.PI) * r];
  for (let i = 0; i < SIDES; i++) {
    steel.quad(p(i + 1, low), p(i, low), p(i, low + high), p(i + 1, low + high), colour);
    steel.tri([x, low + high, z], p(i + 1, low + high), p(i, low + high), top);
  }
}

/** Miles the Monster: a stone giant 14 m tall, on a base with the winners' names, holding up a stock car. */
function monster(kit: Kit): void {
  const { steel, ground, room, heightAt } = kit;
  const [cx, cz] = MONSTER;
  const floor = heightAt(cx, cz);
  room.take(cx, cz, 24);

  // The plaza: brick with panels of chequers, and the walk that leads to it.
  const lie = (r: number, a: number): V3 => {
    const [x, z] = [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
    return [x, heightAt(x, z) + 0.16, z];
  };
  const PARTS = 80;
  for (let i = 0; i < PARTS; i++) {
    const [a, b] = [(i / PARTS) * 2 * Math.PI, ((i + 1) / PARTS) * 2 * Math.PI];
    [11, 13.8, 15.5, 17.2, 18.9, 21.5].forEach((r, k, all) => {
      const next = all[k + 1];
      if (!next) return;
      const panel = k >= 1 && k <= 3 && i % 8 > 0;
      ground.quad(lie(r, a), lie(next, a), lie(next, b), lie(r, b), panel ? ((i + k) % 2 ? PALE : '#6d6f6e') : BRICK);
    });
  }
  const across = { x: -LOOKS.z, z: LOOKS.x };
  const walk = (along: number, side: number): V3 => {
    const [x, z] = [cx + LOOKS.x * along + across.x * side, cz + LOOKS.z * along + across.z * side];
    return [x, heightAt(x, z) + 0.13, z];
  };
  for (let u = 19; u < 91; u += 8) {
    for (const [from, to, colour] of [[-8, -6.4, BRICK], [-6.4, 6.4, PALE], [6.4, 8, BRICK]] as const) ground.quad(walk(u, from), walk(u, to), walk(u + 8, to), walk(u + 8, from), colour);
    const [x, , z] = walk(u + 4, 0);
    room.take(x, z, 9);
  }

  drum(kit, cx, cz, 12, floor - 0.5, 3.6, '#7f8180', '#8f918f');
  drum(kit, cx, cz, 12.4, floor + 3.1, 0.5, '#c5c5c0', '#a7a8a4');
  // Plaques all round.
  for (let i = 0; i < 32; i++) {
    const a = ((i + 0.5) / 32) * 2 * Math.PI;
    steel.box([cx + Math.cos(a) * 12, floor + 0.7, cz + Math.sin(a) * 12], -a, [0.3, 1.9, 1.6], '#55595c');
  }

  /** From the statue's own axes: `x` to the right of someone who faces it, y above the ground, `z` towards them. */
  const at = ([x, y, z]: V3): V3 => [cx - across.x * x + LOOKS.x * z, floor + y, cz - across.z * x + LOOKS.z * z];
  let stones = 0;
  /** The hull of some points, as cut stone. */
  const stone = (points: readonly V3[], colour?: string): void => {
    const hull = new ConvexGeometry(points.map((p) => new THREE.Vector3(...at(p))));
    const { position } = hull.attributes;
    stones++;
    for (let i = 0; i < position!.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k): V3 => [position!.getX(i + k), position!.getY(i + k), position!.getZ(i + k)]) as [V3, V3, V3];
      steel.tri(a, b, c, colour ?? STONE[Math.floor(hash2(stones, i) * STONE.length)]!);
    }
    hull.dispose();
  };
  /** A limb between two places, each with how thick it is there. */
  const limb = (a: V3, ra: number, b: V3, rb: number): void => {
    const way = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize();
    const u = new THREE.Vector3(0, 0, 1).cross(way).normalize();
    const v = way.clone().cross(u);
    const ring = ([x, y, z]: V3, r: number) =>
      Array.from({ length: 6 }, (_, i): V3 => {
        const turn = (i / 6) * 2 * Math.PI + 0.3;
        const [c, s] = [Math.cos(turn) * r, Math.sin(turn) * r];
        return [x + u.x * c + v.x * s, y + u.y * c + v.y * s, z + u.z * c + v.z * s];
      });
    stone([...ring(a, ra), ...ring(b, rb)]);
  };

  // Belly, chest and shoulders.
  stone([[-3.6, 3, 2.6], [3.8, 3, 2.6], [-4, 3, -3], [4.4, 3, -3], [-3.3, 7.2, 3], [4, 7.2, 3], [-3.6, 7.2, -2.6], [4.4, 7.2, -2.6]]);
  stone([[-3.4, 6.6, 3.4], [0.3, 6.2, 4], [4.2, 6.6, 3.4], [-4.6, 10.6, 2.2], [5.4, 9.8, 2.2], [-4.6, 11.4, -2], [5.6, 10.4, -2], [-2, 12, 0.4], [2.6, 11.8, 0.4], [-3.4, 6.6, -2.6], [4.2, 6.6, -2.6]]);
  // The head leans forward, with a heavy brow and jaw.
  stone([[-1.5, 13.3, 3.2], [1.9, 13.3, 3.2], [-1.8, 11.6, 4], [2.2, 11.6, 4], [-1.6, 9.6, 4.4], [2, 9.6, 4.4], [-0.9, 8.6, 4.2], [1.3, 8.6, 4.2], [-1.7, 13.5, -0.4], [2.1, 13.5, -0.4], [-1.6, 9.4, 0.2], [2, 9.4, 0.2]]);
  stone([[-1.9, 12.7, 4.5], [0.2, 12.2, 4.9], [2.3, 12.7, 4.5], [-1.9, 13.2, 3.6], [2.3, 13.2, 3.6], [-1.9, 12.2, 3.6], [2.3, 12.2, 3.6]]);
  stone([[-0.3, 12, 4.4], [0.7, 12, 4.4], [-0.4, 10.9, 4.9], [0.8, 10.9, 4.9], [0.2, 10.9, 5], [0.2, 11, 4]]);
  for (const side of [-1, 1]) {
    const eye = 0.2 + side * 1.05;
    stone([[eye - 0.62, 11.95, 4.36], [eye + 0.62, 11.95, 4.36], [eye - side * 0.5, 11.45, 4.4], [eye + side * 0.55, 11.7, 4.4], [eye, 11.7, 3.8]], '#e0201b');
  }
  stone([[-1.2, 10.4, 4.5], [1.6, 10.4, 4.5], [-1, 9.7, 4.62], [1.4, 9.7, 4.62], [0.2, 10, 4]], '#2d2f33');
  for (let i = 0; i < 6; i++) {
    const x = -0.85 + i * 0.42;
    stone([[x - 0.15, 10.32, 4.72], [x + 0.15, 10.32, 4.72], [x, 9.9, 4.74], [x, 10.2, 4.4]], '#e9e6da');
  }
  // One arm up with the car, the other leaning on the rocks.
  limb([-3.2, 10.6, 0], 2.7, [-7.4, 11.7, 0.8], 2.1);
  limb([-6.6, 11.2, 0.8], 2.2, [-9.6, 15.2, 1.4], 1.5);
  stone([[-11.2, 14.6, 0.2], [-8.4, 14.4, 0.2], [-11.4, 14.8, 2.8], [-8.2, 14.6, 2.8], [-11.6, 16, 0.4], [-7.9, 15.8, 0.4], [-11.6, 16, 2.6], [-7.9, 15.8, 2.6]]);
  for (const z of [0.1, 1.2, 2.3]) {
    limb([-11.7, 15.6, z], 0.5, [-11.8, 17.8, z + 0.1], 0.42);
    limb([-11.8, 17.7, z + 0.1], 0.42, [-10.9, 18.6, z + 0.2], 0.34);
  }
  limb([-7.9, 15.5, 1.6], 0.55, [-7.4, 17.6, 1.8], 0.42);
  limb([4.6, 9.4, 0], 2.5, [8, 6.6, 1.4], 2.1);
  limb([7.8, 7, 1.2], 2.2, [7.6, 4.4, 4.2], 1.8);
  stone([[5.4, 3, 3.6], [9.8, 3, 3.6], [5.6, 3, 7], [9.4, 3, 7], [5.8, 5.2, 3.8], [9.4, 5.4, 3.8], [6, 4.4, 6.4], [9, 4.4, 6.4]]);
  // Broken rock where he comes out of the ground.
  for (const [x, z, r, h] of [[-6.6, 3.4, 2.8, 4.2], [-3.6, 6.2, 2.2, 2.4], [-9, 0.2, 2, 2.6], [1, 6.8, 1.8, 1.3], [4.4, 5.8, 1.5, 1.6], [-5.6, -5, 2.4, 2.6], [3, -6, 2.6, 2.2], [8, -2.6, 2.2, 2.4]] as const)
    stone(Array.from({ length: 9 }, (_, i): V3 => {
      const turn = (i / 6) * 2 * Math.PI;
      const out = i < 6 ? r * (0.8 + 0.3 * hash2(i, Math.round(x * 10))) : r * 0.45;
      return [x + Math.cos(turn) * out, i < 6 ? 2.9 : 3 + h * (0.6 + 0.4 * hash2(i, Math.round(z * 10))), z + Math.sin(turn) * out];
    }));

  // The car, standing on its tail between his fingers.
  const hand: V3 = [-9.7, 15.9, 1.3];
  /** x across the car, y along it, z towards the viewer: its roof. */
  const part = ([x0, x1]: Place, [y0, y1]: Place, [z0, z1]: Place, colour: string, taper = 0) =>
    stone([x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [z0, z1].map((z): V3 => [hand[0] + x - (z === z1 ? Math.sign(x) * taper : 0), hand[1] + y - (z === z1 ? (y === y0 ? -taper : taper) : 0), hand[2] + z]))), colour);
  part([-1, 1], [0, 4.7], [-0.4, 0.45], RED);
  part([-0.9, 0.9], [1.1, 3.2], [0.4, 1.05], '#1d1f22', 0.35);
  part([-0.55, 0.55], [1.5, 2.8], [1.04, 1.1], WHITE);
  for (const x of [-0.98, 0.98]) for (const y of [0.95, 3.75]) part([x - 0.14, x + 0.14], [y - 0.36, y + 0.36], [-0.65, 0.05], '#17181a');
}

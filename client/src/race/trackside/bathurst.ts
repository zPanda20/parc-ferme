/**
 * What makes Mount Panorama look like Bathurst: the campsites over the mountain, the big white letters
 * on the hillside, kangaroos and a farm windmill. The last two come from RallyX Manager (src/track/outback.ts).
 */
import { hash2, type FlatBuilder, type Site, type V3 } from './build';

type HeightAt = (x: number, z: number) => number;

const CANVAS = ['#c9b48a', '#4d6f8f', '#5e7a4c', '#c8703a', '#8d9296', '#2f5f9e', '#b23a34'];
/** Camps fly the colours of one of the two old rival makes. */
const RIVALS = ['#1f4fa3', '#c8262c'];
const FLAME = ['#ffd27a', '#ff9a3c', '#ff6a1f'];
const LAMP = '#ffe0a0';
/** Length and depth of a campsite (m). */
export const PITCH = 9;

/** One campsite: something to sleep in, often a ute, a flag, and a fire with people round it. `lit` shines by itself. */
export function camp(s: Site, k: number, people: V3[], lit: FlatBuilder): void {
  const pick = (n: number) => hash2(k, n);
  const canvas = CANVAS[Math.floor(pick(1) * CANVAS.length)]!;
  const mid = PITCH / 2;
  if (pick(2) < 0.35) {
    // A caravan with its awning out and its window lit.
    const y = s.ground(1, 7, 5.6, 8).hi;
    s.box(4, 6.8, y + 0.45, [5.4, 2.2, 2.1], '#eeeade', '#dcd8cb');
    s.box(4, 5.68, y + 0.95, [5.4, 0.06, 0.3], canvas);
    for (const u of [2.6, 5.4]) s.box(u, 6.8, y - 0.4, [0.7, 2.24, 0.9], '#1f2022');
    lit.quad(s.p(5.9, 5.62, y + 1.5), s.p(4.6, 5.62, y + 1.5), s.p(4.6, 5.62, y + 2.1), s.p(5.9, 5.62, y + 2.1), LAMP);
    s.faces.quad(s.p(6.6, 3.4, y + 2.2), s.p(1.4, 3.4, y + 2.2), s.p(1.4, 5.7, y + 2.5), s.p(6.6, 5.7, y + 2.5), canvas);
    for (const u of [1.5, 6.5]) s.box(u, 3.5, s.g(u, 3.5) - 0.2, [0.07, 0.07, y + 2.4 - s.g(u, 3.5)], '#d5d7d8');
  } else {
    // One or two ridge tents.
    for (const u of pick(3) < 0.5 ? [4] : [2.2, 6.4]) {
      const y = s.ground(u - 1.6, u + 1.6, 5, 8).lo - 0.1;
      const [a, b] = [s.p(u, 4.9, y + 2.1), s.p(u, 8.2, y + 2.1)];
      const [l0, l1, r0, r1] = [s.p(u - 1.6, 4.9, y), s.p(u - 1.6, 8.2, y), s.p(u + 1.6, 4.9, y), s.p(u + 1.6, 8.2, y)];
      s.faces.quad(l0, a, b, l1, canvas);
      s.faces.quad(r1, b, a, r0, canvas);
      s.faces.tri(l0, r0, a, '#d9cfb4');
      s.faces.tri(r1, l1, b, canvas);
    }
  }
  if (pick(4) < 0.45) {
    // A ute: a cab in front of an open tray.
    const [u, y] = [8.2, s.ground(7.4, 9, 0.6, 4.8).hi];
    const paint = ['#e8e8e4', '#1f4fa3', '#c8262c', '#3a3d41', '#b9a36c'][Math.floor(pick(5) * 5)]!;
    s.box(u, 2.7, y + 0.35, [1.7, 4.3, 0.65], paint);
    s.box(u, 2.2, y + 1, [1.5, 1.5, 0.6], '#2f3d47', paint);
    for (const v of [1.4, 4]) s.box(u, v, y - 0.1, [1.76, 0.7, 0.7], '#1b1b1c');
  }
  if (pick(6) < 0.55) {
    const y = s.g(0.4, 1);
    s.box(0.4, 1, y - 0.3, [0.08, 0.08, 6.3], '#d5d7d8');
    const drop = 0.25 * pick(7);
    s.faces.quad(s.p(0.45, 1, y + 4.6), s.p(2.4, 1, y + 4.6 - drop), s.p(2.4, 1, y + 5.8 - drop), s.p(0.45, 1, y + 5.9), RIVALS[Math.floor(pick(8) * 2)]!);
  }
  const fire = pick(9) < 0.4;
  const [fu, fv] = [mid - 0.4, 1.9];
  if (fire) {
    const y = s.g(fu, fv);
    s.box(fu, fv, y - 0.1, [1, 1, 0.3], '#4a443e');
    for (let i = 0; i < 3; i++) {
      const r = 0.42 - i * 0.12;
      const top = s.p(fu + (pick(20 + i) - 0.5) * 0.2, fv, y + 0.9 + i * 0.28);
      const ring = (j: number) => s.p(fu + Math.cos((j / 4) * 2 * Math.PI + i) * r, fv + Math.sin((j / 4) * 2 * Math.PI + i) * r, y + 0.2);
      for (let j = 0; j < 4; j++) lit.tri(ring(j), ring(j + 1), top, FLAME[2 - i]!);
    }
  }
  const crowd = fire ? 4 : 2;
  for (let i = 0; i < crowd; i++) {
    const a = ((i + pick(30 + i) * 0.7) / crowd) * 2 * Math.PI;
    const [u, v] = [fu + Math.cos(a) * 1.6, fv + Math.sin(a) * 1.35];
    people.push(s.p(u, v, s.g(u, v)));
  }
}

const LETTERS: Record<string, readonly string[]> = {
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  N: ['#...#', '##..#', '##..#', '#.#.#', '#..##', '#..##', '#...#'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
};
const WORDS = 'MOUNT PANORAMA';
/** Metres back up the hill for each metre of height: the letters lean against it. */
const LEANING = 0.45;

/** The name of the mountain in white letters, `length` m long, to be read from the front. They are floodlit: the sun sets behind them. */
export function hillSign(s: Site, length: number, lit: FlatBuilder): void {
  const cell = length / (WORDS.length * 6 - 1);
  [...WORDS].forEach((letter, i) => {
    const rows = LETTERS[letter];
    if (!rows) return;
    // From the front, `u` runs from right to left.
    const u0 = length - i * 6 * cell;
    const base = s.ground(u0 - 5 * cell, u0, 0, 7 * cell * LEANING).hi + 0.4;
    rows.forEach((row, r) => {
      const up = (6 - r) * cell;
      for (let c = 0; c < 5; c++) {
        if (row[c] !== '#') continue;
        const from = c;
        while (row[c + 1] === '#') c++;
        const wide = (c - from + 1) * cell;
        lit.box(s.p(u0 - from * cell - wide / 2, up * LEANING, base + up), s.yaw, [0.5, cell * 1.04, wide], '#f3e4cd');
      }
    });
    for (const u of [u0 - 0.5 * cell, u0 - 4.5 * cell]) {
      const foot = s.g(u, 0.4) - 0.5;
      s.box(u, 0.4, foot, [0.3, 0.3, base - foot], '#8f9499');
    }
  });
}

/** A kangaroo sitting up, about 1.6 m tall. */
export function kangaroo(faces: FlatBuilder, heightAt: HeightAt, x: number, z: number, k: number): void {
  const [y, turn, size] = [heightAt(x, z), hash2(k, 72) * 6.3, 1 + hash2(k, 71) * 0.35];
  const [c, s] = [Math.cos(turn) * size, Math.sin(turn) * size];
  const at = ([px, py, pz]: V3): V3 => [x + px * c + pz * s, y + py * size, z - px * s + pz * c];
  const box = (bx: number, by: number, bz: number, [w, h, d]: V3, colour: string) =>
    faces.box(at([bx, by, bz]), turn, [w * size, h * size, d * size], colour);
  const [fur, dark, belly] = ['#8f7156', '#6b5442', '#cbb497'];
  const taper = (a: V3, b: V3, r0: number, r1: number) => {
    const ring = (p: V3, r: number, i: number) => at([p[0] + Math.cos((i / 5) * Math.PI * 2) * r, p[1], p[2] + Math.sin((i / 5) * Math.PI * 2) * r]);
    for (let i = 0; i < 5; i++) {
      faces.quad(ring(a, r0, i + 1), ring(a, r0, i), ring(b, r1, i), ring(b, r1, i + 1), i === 1 ? belly : fur);
      faces.tri(ring(b, r1, i + 1), ring(b, r1, i), at(b), fur);
    }
  };
  taper([0, 0.25, -0.05], [0, 0.72, 0], 0.27, 0.22);
  taper([0, 0.72, 0], [0, 1.2, 0.1], 0.22, 0.11);
  box(0, 1.2, 0.2, [0.17, 0.2, 0.36], fur);
  for (const u of [-1, 1]) {
    box(u * 0.06, 1.38, 0.08, [0.05, 0.24, 0.05], fur);
    box(u * 0.19, 0.12, -0.02, [0.13, 0.42, 0.36], fur);
    box(u * 0.19, 0, 0.14, [0.1, 0.09, 0.6], dark);
    box(u * 0.13, 0.72, 0.22, [0.06, 0.28, 0.06], dark);
  }
  faces.quad(at([-0.1, 0.32, -0.2]), at([0.1, 0.32, -0.2]), at([0.03, 0.05, -1.2]), at([-0.03, 0.05, -1.2]), fur);
}

/** A farm windmill `h` m tall beside its water tank. It takes 10 by 5 m. */
export function windmill(s: Site, h: number): void {
  const y = s.g(2.5, 2.5);
  const p = (u: number, v: number, up: number): V3 => [2.5 + u, 2.5 + v, up];
  const steel = '#a7adb0';
  const foot = 1.6;
  const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  for (const [a, b] of legs) {
    // Upright members only look right as thin boxes, so the legs step inwards.
    for (let k = 0; k < 6; k++) {
      const r = foot * (1 - k / 6.5);
      s.box(2.5 + a * r, 2.5 + b * r, y - 0.5 + (h * k) / 6, [0.14, 0.14, h / 6 + 0.5], steel);
    }
  }
  for (let k = 1; k < 5; k++) {
    const [r, up] = [foot * (1 - k / 5.4), y + (h * k) / 5];
    for (const a of [-1, 1]) {
      s.box(2.5 + a * r, 2.5, up, [0.09, r * 2, 0.09], steel);
      s.box(2.5, 2.5 + a * r, up, [r * 2, 0.09, 0.09], steel);
    }
  }
  const R = h * 0.17;
  const at = (u: number, v: number, up: number) => s.p(...p(u, v, up));
  for (let k = 0; k < 14; k++) {
    const [a0, a1] = [(k / 14) * Math.PI * 2, ((k + 0.62) / 14) * Math.PI * 2];
    const q = (a: number, r: number, v: number) => at(Math.cos(a) * r, v - 0.7, y + h + Math.sin(a) * r);
    s.faces.quad(q(a0, R * 0.3, 0), q(a0, R, 0), q(a1, R, 0.18), q(a1, R * 0.3, 0.18), k % 2 ? '#c9ced1' : '#b7bdc0');
  }
  s.faces.quad(at(0, R * 0.2, y + h - 0.2), at(0, R * 1.5, y + h - 0.9), at(0, R * 1.5, y + h + 0.9), at(0, R * 0.2, y + h + 0.2), '#c8391f');
  const tank = (k: number, up: number) => at(5 + Math.cos((k / 12) * Math.PI * 2) * 2.4, Math.sin((k / 12) * Math.PI * 2) * 2.4, y + up);
  for (let k = 0; k < 12; k++) {
    s.faces.quad(tank(k + 1, -0.5), tank(k, -0.5), tank(k, 2.2), tank(k + 1, 2.2), k % 2 ? '#9aa3a6' : '#8b9598');
    s.faces.tri(tank(k + 1, 2.2), tank(k, 2.2), at(5, 0, y + 2.5), '#a5563a');
  }
}

/**
 * What only Charlotte has: its name and two globes painted beside the start line, the striped grass with the quarter-mile
 * oval across it, the Speedway Club's tower, the giant screen on the back straight, the scoring tower and the water tower.
 * Places and outlines are from the aerial photo of 2025. Heights, and the words and colours on it all, are our own.
 *
 * Places are metres from the start line along the lap, and metres to the right of the middle of the road.
 */
import { roadLift, type Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { apronBeside } from '../../../../rules/openwheel/runoff';
import { layer } from './airfield';
import { FlatBuilder, Site, type V3 } from './build';
import { strokes } from './burke';
import { letters } from './marrakeshRace';
import type { Room } from './room';
import { GLASS } from './stands';

type HeightAt = (x: number, z: number) => number;
type Rect = readonly [from: number, to: number, near: number, far: number];

const WHITE = '#f1f1ec';
const RED = '#cf2f35';
const BLUE = '#2f6fb8';
const BLACK = '#1f2124';
const YELLOW = '#f0c230';
const STEEL = '#8b9095';
const STRIPES = ['#3f8a35', '#358030'];
const LOOP = '#7d8083';

/** The grass between the road and the pit road, from where to where along the lap. */
const LAWN = [-196, 190] as const;
/** The two ends of the quarter-mile oval across the grass. */
const LOOPS = [[-98, -83], [86, 101]] as const;

/** What is painted on the ground. The cars that leave the road drive over it. */
/** @param first where the grass starts along the lap, if the road course needs some of it */
export function paintCharlotte(track: Track, first: number = LAWN[0]): THREE.Mesh[] {
  const { main, pit } = track.paths;
  const at = (s: number, d: number, up: number): V3 => {
    const [x, z] = main.pointAt(main.wrap(s), d);
    return [x, track.heightAt(x, z) + up, z];
  };

  /** From the end of the apron to the pit road, which comes nearer towards both ends. */
  const edges = (s: number): readonly [number, number] => {
    const outer = -main.halfAt(main.wrap(s)) - apronBeside(track, main.wrap(s), -1) - 0.05;
    let inner = outer;
    for (; inner > -70; inner -= 0.5) {
      const lane = pit!.project(...main.pointAt(main.wrap(s), inner));
      if (lane.dist < pit!.halfAt(lane.s) + 1.2) break;
    }
    return [outer, inner];
  };

  const lift = roadLift('main') + 0.03;
  const lawn = { grass: new FlatBuilder(), paint: new FlatBuilder(), over: new FlatBuilder(), car: new FlatBuilder() };
  const STEP = 6;
  const BANDS = 8;
  for (let s = first; s < LAWN[1] - 0.1; s += STEP) {
    const loop = LOOPS.some(([from, to]) => s + STEP / 2 > from && s + STEP / 2 < to);
    const [a, b] = [edges(s), edges(s + STEP)];
    for (let k = 0; k < BANDS; k++) {
      const d = ([outer, inner]: readonly [number, number], t: number) => outer + ((inner - outer) * t) / BANDS;
      // The ground comes up to the height of the apron there.
      const up = k ? 0.05 : lift;
      lawn.grass.quad(at(s, d(a, k), up), at(s + STEP, d(b, k), up), at(s + STEP, d(b, k + 1), 0.05), at(s, d(a, k + 1), 0.05), loop ? LOOP : STRIPES[k % 2]!);
    }
  }

  /** A thick line. `u` runs along the lap and `v` away from the stands, from the middle of the word. */
  const line = (d0: number, wide: number, thick: number) => (from: readonly [number, number], to: readonly [number, number]) => {
    const [a, b] = [[from[0] * wide, from[1]], [to[0] * wide, to[1]]] as [[number, number], [number, number]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [du, dv] = [((b[0] - a[0]) / l) * thick * 0.5, ((b[1] - a[1]) / l) * thick * 0.5];
    // As far past its ends as it is wide, so that corners are full.
    const p = (end: number[], ahead: number, side: number) => at(end[0]! + ahead * du - side * dv, d0 - (end[1]! + ahead * dv + side * du), lift);
    lawn.paint.quad(p(a, -1, -1), p(b, 1, -1), p(b, 1, 1), p(a, -1, 1), WHITE);
  };
  strokes('CHARLOTTE', 4.1, line(-11.7, 1.78, 1.5));
  strokes('MOTOR SPEEDWAY', 1.35, line(-9, 3.1, 0.55));
  for (const s of [-43.5, 43.5]) globe(s, -12.8, 4.3);

  /** Red panels away from the stands and blue ones towards them, with a racing car between. */
  function globe(s0: number, d0: number, r: number): void {
    const p = (a: number, k: number): V3 => at(s0 + Math.cos(a) * r * k, d0 - Math.sin(a) * r * k, lift);
    const N = 32;
    for (let i = 0; i < N; i++) {
      const [a, b] = [(i / N) * 2 * Math.PI, ((i + 1) / N) * 2 * Math.PI];
      lawn.paint.tri(p(0, 0), p(a, 1), p(b, 1), WHITE);
    }
    for (let i = 0; i < 12; i++) {
      const [a, b] = [((i + 0.12) / 12) * 2 * Math.PI, ((i + 0.88) / 12) * 2 * Math.PI];
      for (const [k0, k1] of [[0.3, 0.6], [0.66, 0.93]] as const) lawn.over.quad(p(a, k0), p(a, k1), p(b, k1), p(b, k0), i < 6 ? RED : BLUE);
    }
    const block = (u0: number, u1: number, v0: number, v1: number, colour: string) =>
      lawn.car.quad(at(s0 + u0 * r, d0 - v0 * r, lift), at(s0 + u1 * r, d0 - v0 * r, lift), at(s0 + u1 * r, d0 - v1 * r, lift), at(s0 + u0 * r, d0 - v1 * r, lift), colour);
    block(-0.95, 0.95, -0.24, 0.32, WHITE);
    block(-0.9, 0.9, -0.14, 0.06, BLACK);
    block(-0.55, 0.2, 0.06, 0.16, BLACK);
    block(-0.2, 0.02, 0.16, 0.26, BLACK);
    block(-0.92, -0.72, 0.06, 0.28, BLACK);
    for (const u of [-0.58, 0.55]) block(u - 0.15, u + 0.15, -0.22, 0.09, '#6a6f75');
  }

  return [lawn.grass, lawn.paint, lawn.over, lawn.car].map((faces, i) => {
    const mesh = layer(faces, 'Paint', 3 + i);
    // In this order, whichever is nearer: they are only as thick as paint.
    (mesh.material as THREE.Material).depthWrite = false;
    mesh.renderOrder = 1 + i;
    return mesh;
  });
}

/** Everything else that no other speedway has. It takes its room, so that the campers park around it. */
export function buildCharlotte(track: Track, faces: FlatBuilder, room: Room, heightAt: HeightAt, first: number = LAWN[0]): void {
  const { main, pit } = track.paths;
  /** A place along the lap, its front running with the lap and its depth away from the infield. */
  const place = ([from, to, near, far]: Rect): [site: Site, long: number, deep: number] => {
    const [a, b] = [main.pointAt(main.wrap(from), near), main.pointAt(main.wrap(to), near)];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const site = new Site({ x: a[0], z: a[1], dirX: (b[0] - a[0]) / long, dirZ: (b[1] - a[1]) / long }, faces, heightAt);
    room.takeRect(site.frame, long, far - near);
    return [site, long, far - near];
  };

  club(...place([76, 116, 50, 88]));
  screen(...place([1155, 1217, 17, 24]));
  suites();
  pitWall();
  scoring(...place([-3, 2, -82, -77]));
  for (const rect of [[-34, -22, -112, -100], [-50, -38, -112, -100]] as const) tent(...place(rect));
  // The long blue roof along the pit road, and the hall for the cars of the support races behind it.
  hall(...place([55, 160, -95, -85]), 4.6, BLUE);
  water(...place([870, 886, 129, 145]));

  /** Eight sides and seven floors of glass over the back of the stand. */
  function club(s: Site, long: number, deep: number): void {
    const g = s.ground(0, long, 0, deep);
    const [cu, cv, r] = [long / 2, deep / 2, deep / 2];
    const top = g.hi + 38;
    const ring = (y: number, k = 1) => Array.from({ length: 8 }, (_, i) => s.p(cu + Math.cos(((i + 0.5) / 4) * Math.PI) * r * k, cv + Math.sin(((i + 0.5) / 4) * Math.PI) * r * k, y));
    const drum = (y0: number, y1: number, colour: string, k = 1) => {
      const [low, high] = [ring(y0, k), ring(y1, k)];
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8;
        faces.quad(low[j]!, low[i]!, high[i]!, high[j]!, colour);
        faces.tri(high[j]!, high[i]!, s.p(cu, cv, y1), '#dfe1e1');
      }
    };
    drum(g.lo - 0.5, top, '#d9d6cf');
    for (let y = g.hi + 3; y < top - 6; y += 5) drum(y, y + 3.2, GLASS, 1.012);
    drum(top - 1.4, top + 0.6, WHITE, 1.05);
    drum(top + 0.6, top + 5, '#c9cbcb', 0.45);
    s.box(cu, cv, top + 5, [0.4, 0.4, 14], STEEL);
  }

  /** 61 by 24 metres, showing the race to the main stands. */
  function screen(s: Site, long: number, deep: number): void {
    const g = s.ground(0, long, 0, deep);
    const [low, high] = [g.hi + 7, 24.4];
    for (let u = 3; u < long; u += (long - 6) / 5) {
      for (const v of [2, deep - 0.5]) s.box(u, v, g.lo - 0.5, [0.7, 0.7, low + high - g.lo], STEEL);
      s.beam([u, 2, low - 2], [u, deep - 0.5, low + high * 0.7], 0.4, STEEL);
    }
    s.box(long / 2, 0.8, low, [long, 1.6, high], BLACK);
    const [w, h] = [long - 1.6, high - 1.6];
    // From in front of it, `a` and `b` go from 0 to 1, from the left and from the bottom.
    const q = (a0: number, a1: number, b0: number, b1: number, colour: string, out: number) => {
      const p = (a: number, b: number): V3 => s.p(0.8 + (1 - a) * w, -0.04 * out, low + 0.8 + b * h);
      faces.quad(p(a0, b0), p(a1, b0), p(a1, b1), p(a0, b1), colour);
    };
    q(0, 1, 0, 1, '#8fbfe6', 1);
    q(0, 1, 0.55, 0.72, '#8d93a3', 2);
    q(0, 1, 0.68, 0.72, WHITE, 3);
    q(0, 1, 0.42, 0.55, '#4f9a3f', 3);
    q(0, 1, 0, 0.42, '#5c6066', 3);
    for (let i = 0; i < 6; i++) q(0.03 + i * 0.17, 0.11 + i * 0.17, 0.2, 0.215, WHITE, 4);
    const car = (a: number, b: number, size: number, colour: string) => {
      q(a, a + 0.24 * size, b + 0.03 * size, b + 0.09 * size, colour, 5);
      q(a + 0.07 * size, a + 0.13 * size, b + 0.09 * size, b + 0.15 * size, colour, 5);
      q(a - 0.01 * size, a + 0.02 * size, b + 0.09 * size, b + 0.2 * size, colour, 5);
      for (const o of [0.02, 0.17]) q(a + o * size, a + (o + 0.045) * size, b, b + 0.11 * size, BLACK, 6);
    };
    car(0.6, 0.3, 0.7, YELLOW);
    car(0.36, 0.22, 0.95, BLUE);
    car(0.08, 0.07, 1.35, RED);
    s.box(long / 2, 0.4, low + high, [long * 0.62, 1, 5], BLUE);
    letters(s, 'CHARLOTTE', long / 2, -0.16, low + high + 2.5, 3.2, WHITE);
  }

  /** The row of small boxes on legs along the wall before turn 3. */
  function suites(): void {
    for (let from = 1388; from < 1620; from += 21) {
      const [s, long, deep] = place([from, from + 16, 12, 16]);
      const g = s.ground(0, long, 0, deep);
      for (const u of [1, long / 2, long - 1]) s.box(u, deep / 2, g.lo - 0.5, [0.4, deep - 1, g.hi - g.lo + 3.5], STEEL);
      s.box(long / 2, deep / 2, g.hi + 3, [long, deep, 3.4], WHITE, '#d5d7d8');
      s.box(long / 2, -0.03, g.hi + 4, [long - 1, 0.1, 1.7], GLASS);
    }
  }

  /** White, between the grass and the pit road. */
  function pitWall(): void {
    const { s: s0 } = pit!.project(...main.pointAt(main.wrap(first + 6), -58));
    const { s: s1 } = pit!.project(...main.pointAt(main.wrap(188), -58));
    const lawn = Math.sign(pit!.project(...main.pointAt(0, -30)).lateral);
    const foot = (s: number): V3 => {
      const [x, z] = pit!.pointAt(s, lawn * (pit!.halfAt(s) + 1.2));
      return [x, heightAt(x, z) - 0.2, z];
    };
    for (let s = s0; s < s1; s += 6) {
      // Openings where the quarter-mile oval meets the pit road.
      const [x, z] = pit!.pointAt(s + 3, 0);
      const along = main.project(x, z).s;
      const here = along > main.length / 2 ? along - main.length : along;
      if (LOOPS.some(([from, to]) => here > from - 3 && here < to + 3)) continue;
      faces.wall(foot(s), foot(Math.min(s1, s + 6)), 1.2, 0.35, WHITE);
    }
  }

  /** Black and yellow, with the order of the race on it. */
  function scoring(s: Site, long: number, deep: number): void {
    const g = s.ground(0, long, 0, deep);
    const [cu, cv] = [long / 2, deep / 2];
    const HIGH = 33;
    s.box(cu, cv, g.lo - 0.5, [long * 0.6, deep * 0.6, HIGH + g.hi - g.lo], BLACK);
    for (const [du, dv] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) s.box(cu + du * long * 0.32, cv + dv * deep * 0.32, g.lo - 0.5, [0.35, 0.35, HIGH + g.hi - g.lo], YELLOW);
    for (let y = g.hi + 5; y < g.hi + HIGH - 3; y += 2.1)
      for (const [u, v, w, d] of [[cu, cv - deep * 0.31, 1.7, 0.1], [cu, cv + deep * 0.31, 1.7, 0.1], [cu - long * 0.31, cv, 0.1, 1.7], [cu + long * 0.31, cv, 0.1, 1.7]] as const) s.box(u, v, y, [w, d, 1.2], '#f3cf55');
    const y = g.hi + HIGH;
    s.box(cu, cv, y - 0.5, [long * 1.9, deep * 1.9, 0.5], YELLOW);
    s.box(cu, cv, y, [long * 1.7, deep * 1.7, 5], BLACK);
    for (const side of [-1, 1]) {
      s.box(cu, cv + side * deep * 0.86, y + 0.5, [long * 1.5, 0.1, 4], '#6fb0dd');
      s.box(cu + side * long * 0.86, cv, y + 0.5, [0.1, deep * 1.5, 4], '#6fb0dd');
      s.box(cu, cv + side * deep * 0.87, y + 0.5, [long * 1.5, 0.12, 1.7], '#5c6066');
      s.box(cu + side * long * 0.87, cv, y + 0.5, [0.12, deep * 1.5, 1.7], '#5c6066');
      for (const other of [-1, 1]) s.box(cu + side * long * 0.8, cv + other * deep * 0.8, y + 5, [0.2, 0.2, 2.6], STEEL);
    }
    s.box(cu, cv, y + 7.6, [long * 1.7, deep * 1.7, 0.25], STEEL);
  }

  function tent(s: Site, long: number, deep: number): void {
    const g = s.ground(0, long, 0, deep);
    for (const u of [0.3, long - 0.3]) for (const v of [0.3, deep - 0.3]) s.box(u, v, g.lo - 0.3, [0.2, 0.2, g.hi - g.lo + 3.3], WHITE);
    s.hipRoof([0, long], [0, deep], g.hi + 3, 3.4, long * 0.3, '#1f7a4d');
  }

  function hall(s: Site, long: number, deep: number, high: number, roof: string): void {
    const g = s.ground(0, long, 0, deep);
    s.box(long / 2, deep / 2, g.lo - 0.5, [long, deep, g.hi - g.lo + high + 0.5], WHITE, roof);
    s.box(long / 2, deep / 2, g.hi + high - 0.6, [long + 1.2, deep + 1.6, 0.5], roof);
    for (let u = 4; u < long - 3; u += 7) for (const v of [-0.03, deep + 0.03]) s.box(u + 0.6, v, g.hi - 0.3, [5, 0.08, 3.5], '#59636c');
  }

  /** The water tower behind turn 2, on one thick leg. */
  function water(s: Site, long: number, deep: number): void {
    const g = s.g(long / 2, deep / 2);
    const N = 12;
    const rings: [y: number, r: number, colour: string][] = [[-0.5, 3.6, WHITE], [4, 2.4, WHITE], [27, 2.4, WHITE], [31, 7.4, '#7fb0d8'], [35, 8.4, WHITE], [39, 7.2, '#7fb0d8'], [42.5, 3.4, WHITE], [43.4, 0.1, WHITE]];
    const at = (i: number, [y, r]: (typeof rings)[number]) => s.p(long / 2 + Math.cos((i / N) * 2 * Math.PI) * r, deep / 2 + Math.sin((i / N) * 2 * Math.PI) * r, g + y);
    rings.slice(1).forEach((high, k) => {
      const low = rings[k]!;
      for (let i = 0; i < N; i++) faces.quad(at(i + 1, low), at(i, low), at(i, high), at(i + 1, high), low[2]);
    });
  }
}

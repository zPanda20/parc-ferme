/** What a street circuit has on its walls: debris fences in front of the crowd, and sponsor boards. */
import type { Barriers, Side, Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { inChicane } from '../../../../rules/openwheel/runoff';
import { BOARDS, NAMES } from './boardNames';
import { FlatBuilder, type V3 } from './build';
import { Room } from './room';
import { stretchAt, type Look } from './looks';
import type { TyreWalls } from './trackside';

/** A stretch of the lap with people behind the wall. */
export interface Watched {
  from: number;
  to: number;
  side: Side;
}

const FENCE = { post: 6, height: 3.6, lean: 0.4, behind: 0.45, behindTyres: 1.8 };
/** Boards lie on the side of the wall that faces the road, in runs with bare wall between them (m). */
const BOARD = { length: 6, low: 0.14, high: 0.84, run: 72, gap: 84, close: 6 };
/** Boards need this much straight wall: the radius it bends with, at least (m). */
const STRAIGHT = 90;
/** No boards this near to where the lap crosses itself (m). */
const CROSSING = 30;

/** Heights are the race's: the walls stand on the land that the cars drive on. */
export function buildStreet(track: Track, barriers: Barriers, tyres: TyreWalls, watched: readonly Watched[], look: Look): THREE.Mesh[] {
  const { main } = track.paths;
  const lap = new Room(track, barriers);
  const others = track.routes.filter((id) => id !== 'main').map((id) => track.paths[id]!);
  const wallAt = (s: number, side: Side) => (side > 0 ? barriers.right : barriers.left)[main.indexAt(main.wrap(s))]!;
  /** A point `out` metres behind the front of the wall. */
  const point = (s: number, side: Side, out: number, up: number): V3 => {
    const [x, z] = main.pointAt(main.wrap(s), side * (wallAt(s, side) + out));
    return [x, track.heightAt(x, z) + up, z];
  };
  /** Is there a wall here, and not the way into the pits? */
  const walled = (s: number, side: Side) => !besideOther(point(s, side, 0, 0), 0.5);
  const onOwn = (s: number, side: Side) => {
    const [x, , z] = point(s, side, 0, 0);
    return lap.clearOfLap(x, z, -0.5);
  };
  const besideOther = ([x, , z]: V3, near: number) => others.some((road) => road.project(x, z).dist < road.width / 2 + near);
  /** Where the lap goes over itself the walls are the bridge's, and the two roads' walls lie over each other on the map: no boards there. */
  const atCrossing = (s: number) => {
    const { crossing } = track;
    return !!crossing && [crossing.over, crossing.under].some(([from, to]) => main.wrap(s - from + CROSSING) <= to - from + 2 * CROSSING);
  };

  const posts = new FlatBuilder();
  const net: number[] = [];
  const mesh: number[] = [];
  for (const side of [-1, 1] as const) {
    const pieces = Math.round(main.length / FENCE.post);
    const long = main.length / pieces;
    const fenced = (s: number) =>
      walled(s, side) &&
      watched.some((w) => w.side === side && main.wrap(s - w.from) <= w.to - w.from);
    const out = (s: number) => (tyres(s, side) ? FENCE.behindTyres : FENCE.behind);
    /** The foot, the bend and the top, which leans towards the road as far as the wall. */
    const post = (s: number, back: number): [V3, V3, V3] => [
      point(s, side, back, 0.3),
      point(s, side, back, FENCE.height - 0.9),
      point(s, side, back - FENCE.lean, FENCE.height),
    ];
    for (let i = 0; i < pieces; i++) {
      const [a, b] = [i * long, (i + 1) * long];
      if (!fenced(a) || !fenced(b)) continue;
      // Both ends of a piece stand as far back as the deeper one, or it would cut through the tyres.
      const back = Math.max(out(a), out(b), out((a + b) / 2));
      const [from, to] = [post(a, back), post(b, back)];
      // Where the wall turns, the next bit of it may be in front of these posts: leave them out.
      if ([...from, ...to].some(([x, , z]) => !lap.free(x, z, -0.8))) continue;
      // Nor where the wall moves back to let the pit lane out.
      if (besideOther(from[0], 1) || besideOther(to[0], 1)) continue;
      posts.wall([from[0][0], from[0][1] - 0.8, from[0][2]], [from[0][0] + 0.09, from[0][1] - 0.8, from[0][2]], FENCE.height - 0.4, 0.09, '#8d9297');
      for (let k = 0; k < 2; k++) {
        const [p, q, r, t] = [from[k]!, to[k]!, to[k + 1]!, from[k + 1]!];
        const [v0, v1] = [k * 2.4, k * 2.4 + (k ? 1.1 : 2.4)];
        net.push(...p, ...q, ...r, ...p, ...r, ...t);
        mesh.push(a, v0, b, v0, b, v1, a, v0, b, v1, a, v1);
      }
      // A cable along the top.
      const [p, q] = [from[2], to[2]];
      const raise = ([x, y, z]: V3): V3 => [x, y + 0.07, z];
      posts.quad(p, q, raise(q), raise(p), '#8d9297');
    }
  }

  const boards: number[] = [];
  const uvs: number[] = [];
  let run = 0;
  for (const side of [-1, 1] as const)
    for (let start = side > 0 ? 40 : 110; start + BOARD.run < main.length; start += BOARD.run + (look.stretches ? BOARD.close : BOARD.gap), run++)
      for (let k = 0; k * BOARD.length < BOARD.run; k++) {
        const [a, b] = [start + k * BOARD.length, start + (k + 1) * BOARD.length - 0.15];
        const middle = (a + b) / 2;
        const clear = [a, middle, b].every(
          (s) =>
            walled(s, side) &&
            !tyres(s, side) &&
            !atCrossing(s) &&
            // Two parts of the lap can run so close by each other that this wall is inside the other one's.
            onOwn(s, side) &&
            !inChicane(track, main.wrap(s)) &&
            Math.abs(main.ks[main.indexAt(main.wrap(s))]!) < 1 / STRAIGHT,
        );
        // Where the wall itself moves away from the road, a flat board would stick out of it.
        if (!clear || [a - 4, a, b, b + 4].some((s) => Math.abs(wallAt(s, side) - wallAt(middle, side)) > 0.03)) continue;
        const turn = Math.floor(k / 2) % 2;
        const name = stretchAt(look, main.wrap(middle))?.names[turn] ?? (run * 2 + turn) % NAMES.length;
        const [v0, v1] = [1 - (name + 1) / NAMES.length, 1 - name / NAMES.length];
        // Read from the road, the text runs with the lap on the left, and against it on the right.
        const [u0, u1] = side > 0 ? [1, 0] : [0, 1];
        for (const [s0, s1, f0, f1] of [
          [a, middle, 0, 0.5],
          [middle, b, 0.5, 1],
        ] as const) {
          const at = (s: number, up: number) => point(s, side, -0.012, up);
          const [p, q, r, t] = [at(s0, BOARD.low), at(s1, BOARD.low), at(s1, BOARD.high), at(s0, BOARD.high)];
          const [left, right] = [u0 + (u1 - u0) * f0, u0 + (u1 - u0) * f1];
          boards.push(...p, ...q, ...r, ...p, ...r, ...t);
          uvs.push(left, v0, right, v0, right, v1, left, v0, right, v1, left, v1);
        }
      }

  const frame = new THREE.Mesh(posts.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }));
  frame.name = 'Fence';
  return [frame, wire(net, mesh), signs(boards, uvs)];
}

function geometryOf(positions: number[], uvs: number[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

/** Wire mesh. The wires run into an even, faint grey from a few metres away, so that it never hides the cars. */
function wire(positions: number[], uvs: number[]): THREE.Mesh {
  const material = new THREE.MeshBasicMaterial({ color: '#6b7278', transparent: true, depthWrite: false, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWire;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWire = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWire;')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        vec2 cell = vWire / 0.12;
        vec2 size = max(fwidth(cell), 1e-4);
        vec2 off = abs(fract(cell) - 0.5);
        vec2 line = clamp((off - 0.44) / size + 0.5, 0.0, 1.0);
        float near = 1.0 - smoothstep(0.15, 0.45, max(size.x, size.y));
        diffuseColor.a = mix(0.17, max(line.x, line.y) * 0.8, near);
        // A camera right behind the fence looks through it.
        diffuseColor.a *= smoothstep(2.0, 9.0, 1.0 / gl_FragCoord.w);`,
      );
  };
  const mesh = new THREE.Mesh(geometryOf(positions, uvs), material);
  mesh.name = 'Fence';
  return mesh;
}

/** The mesh that boards.ts paints. */
export function signs(positions: number[], uvs: number[]): THREE.Mesh {
  const mesh = new THREE.Mesh(geometryOf(positions, uvs), new THREE.MeshStandardMaterial({
    roughness: 0.8,
    side: THREE.DoubleSide,
    // They lie almost in the face of the wall.
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }));
  mesh.name = BOARDS;
  mesh.receiveShadow = true;
  return mesh;
}

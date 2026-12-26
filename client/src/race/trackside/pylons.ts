/**
 * Power lines: lattice pylons where they really stand, as high as the real ones, and the wires between them. Their shape is
 * the usual one of a French 225 kV line, two arms around an opening for the middle wire, as on a photo at Dijon.
 */
import * as THREE from 'three';
import { FlatBuilder, type Frame, Site, type V3 } from './build';
import type { Room } from './room';

/** x, z and height of each pylon of a line, in order. */
export type PowerLine = readonly (readonly number[])[];

const STEEL = '#8d979b';
const GLASS = '#5f7f78';
/** Half the foot of a pylon, and half its waist (m). */
const FOOT = 3.1;
const WAIST = 0.8;
/** Shares of the height: the waist, the beam across the top, and its lower edge. */
const LEVELS = { waist: 0.62, under: 0.83, beam: 0.88 };
/** Half the beam, half the opening under it, and the horns with the lightning wires (m). */
const BEAM = 8.2;
const ARMS = 5;
const PHASES = [-7.6, 0, 7.6];
/** The insulators hang this far down (m). */
const HANG = 2.6;
/** How tight the wires are: the usual pull on them, divided by the weight of a metre (m). And the most they may hang through (m). */
const TIGHT = 1900;
const MOST = 30;
const PIECES = 14;

/** Keeps other things off the feet. */
export function takePylons(lines: readonly PowerLine[], room: Room): void {
  for (const line of lines) for (const [x, z] of line) room.take(x!, z!, FOOT + 1);
}

export function buildPylons(lines: readonly PowerLine[], heightAt: (x: number, z: number) => number): THREE.Object3D[] {
  if (lines.length === 0) return [];
  const faces = new FlatBuilder();
  const wires: number[] = [];
  for (const line of lines) {
    const ends = line.map((pylon, i) => {
      const [x, z, high] = pylon as [number, number, number];
      const [before, after] = [line[i - 1] ?? pylon, line[i + 1] ?? pylon];
      const [dx, dz] = [after[0]! - before[0]!, after[1]! - before[1]!];
      const l = Math.hypot(dx, dz);
      // Its front, `u`, runs across the line.
      const frame: Frame = { x, z, dirX: -dz / l, dirZ: dx / l };
      return pylonAt(new Site(frame, faces, heightAt), high);
    });
    ends.slice(1).forEach((to, i) => ends[i]!.forEach((from, k) => hang(from, to[k]!, wires)));
  }
  const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
  mesh.name = 'Pylons';
  mesh.castShadow = true;
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
  const thin = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: '#59656b', transparent: true, opacity: 0.55 }));
  thin.name = 'Wires';
  return [mesh, thin];
}

/** Returns where the wires hang: three with current, and two against lightning. */
function pylonAt(s: Site, high: number): V3[] {
  const foot = s.g(0, 0);
  const y = (share: number) => foot + high * share;
  const [waist, under, beam] = [y(LEVELS.waist), y(LEVELS.under), y(LEVELS.beam)];
  const beamAt = (from: V3, to: V3, thick = 0.2) => s.beam(from, to, thick, STEEL);

  // Four legs up to the waist, with crosses between them.
  const half = (h: number) => FOOT + ((WAIST - FOOT) * (h - foot)) / (waist - foot);
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  const levels = [0, 0.16, 0.3, 0.42, 0.53, LEVELS.waist].map(y);
  corners.forEach(([a, b], k) => {
    const [c, d] = corners[(k + 1) % 4]!;
    beamAt([a * FOOT, b * FOOT, foot - 1], [a * WAIST, b * WAIST, waist], 0.34);
    levels.slice(1).forEach((h, i) => {
      const [low, wide, narrow] = [levels[i]!, half(levels[i]!), half(h)];
      beamAt([a * wide, b * wide, low], [c * narrow, d * narrow, h]);
      beamAt([c * wide, d * wide, low], [a * narrow, b * narrow, h]);
    });
  });
  // Two arms apart, a beam across them, and a horn on each.
  for (const side of [-1, 1]) {
    for (const v of [-WAIST, WAIST]) {
      beamAt([side * WAIST, v, waist], [side * (ARMS + 0.7), v, under], 0.28);
      beamAt([side * 0.1, v, waist], [side * (ARMS - 0.9), v, under], 0.28);
      for (const t of [0.25, 0.5, 0.75]) {
        const h = waist + (under - waist) * t;
        beamAt([side * (WAIST + (ARMS + 0.7 - WAIST) * t), v, h], [side * (0.1 + (ARMS - 1) * Math.min(1, t + 0.2)), v, waist + (under - waist) * Math.min(1, t + 0.2)]);
      }
      beamAt([side * (ARMS + 0.7), v, beam], [side * ARMS, 0, y(1)]);
      beamAt([side * (ARMS - 0.9), v, beam], [side * ARMS, 0, y(1)]);
      beamAt([side * ARMS, v, under], [side * BEAM, 0, beam - 0.3]);
    }
  }
  for (const v of [-WAIST, WAIST]) {
    beamAt([-BEAM, v * 0.3, beam], [BEAM, v * 0.3, beam], 0.24);
    beamAt([-ARMS, v, under], [ARMS, v, under], 0.24);
    for (let u = -ARMS, k = 0; u < ARMS - 0.1; u += ARMS / 3, k++) beamAt([u, v, k % 2 ? beam : under], [u + ARMS / 3, v, k % 2 ? under : beam]);
  }
  for (const u of PHASES) s.box(u, 0, beam - 0.2 - HANG, [0.24, 0.24, HANG], GLASS);
  return [...PHASES.map((u) => s.p(u, 0, beam - 0.2 - HANG)), s.p(-ARMS, 0, y(1)), s.p(ARMS, 0, y(1))];
}

function hang(from: V3, to: V3, out: number[]): void {
  const long = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const deep = Math.min(MOST, long ** 2 / (8 * TIGHT));
  const at = (t: number) => from.map((p, axis) => p + (to[axis]! - p) * t - (axis === 1 ? 4 * deep * t * (1 - t) : 0));
  for (let i = 0; i < PIECES; i++) out.push(...at(i / PIECES), ...at((i + 1) / PIECES));
}

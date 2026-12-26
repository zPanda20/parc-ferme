/** Woods along the lap and around the circuit. After RallyX Manager (src/track/trackScene.ts). */
import type { Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { createRng } from '../../../../shared/rng';
import type { Palette } from './looks';
import type { Room } from './room';
import type { V3 } from './build';

/** Trees keep this far from every road (m). */
const CLEARING = 24;
/** Along the lap they are thickest as far as this from the road, and thin out beyond. */
const NEAR = 170;
const FAR = 420;
/** Places tried per kilometre of lap, and per square kilometre around it. */
const PER_KM = 620;
const PER_KM2 = 160;
const MOST = 9000;

const PINE_BARK = new THREE.Color('#7d5f4c');
const PINE_GREEN = ['#3e5a33', '#47643a', '#36502e'].map((c) => new THREE.Color(c));

export interface Tree {
  x: number;
  z: number;
  size: number;
  round: boolean;
  /** Deep in the woods: no trunk, which nobody sees, and a wider crown, so that fewer trees fill the wood. */
  bare?: boolean;
  /** Far from the track, so drawn with fewer faces: 1 for some, 2 for the least. */
  far?: 1 | 2;
  /** An umbrella pine: a flat crown on a long bare trunk. */
  umbrella?: boolean;
  /** Out of sight from every race camera: not drawn, but the others look as they would with it. */
  unseen?: boolean;
}

export function plantTrees(track: Track, room: Room, { woods, round }: Palette): Tree[] {
  const rng = createRng(5);
  const { main } = track.paths;
  const [x0, z0, x1, z1] = track.bounds();
  const [wide, deep] = [x1 - x0 + 2 * FAR, z1 - z0 + 2 * FAR];
  const trees: Tree[] = [];
  const plant = (x: number, z: number) => {
    // In clumps, with open ground between them.
    const clump = 0.5 + 0.5 * Math.sin(x / 47 + 2 * Math.sin(z / 83)) * Math.cos(z / 39 - 1);
    const [size, kind, luck] = [0.7 + rng() * 0.7, rng(), rng()];
    if (luck > (0.12 + clump * 0.6) * woods) return;
    if (room.fromRoad(x, z, CLEARING) < CLEARING || !room.free(x, z, 3)) return;
    trees.push({ x, z, size, round: kind < round });
  };
  for (let i = 0; i < Math.min(MOST, (main.length / 1000) * PER_KM); i++) {
    const [s, side, off] = [rng() * main.length, rng() < 0.5 ? -1 : 1, rng()];
    plant(...main.pointAt(s, side * (CLEARING + 6 + off * off * NEAR)));
  }
  for (let i = 0; i < Math.min(MOST, ((wide * deep) / 1e6) * PER_KM2); i++)
    plant(x0 - FAR + rng() * wide, z0 - FAR + rng() * deep);
  return trees;
}

/** A gum tree: a bare pale trunk that forks, with a loose cloud of leaves on each limb. */
function gumTree(): { wood: THREE.BufferGeometry; leaves: THREE.BufferGeometry } {
  const limb = (from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number) => {
    const way = to.clone().sub(from);
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize());
    return new THREE.CylinderGeometry(r1, r0, way.length(), 4, 1, true).applyQuaternion(turn).translate(...from.clone().add(to).multiplyScalar(0.5).toArray()).toNonIndexed();
  };
  const fork = new THREE.Vector3(0.2, 3.6, 0);
  const tips = [[-2, 7.2, 0.5, 2], [1.9, 8.2, -0.7, 2.2], [0.5, 6.6, 2, 1.7]] as const;
  const wood = [limb(new THREE.Vector3(0, -0.5, 0), fork, 0.36, 0.26)];
  const leaves: THREE.BufferGeometry[] = [];
  for (const [x, y, z, r] of tips) {
    wood.push(limb(fork, new THREE.Vector3(x, y, z), 0.2, 0.09));
    leaves.push(new THREE.IcosahedronGeometry(r, 0).scale(1.15, 0.62, 1.15).translate(x, y + 0.5, z));
  }
  return { wood: joined(wood), leaves: joined(leaves) };
}

/** Pines as along the avenues of Rome, which lose their lower branches. */
function umbrellaPine(): { wood: THREE.BufferGeometry; leaves: THREE.BufferGeometry } {
  const trunk = new THREE.CylinderGeometry(0.2, 0.42, 10.4, 5, 1, true).translate(0, 4.6, 0).toNonIndexed();
  const lump = (x: number, y: number, z: number, r: number) => new THREE.IcosahedronGeometry(r, 0).scale(1.2, 0.5, 1.2).translate(x, y, z);
  return { wood: trunk, leaves: joined([lump(0.3, 11, 0, 4), lump(-2.4, 10.4, 1.1, 2.5), lump(1.6, 10.5, -2.3, 2.6)]) };
}

function joined(parts: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const all = parts.flatMap((part) => [...part.attributes.position!.array]);
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(all, 3));
}

/** A round crown of few faces, for far away: two rings of `sides` corners, turned from each other, about as wide and high as the ball that stands for it nearby. */
function roughCrown(ball: THREE.BufferGeometry, sides: number): THREE.BufferGeometry {
  ball.computeBoundingBox();
  const { min, max } = ball.boundingBox!;
  const at = (k: number, up: 0 | 1): V3 => {
    const a = ((k + up / 2) / sides) * 2 * Math.PI;
    const r = max.x * (up ? 0.86 : 1.02);
    return [Math.cos(a) * r, min.y + (max.y - min.y) * (up ? 0.95 : 0.2), Math.sin(a) * r];
  };
  const faces: V3[] = [];
  for (let k = 0; k < sides; k++) faces.push(at(k, 0), at(k, 1), at(k + 1, 0), at(k, 1), at(k + 1, 1), at(k + 1, 0));
  // Closed above and below.
  for (let k = 1; k + 1 < sides; k++) faces.push(at(0, 1), at(k + 1, 1), at(k, 1), at(0, 0), at(k, 0), at(k + 1, 0));
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(faces.flat(), 3));
}

/** Where a map square of trees starts, so that those out of the picture aren't drawn (m). */
const PLOT = 500;

export function drawTrees(track: Pick<Track, 'heightAt'>, trees: readonly Tree[], { trees: greens, tall, gums, full }: Palette): THREE.Mesh[] {
  const rng = createRng(6);
  const cone = new THREE.ConeGeometry(2.7, 8.6, 6, 1, true).translate(0, 5.1, 0).toNonIndexed();
  const crown = full
    ? new THREE.IcosahedronGeometry(3.7, 0).scale(1.02, 1.08, 1.02).translate(0, 5.4, 0)
    : new THREE.IcosahedronGeometry(3.2, 0).scale(1.02, 0.86, 1.02).translate(0, 5.9, 0);
  const trunk = new THREE.CylinderGeometry(0.26, 0.36, 4.4, 4, 1, true).translate(0, 1.7, 0).toNonIndexed();
  const spike = new THREE.ConeGeometry(0.42, 6.4, 3, 1, true).translate(0, 2.7, 0).toNonIndexed();
  const rough = [roughCrown(crown, 5), roughCrown(crown, 3)] as const;
  const bark = new THREE.Color(gums ? '#d9cdb8' : '#6b5a45');
  const gum = gums ? gumTree() : null;
  const pine = trees.some(({ umbrella }) => umbrella) ? umbrellaPine() : null;
  const plots = new Map<string, { positions: number[]; colours: number[] }>();
  for (const { x, z, size, round, bare, far, umbrella, unseen } of trees) {
    const key = `${Math.floor(x / PLOT)},${Math.floor(z / PLOT)}`;
    let plot = plots.get(key);
    if (!plot) plots.set(key, (plot = { positions: [], colours: [] }));
    const y = track.heightAt(x, z);
    const [turn, high] = [rng() * Math.PI, size * (0.9 + rng() * 0.3) * tall];
    const wide = bare ? size * 1.4 : size;
    const [c, s] = [Math.cos(turn) * wide, Math.sin(turn) * wide];
    const leaves = new THREE.Color(greens[Math.floor(rng() * greens.length)]);
    if (unseen) continue;
    const add = (part: THREE.BufferGeometry, colour: THREE.Color) => {
      const p = part.attributes.position!;
      for (let i = 0; i < p.count; i++) {
        const [px, py, pz] = [p.getX(i), p.getY(i), p.getZ(i)];
        plot.positions.push(x + px * c + pz * s, y + py * high, z - px * s + pz * c);
        plot.colours.push(colour.r, colour.g, colour.b);
      }
    };
    if (pine && umbrella) {
      add(pine.wood, PINE_BARK);
      add(pine.leaves, PINE_GREEN[Math.floor(rng() * PINE_GREEN.length)]!);
      continue;
    }
    if (gum) {
      add(gum.wood, bark);
      add(gum.leaves, leaves);
      continue;
    }
    if (!bare) add(far ? spike : trunk, bark);
    add(!round ? cone : far ? rough[far - 1]! : crown, leaves);
  }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 });
  return [...plots.values()].map(({ positions, colours }) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'Trees';
    mesh.castShadow = true;
    return mesh;
  });
}

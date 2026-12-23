/** What stands around the engine's plain track model: the pit lane's walls and garages, kerbs, a mown verge, a chequered line and trees. Flat-shaded. */
import { roadLift, type Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from '../../../shared/rng';
import { buildPitLane } from './pitLane';

export const GRASS = '#66794f';
const VERGE = '#7f8c62';
const VERGE_WIDTH = 9;
const VERGE_BEND = 4;
const KERB_WIDTH = 1.4;
const KERB_LENGTH = 3;
/** Stretches that are tighter than this radius on average, over this many metres either way, get kerbs. */
const KERB_RADIUS = 130;
const KERB_REACH = 16;
/** The engine draws the lap this far above the ground. */
const ROAD = roadLift('main');
/** Trees grow this far around the circuit, and keep this far from the road (metres). */
const WOODS = 420;
const CLEARING = 24;

export interface Scenery {
  group: THREE.Group;
  /** What cameras can't see through. */
  solids: Solid[];
}

export function buildScenery(track: Track): Scenery {
  const { main } = track.paths;
  const half = main.width / 2;
  const others = track.routes.filter((id) => id !== 'main').map((id) => track.paths[id]!);
  /** Where another road, such as the pit lane, runs over the edge of the lap. */
  const crossed = (s: number, lateral: number) => {
    const [x, z] = main.pointAt(main.wrap(s), lateral);
    return others.some((road) => road.project(x, z).dist < road.width / 2 + 1);
  };
  const group = new THREE.Group();

  // Grass to the horizon, under the ground the engine draws.
  const land = new THREE.Mesh(
    new THREE.PlaneGeometry(40_000, 40_000).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: GRASS, roughness: 1 }),
  );
  land.name = 'Land';
  land.renderOrder = -2;
  let lowest = Infinity;
  for (let i = 0; i < main.count; i += 10) lowest = Math.min(lowest, track.heightAt(main.xs[i]!, main.zs[i]!));
  land.position.y = lowest - 1;

  const kerb = (s: number) => {
    let turn = 0;
    for (let d = -KERB_REACH; d <= KERB_REACH; d += 2) turn += main.ks[main.indexAt(main.wrap(s + d))]!;
    if (Math.abs(turn) / (KERB_REACH + 1) < 1 / KERB_RADIUS) return null;
    return Math.floor(s / KERB_LENGTH) % 2 ? '#c93434' : '#efeee9';
  };
  const woods = trees(track);
  const pits = buildPitLane(track);
  group.add(
    land,
    // In two parts each, to follow the ground.
    strip(track, [-half - VERGE_WIDTH, 0], [-half - VERGE_BEND, 0], (s) => (crossed(s, -half - 2) ? null : VERGE)),
    strip(track, [-half - VERGE_BEND, 0], [-half, ROAD - 0.02], (s) => (crossed(s, -half - 2) ? null : VERGE)),
    strip(track, [half, ROAD - 0.02], [half + VERGE_BEND, 0], (s) => (crossed(s, half + 2) ? null : VERGE)),
    strip(track, [half + VERGE_BEND, 0], [half + VERGE_WIDTH, 0], (s) => (crossed(s, half + 2) ? null : VERGE)),
    strip(track, [-half - KERB_WIDTH, ROAD], [-half, ROAD], (s) => (crossed(s, -half) ? null : kerb(s))),
    strip(track, [half, ROAD], [half + KERB_WIDTH, ROAD], (s) => (crossed(s, half) ? null : kerb(s))),
    chequers(track),
    woods,
    pits.group,
  );
  const { position } = woods.geometry.attributes;
  return { group, solids: [{ positions: position!.array, index: null }, ...pits.solids] };
}

/** An edge of a strip: metres right of the centreline, and metres above the ground. */
type Edge = [lateral: number, up: number];

/** A band along the lap between two edges, left one first. `colour` null leaves a gap. */
function strip(track: Track, left: Edge, right: Edge, colour: (s: number) => string | null): THREE.Mesh {
  const { main } = track.paths;
  const steps = Math.round(main.length / (KERB_LENGTH / 2));
  const positions: number[] = [];
  const colours: number[] = [];
  const c = new THREE.Color();
  for (let i = 0; i < steps; i++) {
    const [a, b] = [(i * main.length) / steps, ((i + 1) * main.length) / steps];
    const hex = colour(a);
    if (!hex) continue;
    c.set(hex);
    const [p, q, r, t] = [onLap(track, a, left), onLap(track, a, right), onLap(track, b, left), onLap(track, b, right)];
    positions.push(...p, ...q, ...r, ...r, ...q, ...t);
    for (let v = 0; v < 6; v++) colours.push(c.r, c.g, c.b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }),
  );
  mesh.receiveShadow = true;
  return mesh;
}

/** The lap as one plain band, for the view from so high up that the road itself is too thin to see. */
export function lapBand(track: Track, width: number): THREE.Mesh {
  return strip(track, [-width / 2, 6], [width / 2, 6], () => '#23262b');
}

function onLap(track: Track, s: number, [lateral, up]: Edge): [number, number, number] {
  const { main } = track.paths;
  const at = main.wrap(s);
  const [x, z] = main.pointAt(at, lateral);
  return [x, track.heightOn('main', at, x, z) + up, z];
}

function chequers(track: Track): THREE.Mesh {
  const { main } = track.paths;
  const squares = Math.round(main.width);
  const paint = ['#f4f3ee', '#17181a'].map((c) => new THREE.Color(c));
  const positions: number[] = [];
  const colours: number[] = [];
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < squares; i++) {
      const left = i - squares / 2;
      const [p, q, r, t] = [[row, left], [row, left + 1], [row + 1, left], [row + 1, left + 1]].map(([s, d]) =>
        onLap(track, s!, [d!, ROAD + 0.04]),
      );
      positions.push(...p!, ...q!, ...r!, ...r!, ...q!, ...t!);
      for (let v = 0; v < 6; v++) colours.push(...paint[(i + row) % 2]!.toArray());
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}

/** One mesh for all of them: a draw call, and the cameras know what they hide. */
function trees(track: Track): THREE.Mesh {
  const rng = createRng(5);
  const [x0, z0, x1, z1] = track.bounds();
  const cone = new THREE.ConeGeometry(4, 11, 6).toNonIndexed();
  const tint = new THREE.Color();
  const all: THREE.BufferGeometry[] = [];
  for (let tries = 0; tries < 1500; tries++) {
    const x = x0 - WOODS + rng() * (x1 - x0 + 2 * WOODS);
    const z = z0 - WOODS + rng() * (z1 - z0 + 2 * WOODS);
    const [size, turn, shade] = [0.7 + rng() * 0.9, rng() * 6, rng()];
    if (track.roadDistance(x, z) < CLEARING) continue;
    const tree = cone.clone().scale(size, size, size).rotateY(turn).translate(x, track.heightAt(x, z) + 5 * size, z);
    tint.setHSL(0.29 + shade * 0.05, 0.28, 0.24 + shade * 0.08);
    const colours = new Float32Array(tree.attributes.position!.count * 3);
    for (let i = 0; i < colours.length; i += 3) tint.toArray(colours, i);
    tree.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    all.push(tree);
  }
  return new THREE.Mesh(
    mergeGeometries(all),
    new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }),
  );
}

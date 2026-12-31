/**
 * The ground of a track. The engine's own is an even grid, which gets too coarse on a long track:
 * hills poke through the road. This one is fine along the road and coarse everywhere else.
 */
import type { Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { hash2 } from './trackside/build';

const COARSE = 24;
/** Fine squares along the side of a coarse one. */
const SPLIT = 8;
const FINE = COARSE / SPLIT;
/** Ground this near the edge of a road is fine (metres): past the barriers. */
const NEAR = 21;
/** It stays under the verge, which scenery.ts draws as far as the barriers, and comes up behind it. */
const VERGE = 16;
/** How far the ground goes past the circuit. */
const MARGIN = 280;
/** The shades of grass fade over this far from the edge (m). */
const EDGE = 180;
/** Coarse squares along the side of the biggest one, where `farAt` allows it, and how far the ground may be off then (m). */
const BIGGEST = 8;
const FLAT = 0.15;
/** How far the ground stays under a road, and under everything else. */
const UNDER_ROAD = 0.4;
const UNDER_REST = 0.05;
/** Right beside a road (m), the ground rises no steeper than this, or its triangles would cut into the road. */
const FOOT = FINE * Math.SQRT2;
const FOOT_SLOPE = 0.35;
/** Half a fine square to each side. */
const AROUND = [[FINE / 2, 0], [-FINE / 2, 0], [0, FINE / 2], [0, -FINE / 2]] as const;

/** Ground that isn't simply the track's own: a shore, or a town. */
export interface GroundShape {
  bounds: [x0: number, z0: number, x1: number, z1: number];
  heightAt: (x: number, z: number) => number;
  /** Height of the plain all around, if not just under the lap. */
  plain?: number;
  /** Is the ground fine around here, even without a road? */
  fineAt: (x: number, z: number) => boolean;
  /** Where another mesh takes the place of the ground, such as the banks of a cutting. */
  gapAt?: (x: number, z: number) => boolean;
  /** Is this so far away that flat ground of one kind can be drawn in big squares? */
  farAt?: (x: number, z: number) => boolean;
  /** What covers the ground there, for `farAt`: a big square has one kind only. */
  kindAt?: (x: number, z: number) => number;
  /** How far such a square may be off the real ground (m), if not FLAT. */
  offAt?: number;
  /** @param grain a random number from 0 to 1 for this place */
  colourAt: (x: number, z: number, grain: number, out: THREE.Color) => THREE.Color;
  /** The ground ready made, for a place that needs far fewer triangles than buildGround would draw: it is used as it is. */
  mesh?: THREE.Mesh;
}

/** A point on a road's centreline, with half the road's width. */
type RoadPoint = [x: number, z: number, half: number];

/** @param grass its shades, which run into each other from triangle to triangle */
export function buildGround(track: Track, grass: readonly string[], shape: GroundShape | null = null): THREE.Mesh {
  const [x0, z0, x1, z1] = track.bounds();
  const [left, top, right, bottom] = shape?.bounds ?? [x0 - MARGIN, z0 - MARGIN, x1 + MARGIN, z1 + MARGIN];
  const columns = Math.ceil((right - left) / COARSE);
  const rows = Math.ceil((bottom - top) / COARSE);
  const heightAt = shape?.heightAt ?? ((x: number, z: number) => track.heightAt(x, z));

  /** The road points near each fine square of the coarse grid; the other squares aren't in it. */
  const roads = new Map<number, RoadPoint[]>();
  for (const path of [...track.routes.map((id) => track.paths[id]!), ...Object.values(track.otherRoads)]) {
    for (let i = 0; i < path.count; i++) {
      const half = path.halves[i]!;
      const reach = half + NEAR;
      const [x, z] = [path.xs[i]!, path.zs[i]!];
      const from = [Math.floor((x - reach - left) / COARSE), Math.floor((z - reach - top) / COARSE)] as const;
      const to = [Math.floor((x + reach - left) / COARSE), Math.floor((z + reach - top) / COARSE)] as const;
      for (let row = from[1]; row <= to[1]; row++)
        for (let column = from[0]; column <= to[0]; column++) {
          const key = row * columns + column;
          let points = roads.get(key);
          if (!points) roads.set(key, (points = []));
          points.push([x, z, half]);
        }
    }
  }

  if (shape)
    for (let row = 0; row < rows; row++)
      for (let column = 0; column < columns; column++) {
        const key = row * columns + column;
        if (!roads.has(key) && shape.fineAt(left + (column + 0.5) * COARSE, top + (row + 0.5) * COARSE)) roads.set(key, []);
      }

  const positions: number[] = [];
  const index: number[] = [];
  const vertex = (x: number, y: number, z: number) => positions.push(x, y, z) / 3 - 1;
  const square = (a: number, b: number, c: number, d: number) => index.push(a, c, b, b, c, d);

  const corners = new Map<number, number>();
  const cornerY = new Map<number, number>();
  const heightAtCorner = (column: number, row: number) => {
    const key = row * (columns + 1) + column;
    let y = cornerY.get(key);
    if (y === undefined) {
      const [x, z] = [left + column * COARSE, top + row * COARSE];
      // Each corner belongs to four squares. The road may be near any of them.
      const near = [key - row, key - row - 1, key - row - columns, key - row - columns - 1];
      y = Math.min(...near.map((square) => under(heightAt, roads.get(square), x, z)));
      cornerY.set(key, y);
    }
    return y;
  };
  const corner = (column: number, row: number) => {
    const key = row * (columns + 1) + column;
    let v = corners.get(key);
    if (v === undefined)
      corners.set(key, (v = vertex(left + column * COARSE, heightAtCorner(column, row), top + row * COARSE)));
    return v;
  };

  // Far away, flat ground in squares as big as they can be, the biggest first.
  const covered = new Set<number>();
  /** Corners along the side of a big square lie on it, so that there are no gaps. */
  const onSide = new Set<number>();
  const merge = (column: number, row: number, size: number): void => {
    const cells: number[] = [];
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) cells.push((row + j) * columns + column + i);
    if (cells.some((key) => covered.has(key) || roads.has(key))) return;
    const place = (i: number, j: number) => [left + (column + i) * COARSE, top + (row + j) * COARSE] as const;
    const kind = shape!.kindAt!(...place(0, 0));
    const [nw, ne, sw, se] = [heightAtCorner(column, row), heightAtCorner(column + size, row), heightAtCorner(column, row + size), heightAtCorner(column + size, row + size)];
    /** On the two triangles that square() draws. */
    const flat = (u: number, v: number) => (u + v <= 1 ? nw + (ne - nw) * u + (sw - nw) * v : se + (sw - se) * (1 - u) + (ne - se) * (1 - v));
    for (let j = 0; j <= size; j++)
      for (let i = 0; i <= size; i++) {
        if (!shape!.farAt!(...place(i, j)) || shape!.kindAt!(...place(i, j)) !== kind) return;
        if (Math.abs(heightAtCorner(column + i, row + j) - flat(i / size, j / size)) > (shape!.offAt ?? FLAT)) return;
      }
    for (let j = 0; j <= size; j++)
      for (let i = 0; i <= size; i++) {
        const key = (row + j) * (columns + 1) + column + i;
        if ((i % size && j % size) || (i % size === 0 && j % size === 0) || onSide.has(key)) continue;
        onSide.add(key);
        cornerY.set(key, flat(i / size, j / size));
      }
    for (const key of cells) covered.add(key);
    square(corner(column, row), corner(column + size, row), corner(column, row + size), corner(column + size, row + size));
  };
  if (shape?.farAt && shape.kindAt)
    for (let size = BIGGEST; size > 1; size /= 2)
      for (let row = 0; row + size <= rows; row += size) for (let column = 0; column + size <= columns; column += size) merge(column, row, size);

  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      const key = row * columns + column;
      if (covered.has(key)) continue;
      const points = roads.get(key);
      if (!points) {
        square(corner(column, row), corner(column + 1, row), corner(column, row + 1), corner(column + 1, row + 1));
        continue;
      }
      const coarseBeside = {
        left: !roads.has(key - 1),
        right: !roads.has(key + 1),
        above: !roads.has(key - columns),
        below: !roads.has(key + columns),
      };
      const [nw, ne, sw, se] = [
        heightAtCorner(column, row),
        heightAtCorner(column + 1, row),
        heightAtCorner(column, row + 1),
        heightAtCorner(column + 1, row + 1),
      ];
      const first = positions.length / 3;
      for (let j = 0; j <= SPLIT; j++)
        for (let i = 0; i <= SPLIT; i++) {
          const [x, z] = [left + column * COARSE + i * FINE, top + row * COARSE + j * FINE];
          const [u, v] = [i / SPLIT, j / SPLIT];
          let y: number;
          // Along a coarse square, follow its straight edge, or there would be a gap.
          if ((j === 0 && coarseBeside.above) || (j === 0 && i % SPLIT === 0)) y = nw + (ne - nw) * u;
          else if ((j === SPLIT && coarseBeside.below) || (j === SPLIT && i % SPLIT === 0)) y = sw + (se - sw) * u;
          else if (i === 0 && coarseBeside.left) y = nw + (sw - nw) * v;
          else if (i === SPLIT && coarseBeside.right) y = ne + (se - ne) * v;
          else y = under(heightAt, points, x, z);
          vertex(x, y, z);
        }
      for (let j = 0; j < SPLIT; j++)
        for (let i = 0; i < SPLIT; i++) {
          const a = first + j * (SPLIT + 1) + i;
          const [x, z] = [left + column * COARSE + i * FINE, top + row * COARSE + j * FINE];
          if (shape?.gapAt && [0, 1, 2, 3].some((k) => shape.gapAt!(x + (k & 1) * FINE, z + (k >> 1) * FINE))) continue;
          square(a, a + 1, a + SPLIT + 1, a + SPLIT + 2);
        }
    }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(shape ? painted(positions, shape) : patches(positions, grass, plainGrass(grass)), 3));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  // One colour for a whole triangle, without giving every triangle corners of its own. Where grass meets a
  // footpath or a beach that would make a saw edge, so there the colours run into each other.
  if (!shape) material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <color_pars_vertex>', 'flat varying vec4 vColor;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_pars_fragment>', 'flat varying vec4 vColor;');
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Ground';
  // Before what stands on it: see setView() in broadcast.ts.
  mesh.renderOrder = -1;
  mesh.receiveShadow = true;
  return mesh;
}

function painted(positions: readonly number[], shape: GroundShape): Float32Array {
  const colours = new Float32Array(positions.length);
  const c = new THREE.Color();
  for (let i = 0; i < positions.length; i += 3) {
    const [x, z] = [positions[i]!, positions[i + 2]!];
    shape.colourAt(x, z, hash2(Math.round(x * 4), Math.round(z * 4)), c).toArray(colours, i);
  }
  return colours;
}

/** The middle of the shades, for the land all around. */
export function plainGrass(grass: readonly string[]): THREE.Color {
  const plain = new THREE.Color(0, 0, 0);
  for (const shade of grass) plain.add(new THREE.Color(shade).multiplyScalar(1 / grass.length));
  return plain;
}

/** The shade of grass at a place. @param grain a random number from 0 to 1 for this place */
export function grassAt(x: number, z: number, grain: number, shades: readonly THREE.Color[], out: THREE.Color): THREE.Color {
  const patch = 0.5 + 0.5 * Math.sin(x / 53 + Math.cos(z / 41) * 2);
  const shade = THREE.MathUtils.clamp(patch * 0.8 + grain * 0.2, 0, 0.999) * (shades.length - 1);
  const i = Math.floor(shade);
  return out.lerpColors(shades[i]!, shades[i + 1]!, shade - i).multiplyScalar(0.98 + grain * 0.04);
}

/** A colour per corner, running into the plain one at the edge of the ground. The patches come from RallyX Manager (terrainColour() in src/track/trackScene.ts). */
function patches(positions: readonly number[], grass: readonly string[], plain: THREE.Color): Float32Array {
  const shades = grass.map((c) => new THREE.Color(c));
  const colours = new Float32Array(positions.length);
  const c = new THREE.Color();
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    [x0, x1] = [Math.min(x0, positions[i]!), Math.max(x1, positions[i]!)];
    [z0, z1] = [Math.min(z0, positions[i + 2]!), Math.max(z1, positions[i + 2]!)];
  }
  for (let i = 0; i < positions.length; i += 3) {
    const [x, z] = [positions[i]!, positions[i + 2]!];
    grassAt(x, z, hash2(Math.round(x * 4), Math.round(z * 4)), shades, c);
    const inside = Math.min(x - x0, x1 - x, z - z0, z1 - z);
    c.lerp(plain, 1 - Math.min(1, inside / EDGE));
    c.toArray(colours, i);
  }
  return colours;
}

/** The height of the mesh at (x, z). */
function under(heightAt: GroundShape['heightAt'], roads: RoadPoint[] | undefined, x: number, z: number): number {
  let y = heightAt(x, z) - dip(roads, x, z);
  // Under a road, nobody sees the ground: it takes the lowest height around, so that its triangles don't cut across a
  // crease in the road, such as the foot of a steep bank.
  if (roads?.some(([rx, rz, half]) => Math.hypot(x - rx, z - rz) < half))
    for (const [dx, dz] of AROUND) y = Math.min(y, heightAt(x + dx, z + dz) - UNDER_ROAD);
  // Below a cliff, such as between the two halves of a hairpin on a hillside.
  for (const [rx, rz, half] of roads ?? []) {
    const away = Math.hypot(x - rx, z - rz);
    if (away <= half || away > half + FOOT) continue;
    const edge = half / away;
    const road = heightAt(rx + (x - rx) * edge, rz + (z - rz) * edge);
    y = Math.min(y, road - UNDER_ROAD + (away - half) * FOOT_SLOPE);
  }
  return y;
}

/** How far under the real ground the mesh is at (x, z): most under a road, easing off beside it. */
function dip(roads: RoadPoint[] | undefined, x: number, z: number): number {
  let beside = Infinity;
  for (const [rx, rz, half] of roads ?? []) beside = Math.min(beside, Math.hypot(rx - x, rz - z) - half);
  const share = THREE.MathUtils.clamp((NEAR - beside) / (NEAR - VERGE), 0, 1);
  return UNDER_REST + (UNDER_ROAD - UNDER_REST) * share;
}

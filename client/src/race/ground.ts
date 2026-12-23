/**
 * The ground of a track. The engine's own is an even grid, which gets too coarse on a long track:
 * hills poke through the road. This one is fine along the road and coarse everywhere else.
 */
import type { Track } from 'race-manager-3d-engine';
import * as THREE from 'three';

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
/** How far the ground stays under a road, and under everything else. */
const UNDER_ROAD = 0.4;
const UNDER_REST = 0.05;

/** A point on a road's centreline, with half the road's width. */
type RoadPoint = [x: number, z: number, half: number];

export function buildGround(track: Track, colour: string): THREE.Mesh {
  const [x0, z0, x1, z1] = track.bounds();
  const [left, top] = [x0 - MARGIN, z0 - MARGIN];
  const columns = Math.ceil((x1 + MARGIN - left) / COARSE);
  const rows = Math.ceil((z1 + MARGIN - top) / COARSE);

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
      y = track.heightAt(x, z) - Math.max(...near.map((square) => dip(roads.get(square), x, z)));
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

  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      const key = row * columns + column;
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
          else y = track.heightAt(x, z) - dip(points, x, z);
          vertex(x, y, z);
        }
      for (let j = 0; j < SPLIT; j++)
        for (let i = 0; i < SPLIT; i++) {
          const a = first + j * (SPLIT + 1) + i;
          square(a, a + 1, a + SPLIT + 1, a + SPLIT + 2);
        }
    }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: colour, roughness: 1 }));
  mesh.name = 'Ground';
  // Before what stands on it: see setView() in broadcast.ts.
  mesh.renderOrder = -1;
  mesh.receiveShadow = true;
  return mesh;
}

/** How far under the real ground the mesh is at (x, z): most under a road, easing off beside it. */
function dip(roads: RoadPoint[] | undefined, x: number, z: number): number {
  let beside = Infinity;
  for (const [rx, rz, half] of roads ?? []) beside = Math.min(beside, Math.hypot(rx - x, rz - z) - half);
  const share = THREE.MathUtils.clamp((NEAR - beside) / (NEAR - VERGE), 0, 1);
  return UNDER_REST + (UNDER_ROAD - UNDER_REST) * share;
}

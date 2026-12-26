/**
 * A circuit round a lake, for those with one in tracks/country/ (made by tracks/source/country.py): the water, its pale
 * shore, the reeds between it and the lap, and the real hills for kilometres around. Beside the roads the land is the
 * track's own, and runs into the surveyed one behind the barriers.
 */
import type { Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import type { GroundShape } from './ground';
import { openWater } from './sea';
import { FlatBuilder, hash2, type V3 } from './trackside/build';
import { basinOf, type BasinMap } from './trackside/country';
import type { Palette } from './trackside/looks';
import type { Room } from './trackside/room';

/** The land is the track's own up to this far from a road, and the survey's from there on (m). */
const OWN = 22;
const SURVEYED = 58;
/** The same where the land is under the lake or its shore: at Zagaria that starts only 26 m from the road. */
const SUNK = 26;
/** From the water's edge outwards: how far the bare shore goes, at least and at most (m). */
const SHORE = [3, 13] as const;
/** The shore lies this far over the ground at least (m): between its corners the ground bends another way. */
const OVER_GROUND = 0.5;
/** The shallows along the edge (m). */
const SHALLOWS = 26;

const WATER = { deep: '#3f7288', shallow: '#74836f' };
const WET_SAND = new THREE.Color('#8f8263');
const DRY_SAND = new THREE.Color('#cdbd92');
/** Colours of what covers the ground, by its letter in the file. Grass has the palette's. */
const COVERS: Record<string, readonly [string, string]> = {
  w: ['#5d6a3c', '#6b7444'],
  v: ['#8c8a58', '#a19a6c'],
  o: ['#c39a5e', '#b98d52'],
  p: ['#8f6444', '#9b6e4c'],
  l: ['#6f8d45', '#7d994e'],
  r: ['#77713f', '#867b4a'],
};
/** Fields on the hills: stubble, ploughed earth, green wheat and dry grass, in patches about this wide (m). */
const FIELDS = ['#c2ab6c', '#b39a5d', '#9c9a56', '#8a9350', '#a67f52', '#b7a566', '#97934f'].map((c) => new THREE.Color(c));
const FIELD = 170;
const REEDS = ['#7c7d42', '#87814a', '#928650', '#9c8a55', '#a08c5c'].map((c) => new THREE.Color(c));
/** Reeds are drawn in squares of this size, so that those out of the picture aren't (m). */
const PLOT = 350;
const UP = new THREE.Vector3(0, 1, 0);
const FLAMINGOS = 40;

export interface Basin {
  ground: GroundShape;
  meshes: THREE.Mesh[];
  /** The reeds, wherever nothing else stands. */
  plant: (room: Room) => THREE.Mesh[];
  /** Lower than all the land. */
  bottom: number;
}

/** Null for a circuit without a lake. Otherwise `track` lies in this basin from now on: its heights are those of the land. */
export function buildBasin(track: Track, palette: Palette): Basin | null {
  const map = basinOf(track.def.id);
  if (!map) return null;
  const surveyed = hillHeights(map);
  const roads = roadsOf(track);
  const roadside = track.heightAt.bind(track);
  const heightAt = (x: number, z: number): number => {
    const away = roads(x, z);
    if (away <= OWN) return roadside(x, z);
    const land = surveyed(x, z);
    const from = land < map.lake.level ? SUNK : SURVEYED;
    if (away >= from) return land;
    return THREE.MathUtils.lerp(roadside(x, z), land, THREE.MathUtils.smoothstep(away, OWN, from));
  };
  track.heightAt = heightAt;

  const colourAt = painter(map, palette);
  const [near] = map.hills;
  const reach = ((Math.sqrt(near.heights.length) - 1) / 2) * near.size;
  const [mx, mz] = map.middle;
  const meshes = [water(map.lake, palette.sky), shore(map.lake, heightAt), hills(map, colourAt), flamingos(map.lake)];
  return {
    ground: { bounds: [mx - reach, mz - reach, mx + reach, mz + reach], heightAt, fineAt: () => false, colourAt },
    meshes,
    plant: (room) => reeds(map, heightAt, room),
    bottom: map.hills.reduce((low, { heights }) => heights.reduce((a, b) => Math.min(a, b / 10), low), Infinity),
  };
}

/** Metres to the edge of the nearest road, or Infinity where that is further than counts. */
function roadsOf(track: Track): (x: number, z: number) => number {
  const CELL = 40;
  const cells = new Map<number, [x: number, z: number, half: number][]>();
  const key = (i: number, j: number) => (i + 2000) * 4000 + j + 2000;
  const reach = Math.ceil((SURVEYED + 8) / CELL);
  for (const path of track.routes.map((id) => track.paths[id]!))
    // Every fourth point will do: they are about 2 m apart, and this only counts well away from the road.
    for (let i = 0; i < path.count; i += 4) {
      const [x, z] = [path.xs[i]!, path.zs[i]!];
      const k = key(Math.floor(x / CELL), Math.floor(z / CELL));
      const cell = cells.get(k);
      if (cell) cell.push([x, z, path.halves[i]!]);
      else cells.set(k, [[x, z, path.halves[i]!]]);
    }
  return (x, z) => {
    let nearest = Infinity;
    const [ci, cj] = [Math.floor(x / CELL), Math.floor(z / CELL)];
    for (let i = ci - reach; i <= ci + reach; i++)
      for (let j = cj - reach; j <= cj + reach; j++)
        for (const [rx, rz, half] of cells.get(key(i, j)) ?? []) nearest = Math.min(nearest, Math.hypot(x - rx, z - rz) - half);
    return nearest;
  };
}

/** The survey: from the finest squares that reach that far. */
function hillHeights({ middle: [mx, mz], hills: grids }: BasinMap): (x: number, z: number) => number {
  const sides = grids.map(({ heights }) => Math.sqrt(heights.length));
  return (x, z) => {
    for (const [g, { size, heights }] of grids.entries()) {
      const side = sides[g]!;
      const [u, v] = [(x - mx) / size + (side - 1) / 2, (z - mz) / size + (side - 1) / 2];
      if ((u < 0 || v < 0 || u > side - 1 || v > side - 1) && g < grids.length - 1) continue;
      const [i, j] = [u, v].map((t) => THREE.MathUtils.clamp(Math.floor(t), 0, side - 2)) as [number, number];
      const [a, b] = [THREE.MathUtils.clamp(u - i, 0, 1), THREE.MathUtils.clamp(v - j, 0, 1)];
      const at = (di: number, dj: number) => heights[(j + dj) * side + i + di]! / 10;
      return (at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b;
    }
    return 0;
  };
}

function painter({ middle: [mx, mz], hills: [{ size }], cover }: BasinMap, { grass }: Palette): GroundShape['colourAt'] {
  const shades = Object.fromEntries(Object.entries({ ...COVERS, '.': [grass[1]!, grass[3]!] }).map(([k, two]) => [k, two.map((c) => new THREE.Color(c))]));
  const half = (cover.length - 1) / 2;
  const one = new THREE.Color();
  return (x, z, grain, out) => {
    const [u, v] = [(x - mx) / size + half, (z - mz) / size + half];
    // The far hills, and what the map leaves open, are farmland.
    const [warpX, warpZ] = [x + 60 * Math.sin(z / 210), z + 60 * Math.sin(x / 260 + 1)];
    const field = FIELDS[Math.floor(hash2(Math.floor(warpX / FIELD), Math.floor(warpZ / (FIELD * 0.7))) * FIELDS.length)]!;
    const [i, j] = [Math.floor(u), Math.floor(v)];
    out.setRGB(0, 0, 0);
    for (const [di, dj] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      const share = (di ? u - i : 1 - u + i) * (dj ? v - j : 1 - v + j);
      if (share < 1e-6) continue;
      const kind = cover[j + dj]?.[i + di] ?? '.';
      one.lerpColors(shades[kind]![0]!, shades[kind]![1]!, grain);
      if (kind === '.') one.lerp(field, 0.75);
      out.add(one.multiplyScalar(share));
    }
    return out.multiplyScalar(0.97 + grain * 0.06);
  };
}

/** The hills beyond what ground.ts draws: larger squares the further away they are. */
function hills({ middle: [mx, mz], hills: grids }: BasinMap, colourAt: GroundShape['colourAt']): THREE.Mesh {
  const positions: number[] = [];
  const colours: number[] = [];
  const index: number[] = [];
  const c = new THREE.Color();
  for (let g = 1; g < grids.length; g++) {
    const { size, heights } = grids[g]!;
    const side = Math.sqrt(heights.length);
    const inner = grids[g - 1]!;
    const hole = (((Math.sqrt(inner.heights.length) - 1) / 2) * inner.size) / size;
    const half = (side - 1) / 2;
    const first = positions.length / 3;
    for (let j = 0; j < side; j++)
      for (let i = 0; i < side; i++) {
        const [x, z] = [mx + (i - half) * size, mz + (j - half) * size];
        positions.push(x, heights[j * side + i]! / 10 - 0.05, z);
        colourAt(x, z, hash2(i + g * 500, j), c).toArray(colours, colours.length);
      }
    for (let j = 0; j < side - 1; j++)
      for (let i = 0; i < side - 1; i++) {
        if (i >= half - hole && i < half + hole && j >= half - hole && j < half + hole) continue;
        const a = first + j * side + i;
        index.push(a, a + side, a + 1, a + 1, a + side, a + side + 1);
      }
  }
  const mesh = coloured(positions, colours, index);
  mesh.name = 'Hills';
  mesh.renderOrder = -1;
  return mesh;
}

function coloured(positions: number[], colours: number[], index: number[]): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
  mesh.receiveShadow = true;
  return mesh;
}

/** The point `out` metres outside the water's edge at corner `i` of the outline. */
function besideEdge({ outline }: BasinMap['lake'], i: number, out: number): [x: number, z: number] {
  const count = outline.length / 2;
  const at = (k: number) => [outline[((k + count) % count) * 2]!, outline[((k + count) % count) * 2 + 1]!] as const;
  const [[x, z], [px, pz], [nx, nz]] = [at(i), at(i - 1), at(i + 1)];
  const l = Math.hypot(nx - px, nz - pz);
  return [x + ((nz - pz) / l) * out, z - ((nx - px) / l) * out];
}

function water(lake: BasinMap['lake'], sky: string): THREE.Mesh {
  const count = lake.outline.length / 2;
  const [edge, inside] = [0, -SHALLOWS].map((out) => Array.from({ length: count }, (_, i) => besideEdge(lake, i, out))) as [[number, number][], [number, number][]];
  const positions = [...edge, ...inside].flatMap(([x, z]) => [x, 0, z]);
  const [shallow, deep] = [new THREE.Color(WATER.shallow), new THREE.Color(WATER.deep)];
  const colours = Array.from({ length: count * 2 }, (_, i) => (i < count ? shallow : deep).toArray()).flat();
  const index: number[] = [];
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    index.push(i, i + count, j, j, i + count, j + count);
  }
  const middle = THREE.ShapeUtils.triangulateShape(inside.map(([x, z]) => new THREE.Vector2(x, z)), []);
  for (const [a, b, c] of middle as [number, number, number][]) index.push(a + count, c + count, b + count);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setIndex(index);
  // Out of the wind between the hills, so the waves are low.
  const mesh = openWater(geometry, sky, { vertexColors: true, waves: 0.55 });
  mesh.position.y = lake.level;
  mesh.name = 'Lake';
  return mesh;
}

/** Bare earth along the water, then up to the reeds. */
function shore(lake: BasinMap['lake'], heightAt: (x: number, z: number) => number): THREE.Mesh {
  const { level, edge, bank } = lake;
  const count = edge.length;
  const [positions, colours, index]: [number[], number[], number[]] = [[], [], []];
  const reedy = new THREE.Color(COVERS.r![0]);
  for (let i = 0; i < count; i++) {
    const t = (i / count) * Math.PI * 2;
    const wide = THREE.MathUtils.mapLinear(Math.sin(t * 5 + 1) + Math.sin(t * 11) + Math.sin(t * 23 + 2), -3, 3, ...SHORE);
    const top = Math.max(level + 0.6, edge[i]! + 0.1);
    const rows: [out: number, y: number, colour: THREE.Color][] = [
      [-3, level - 0.5, WET_SAND],
      [0.8, level + 0.08, WET_SAND],
      [wide, level + 0.3, DRY_SAND],
      [wide + 3, level + 0.45, reedy],
      [(wide + 3 + bank) / 2, (level + 0.45 + top) / 2, reedy],
      [bank, top, reedy],
      [bank + 2, top - 2, reedy],
    ];
    for (const [out, y, colour] of rows) {
      const [x, z] = besideEdge(lake, i, out);
      // Over the ground, where that comes up sooner than the shore does.
      positions.push(x, out > 0 && out <= bank ? Math.max(y, heightAt(x, z) + OVER_GROUND) : y, z);
      colours.push(...colour.toArray());
    }
    const [a, b] = [i * rows.length, ((i + 1) % count) * rows.length];
    for (let k = 0; k + 1 < rows.length; k++) index.push(a + k, b + k, a + k + 1, a + k + 1, b + k, b + k + 1);
  }
  const mesh = coloured(positions, colours, index);
  mesh.name = 'Shore';
  return mesh;
}

/** Reeds, taller than a person: two ragged spikes of three faces for each place on the map. */
function reeds({ reeds: places, lake }: BasinMap, heightAt: (x: number, z: number) => number, room: Room): THREE.Mesh[] {
  const plots = new Map<string, FlatBuilder>();
  const c = new THREE.Color();
  for (let i = 0; i < places.length; i++) {
    const from = i - (i % 2);
    const [x, z] = [places[from]! + (hash2(i, 6) - 0.5) * 5, places[from + 1]! + (hash2(i, 7) - 0.5) * 5];
    if (!room.free(x, z, 2.5)) continue;
    const key = `${Math.floor(x / PLOT)},${Math.floor(z / PLOT)}`;
    let faces = plots.get(key);
    if (!faces) plots.set(key, (faces = new FlatBuilder()));
    const [r, turn, lean] = [2 + hash2(i, 1) * 1.3, hash2(i, 2) * Math.PI, hash2(i, 3) * 1.2 - 0.6];
    const y = Math.max(heightAt(x, z), lake.level) - 0.2;
    const top: V3 = [x + lean, y + 2 + hash2(i, 4) * 1.3, z + lean * 0.7];
    // In drifts: greener here, dry and brown there.
    const drift = 0.5 + 0.5 * Math.sin(x / 37 + 2 * Math.sin(z / 61));
    c.copy(REEDS[Math.min(REEDS.length - 1, Math.floor((drift * 0.75 + hash2(i, 5) * 0.25) * REEDS.length))]!);
    const corner = (k: number): V3 => [x + Math.cos(turn + (k * Math.PI * 2) / 3) * r, y, z + Math.sin(turn + (k * Math.PI * 2) / 3) * r];
    for (let k = 0; k < 3; k++) faces.tri(corner(k + 1), corner(k), top, c);
  }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  return [...plots.values()].map((faces) => {
    const geometry = faces.build();
    // Lit mostly from above, or they would look like rocks.
    const normals = geometry.attributes.normal as THREE.BufferAttribute;
    const n = new THREE.Vector3();
    for (let i = 0; i < normals.count; i++) normals.setXYZ(i, ...n.fromBufferAttribute(normals, i).multiplyScalar(0.4).add(UP).normalize().toArray());
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'Reeds';
    mesh.receiveShadow = true;
    return mesh;
  });
}

/** Some forty flamingos spend the winter on the lake at Pergusa. They stand in the shallows off the pits. */
function flamingos(lake: BasinMap['lake']): THREE.Mesh {
  const faces = new FlatBuilder();
  const [PINK, LEGS] = ['#e9a9a4', '#c9786f'];
  // The edge nearest the start line.
  let first = 0;
  const { outline, level } = lake;
  for (let i = 1; i < outline.length / 2; i++)
    if (Math.hypot(outline[i * 2]!, outline[i * 2 + 1]!) < Math.hypot(outline[first * 2]!, outline[first * 2 + 1]!)) first = i;
  for (let i = 0; i < FLAMINGOS; i++) {
    const [x, z] = besideEdge(lake, first + Math.floor(hash2(i, 61) * 7), -5 - hash2(i, 62) * 18);
    const yaw = hash2(i, 63) * Math.PI * 2;
    const [px, pz] = [Math.sin(yaw), Math.cos(yaw)];
    faces.box([x, level - 0.3, z], yaw, [0.06, 1.05, 0.06], LEGS);
    faces.box([x, level + 0.7, z], yaw, [0.34, 0.36, 0.75], PINK);
    faces.wall([x + px * 0.35, level + 0.85, z + pz * 0.35], [x + px * 0.5, level + 0.95, z + pz * 0.5], 0.75, 0.1, PINK);
  }
  const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
  mesh.name = 'Flamingos';
  return mesh;
}

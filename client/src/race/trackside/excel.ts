/**
 * The ExCeL in London, where part of the lap is indoors: the southern exhibition halls over the start, the pits and the
 * corners beside them, and the floor over the chicane under the main entrance. Its outline is from OpenStreetMap, and the
 * height, depth and spacing of the halls from ExCeL's own figures. Colours, lights and doorways are our own.
 */
import { barriersOf, type Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import { runoff } from '../../../../rules/openwheel/runoff';
import type { GroundShape } from '../ground';
import { createRng } from '../../../../shared/rng';
import { FlatBuilder, Site, type V3 } from './build';
import type { Roof } from './overpass';
import { letters } from './newYork';
import type { Room } from './room';
import { bleacherDepth, bleachers, screen } from './stands';
import { drawPeople } from './trackside';

/** The halls, from the start line: x to the east, z to the south. Their floor is level with it. */
export const HALLS = { west: -266, east: 318, north: -37.3, south: 49.7 };
/** The entrance's floor over turns 6 to 8. */
const ENTRANCE = { west: -309, east: -266.5, north: -66, south: -20 };

/** Metres up to the ceiling, and to the top of the roof. */
const CEILING = 10;
export const TOP = 13;
/** From one roof truss to the next: a hall is 23.4 m wide. */
const BAY = 23.4;
/** The doorways the lap goes through are this high, and this much wider than what is between its barriers (m). */
/** The covered way from the station to the entrance, beside the lap. It is level with the halls' floor. */
export const WALKWAY: Box = { west: -296, east: -286.6, north: -186, south: -66 };
const DOOR = { high: 5.5, spare: 0.8 };
const WALL = 0.5;
/** Walls go this far down (m), to the ground beside the raised road. */
const FOOTING = 8;
/** The entrance's floor, from its underside up. */
const SLAB = 1.2;
const PILLAR = 0.9;
/** A car this near the halls can be hidden behind them from above (m). */
const BESIDE = 16;
/** Within this of the halls' edge the ground is drawn finely (m). */
const EDGE = 14;

export const CLADDING = ['#7f868d', '#798087'];
export const ROOF = ['#d9dcdd', '#d0d4d6'];
const INSIDE = '#4a4f55';
const STEEL = '#8d949a';
const WHITE = '#f1f2f0';
const BLUE = '#1d4fc4';
const CONCRETE = '#aaa8a1';
const UNDERSIDE = '#77766f';
const FLOOR = [new THREE.Color('#85888a'), new THREE.Color('#7d8082')] as const;

type Box = typeof HALLS;
const within = ({ west, east, north, south }: Box, x: number, z: number, margin = 0) => x > west - margin && x < east + margin && z > north - margin && z < south + margin;

const atExcel = (track: Track) => track.def.id === 'london';

/** The masts on the roof: this far in from the edge of a hall, this far apart, how high, and how far their stays reach (m). Our own estimates. */
export const MASTS = { in: 17, apart: 46.8, high: 13, reach: 15 };

export function masts(faces: FlatBuilder, west: number, east: number, z: number): void {
  const { apart, high, reach } = MASTS;
  const count = Math.floor((east - west) / apart);
  for (let i = 0; i < count; i++) {
    const x = west + (east - west) * ((i + 0.5) / count);
    faces.box([x, TOP, z], 0, [0.6, high, 0.6], WHITE);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const)
      faces.wall([x, TOP + high - 0.6, z], [x + dx * reach * 0.8, TOP, z + dz * reach * 0.6], 0.2, 0.2, WHITE);
  }
}

/** The quay beside the raised road lies this low, and the ground under the water. */
const QUAY = -5;
const DOCK_BED = -8;
/** Where the road is up on a deck instead of on the ground (docklands.ts). */
const RAISED: Box = { west: -400, east: 372, north: -20, south: 130 };

/** The halls' level floor in the ground of the docks around them. Null for any other circuit. */
export function excelGround(track: Track, docks: (GroundShape & { toShore?: (x: number, z: number) => number }) | undefined): GroundShape | null {
  if (!docks || !atExcel(track)) return null;
  const { main } = track.paths;
  const barriers = barriersOf(track, runoff.width);
  const beside = (x: number, z: number) => {
    const { s, lateral } = main.project(x, z);
    return Math.abs(lateral) > (lateral > 0 ? barriers.right : barriers.left)[main.indexAt(s)]! + 0.2;
  };
  return {
    ...docks,
    heightAt: (x, z) => {
      if (within(HALLS, x, z)) return 0;
      const real = docks.heightAt(x, z);
      if (!within(RAISED, x, z) || real < QUAY || !beside(x, z)) return real;
      return docks.toShore!(x, z) < 0 ? DOCK_BED : QUAY;
    },
    fineAt: (x, z) => docks.fineAt(x, z) || (within(HALLS, x, z, EDGE) && !within(HALLS, x, z, -EDGE)),
    colourAt: (x, z, grain, out) => (within(HALLS, x, z) ? out.lerpColors(...FLOOR, grain) : docks.colourAt(x, z, grain, out)),
  };
}

export interface Excel extends Roof {
  meshes: THREE.Mesh[];
  solids: Solid[];
}

export function buildExcel(track: Track, room: Room): Excel | null {
  if (!atExcel(track)) return null;
  const { main } = track.paths;
  const barriers = barriersOf(track, runoff.width);
  /** Does the lap, with its barriers, go through here? */
  const onLap = (x: number, z: number, spare: number) => {
    const { s, lateral } = main.project(x, z);
    return Math.abs(lateral) < (lateral > 0 ? barriers.right : barriers.left)[main.indexAt(s)]! + spare;
  };

  const shell = new FlatBuilder();
  const lights = new FlatBuilder();
  const { west, east, north, south } = HALLS;
  const bays = Math.round((east - west) / BAY);
  const bay = (i: number) => west + ((east - west) * i) / bays;

  for (let i = 0; i < bays; i++) {
    const [a, b] = [bay(i), bay(i + 1)];
    shell.quad([a, TOP, north], [a, TOP, south], [b, TOP, south], [b, TOP, north], ROOF[i % 2]!);
    shell.quad([a, TOP - 1, north], [b, TOP - 1, north], [b, TOP - 1, south], [a, TOP - 1, south], INSIDE);
    if (i > 0) shell.wall([a, CEILING, north], [a, CEILING, south], TOP - 1 - CEILING, 0.5, STEEL);
    const middle = (a + b) / 2;
    for (let z = north + 8; z < south - 6; z += 12)
      for (const x of [middle - 5, middle + 5])
        lights.quad([x - 0.4, CEILING + 0.4, z], [x + 0.4, CEILING + 0.4, z], [x + 0.4, CEILING + 0.4, z + 7], [x - 0.4, CEILING + 0.4, z + 7], '#ffffff');
  }

  /** A wall with doorways where the lap goes through it, not where it only runs beside it. */
  const side = (from: [x: number, z: number], to: [x: number, z: number]) => {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const through = (x: number, z: number) => {
      const i = main.indexAt(main.project(x, z).s);
      return Math.abs(main.txs[i]! * (to[1] - from[1]) - main.tzs[i]! * (to[0] - from[0])) > long / 2;
    };
    const count = Math.round(long);
    const at = (i: number): [number, number] => [from[0] + ((to[0] - from[0]) * i) / count, from[1] + ((to[1] - from[1]) * i) / count];
    const open = Array.from({ length: count }, (_, i) => onLap(...at(i + 0.5), DOOR.spare) && through(...at(i + 0.5)));
    for (let i = 0, j = 0; i < count; i = j) {
      // In panels as wide as half a bay, and from one side of a doorway to the other.
      while (j < count && open[j] === open[i] && (open[i] || j - i < BAY / 2)) j++;
      const low = open[i] ? DOOR.high : -FOOTING;
      const place = (k: number): V3 => [at(k)[0], low, at(k)[1]];
      shell.wall(place(i), place(j), TOP + 0.6 - low, WALL, CLADDING[Math.round(i / (BAY / 2)) % 2]!);
    }
  };
  masts(shell, west, east, north + MASTS.in);
  masts(shell, west, east, south - MASTS.in);

  side([west, north], [east, north]);
  side([west, south], [east, south]);
  side([west, north], [west, south]);
  side([east, north], [east, south]);

  const entrance = new FlatBuilder();
  {
    const { west: w, east: e, north: n, south: s } = ENTRANCE;
    entrance.box([(w + e) / 2, -SLAB, (n + s) / 2], 0, [e - w, SLAB, s - n], CONCRETE);
    entrance.quad([w, -SLAB, n], [e, -SLAB, n], [e, -SLAB, s], [w, -SLAB, s], UNDERSIDE);
    const { west: a, east: b, north: c, south: d } = WALKWAY;
    const [x, z, wide, long] = [(a + b) / 2, (c + d) / 2, b - a, d - c];
    entrance.box([x, -1.1, z], 0, [wide, 1.1, long], CONCRETE);
    entrance.box([x, 0.9, z], 0, [wide - 0.6, 2.1, long], '#7f9bab');
    entrance.box([x, 3, z], 0, [wide, 0.6, long], WHITE);
    for (let at = c + 3; at < d; at += 9) for (const edge of [a + 0.4, b - 0.4]) entrance.box([edge, 0, at], 0, [0.25, 3, 0.25], WHITE);
  }
  const pillars = new FlatBuilder();
  for (let x = ENTRANCE.west + 2; x < ENTRANCE.east; x += 9)
    for (let z = ENTRANCE.north + 2; z < ENTRANCE.south; z += 10.5) {
      if (onLap(x, z, PILLAR + 0.4)) continue;
      const low = track.heightAt(x, z) - 1;
      pillars.box([x, low, z], 0, [PILLAR, -SLAB - low, PILLAR], CONCRETE);
    }

  const show = raceDay(track, barriers.right);

  for (const box of [HALLS, ENTRANCE])
    for (let x = box.west; x <= box.east; x += 10) for (let z = box.north; z <= box.south; z += 10) room.take(x, z, 8);

  const mesh = (faces: FlatBuilder, name: string, look: THREE.MeshStandardMaterialParameters = {}) => {
    const made = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, ...look }));
    made.name = name;
    return made;
  };
  const over = [mesh(shell, 'Halls'), mesh(lights, 'Hall lights', { emissive: '#ffffff' }), mesh(entrance, 'Entrance')];
  const under = mesh(pillars, 'Entrance pillars');
  for (const m of [over[0]!, over[2]!, under]) m.castShadow = m.receiveShadow = true;
  return {
    over,
    covers: (x, z) => within(HALLS, x, z, BESIDE) || within(ENTRANCE, x, z, 4) || within(WALKWAY, x, z, BESIDE),
    indoors: (x, y, z) => (within(HALLS, x, z) && y < TOP) || (within(ENTRANCE, x, z) && y < 0),
    meshes: [under, ...show],
    solids: [over[0]!, over[2]!, under].map(({ geometry }) => ({ positions: geometry.attributes.position!.array, index: null })),
  };
}

/** Stands beside the start straight, from one x to another. Their rows go up away from the road. */
const STANDS = [[196, 134], [128, 66], [60, -2], [-8, -70], [-76, -130]] as const;
const ROWS = 13;

/** Race day under the roof: stands across from the pits, a banner over the straight, screens, and strips of coloured light. Places are our own. */
function raceDay(track: Track, wall: ArrayLike<number>): THREE.Mesh[] {
  const { main } = track.paths;
  const faces = new FlatBuilder();
  const people: V3[] = [];
  const rng = createRng(2024);
  const floor = () => 0;
  /** Where the barrier on the side of the stands is. */
  const front = (x: number) => {
    const { s } = main.project(x, 0);
    return main.pointAt(s, wall[main.indexAt(s)]!)[1];
  };
  STANDS.forEach(([from, to], i) => {
    const z = Math.min(front(from), front(to)) - 3;
    bleachers(new Site({ x: from, z, dirX: -1, dirZ: 0 }, faces, floor), from - to, ROWS, people, rng, i % 2 ? WHITE : BLUE);
  });
  const behind = front(0) - 3 - bleacherDepth(ROWS) - 4;
  // Over the road, on wires from the roof: blue, then white, as in Luke's photo.
  for (const [x, word, second] of [[92, 'LONDON', 'ROYAL DOCKS'], [-112, 'LONDON', 'DOCKLANDS']] as const) {
    const [z0, z1] = [front(x) - 1, 8.5];
    const s = new Site({ x, z: z0, dirX: 0, dirZ: 1 }, faces, floor);
    const long = z1 - z0;
    s.box(long * 0.19, 0, 6.7, [long * 0.38, 0.5, 2.2], BLUE);
    s.box(long * 0.69, 0, 6.7, [long * 0.62, 0.5, 2.2], WHITE);
    for (const u of [0.5, long * 0.5, long - 0.5]) s.box(u, 0, 8.9, [0.08, 0.08, CEILING - 8.6], STEEL);
    for (const back of [false, true]) {
      const [v, high] = [back ? 0.29 : -0.29, 0.95];
      letters(s, word, long * 0.19, v, 7.8, high * 0.95, WHITE, back);
      letters(s, second, long * 0.69, v, 7.8, high * 0.9, BLUE, back);
    }
  }
  for (const x of [-140, 208]) screen(new Site({ x, z: behind + 4, dirX: -1, dirZ: 0 }, faces, floor), 9, 1.4);
  const glow = new FlatBuilder();
  const { west, east, north } = HALLS;
  for (let x = west + BAY / 2, i = 0; x < east; x += BAY, i++)
    glow.box([x, 2.5, north + WALL + 0.1], 0, [0.5, 6, 0.2], i % 3 === 1 ? '#4f8cff' : '#e04fc8');
  // Above the doors at both ends, where the cars drive towards them.
  for (const x of [west + WALL + 0.1, east - WALL - 0.1])
    for (let z = north + 8, i = 0; z < HALLS.south - 3; z += 6, i++) glow.box([x, 6.4, z], 0, [0.2, 3, 0.7], i % 3 === 1 ? '#4f8cff' : '#e04fc8');
  const made = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
  made.name = 'Race day';
  made.receiveShadow = true;
  const strips = new THREE.Mesh(glow.build(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  strips.name = 'Hall glow';
  return [made, strips, drawPeople(people)];
}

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
import { apronGround } from './apron';
import { FlatBuilder, type V3 } from './build';
import type { Roof } from './overpass';
import type { Room } from './room';

/** The halls, from the start line: x to the east, z to the south. Their floor is level with it. */
export const HALLS = { west: -266, east: 318, north: -37.3, south: 49.7 };
/** The entrance's floor over turns 6 to 8. */
const ENTRANCE = { west: -309, east: -266.5, north: -66, south: -20 };

/** Metres up to the ceiling, and to the top of the roof. */
const CEILING = 10;
const TOP = 13;
/** From one roof truss to the next: a hall is 23.4 m wide. */
const BAY = 23.4;
/** The doorways the lap goes through are this high, and this much wider than what is between its barriers (m). */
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

const CLADDING = ['#7f868d', '#798087'];
const ROOF = ['#d9dcdd', '#d0d4d6'];
const INSIDE = '#4a4f55';
const STEEL = '#8d949a';
const CONCRETE = '#aaa8a1';
const UNDERSIDE = '#77766f';
const FLOOR = [new THREE.Color('#85888a'), new THREE.Color('#7d8082')] as const;

type Box = typeof HALLS;
const within = ({ west, east, north, south }: Box, x: number, z: number, margin = 0) => x > west - margin && x < east + margin && z > north - margin && z < south + margin;

const atExcel = (track: Track) => track.def.id === 'london';

/** The halls' level floor, and the paved site around it. Null for any other circuit. */
export function excelGround(track: Track, grass: THREE.ColorRepresentation): GroundShape | null {
  const apron = atExcel(track) ? apronGround(track, grass) : null;
  if (!apron) return null;
  // The land all around is as low as the lowest part of the lap, not level with the halls.
  const { plain: _level, ...site } = apron;
  return {
    ...site,
    heightAt: (x, z) => (within(HALLS, x, z) ? 0 : track.heightAt(x, z)),
    fineAt: (x, z) => site.fineAt(x, z) || (within(HALLS, x, z, EDGE) && !within(HALLS, x, z, -EDGE)),
    colourAt: (x, z, grain, out) => (within(HALLS, x, z) ? out.lerpColors(...FLOOR, grain) : site.colourAt(x, z, grain, out)),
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
  side([west, north], [east, north]);
  side([west, south], [east, south]);
  side([west, north], [west, south]);
  side([east, north], [east, south]);

  const entrance = new FlatBuilder();
  {
    const { west: w, east: e, north: n, south: s } = ENTRANCE;
    entrance.box([(w + e) / 2, -SLAB, (n + s) / 2], 0, [e - w, SLAB, s - n], CONCRETE);
    entrance.quad([w, -SLAB, n], [e, -SLAB, n], [e, -SLAB, s], [w, -SLAB, s], UNDERSIDE);
  }
  const pillars = new FlatBuilder();
  for (let x = ENTRANCE.west + 2; x < ENTRANCE.east; x += 9)
    for (let z = ENTRANCE.north + 2; z < ENTRANCE.south; z += 10.5) {
      if (onLap(x, z, PILLAR + 0.4)) continue;
      const low = track.heightAt(x, z) - 1;
      pillars.box([x, low, z], 0, [PILLAR, -SLAB - low, PILLAR], CONCRETE);
    }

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
    covers: (x, z) => within(HALLS, x, z, BESIDE) || within(ENTRANCE, x, z, 4),
    indoors: (x, y, z) => (within(HALLS, x, z) && y < TOP) || (within(ENTRANCE, x, z) && y < 0),
    meshes: [under],
    solids: [over[0]!, over[2]!, under].map(({ geometry }) => ({ positions: geometry.attributes.position!.array, index: null })),
  };
}

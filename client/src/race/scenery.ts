/**
 * What stands around the engine's plain track model: the pit lane's walls and garages, kerbs, a mown verge, barriers
 * and a chequered line. Flat-shaded. trackside/ builds what stands behind the barriers.
 */
import { barriersOf, roadLift, type Side, type Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import { gravelBeside } from '../../../rules/openwheel/gravel';
import { apronBeside, inChicane, runoff } from '../../../rules/openwheel/runoff';
import { buildBasin } from './basin';
import { buildBridge } from './bridge';
import { plainGrass, type GroundShape } from './ground';
import { buildPitLane } from './pitLane';
import type { Land } from './land';
import { buildSea } from './sea';
import { hash2 } from './trackside/build';
import { buildCity } from './trackside/city';
import { lookOf, stretchAt } from './trackside/looks';
import { buildExcel, excelGround } from './trackside/excel';
import { buildOverpass, type Roof } from './trackside/overpass';
import { movistarArena } from './trackside/santiago';
import { OWN_PITS } from './trackside/ownPits';
import { ovalAround } from './trackside/roval';
import { Room } from './trackside/room';
import { buildStadiums } from './trackside/seoul';
import { buildChongqing } from './trackside/chongqing';
import { buildAngola } from './trackside/angola';
import { buildPedrasNegras } from './trackside/pedrasNegras';
import { buildLavaCoast } from './trackside/lavaCoast';
import { buildShuto } from './trackside/shuto';
import { SPEEDWAYS } from './trackside/speedways';
import { apronGround, CONCRETE_SLABS } from './trackside/apron';
import { buildTown } from './trackside/town';
import { buildTrackside, tyreWalls } from './trackside/trackside';
import { buildWorks, woodlandGround } from './trackside/woodland';

const APRON = '#5b5e62';
/** The verge drops to the level of the ground over this distance. The engine has cars drop with it. */
const VERGE_BEND = 4;
/** From there to the barrier it follows the ground in this many strips. */
const VERGE_STRIPS = 4;
/** Barriers stand no further from the middle of the road than this (m). */
const VERGE_REACH = 24;
const BARRIER_HEIGHT = 0.95;
const BARRIER_THICKNESS = 0.4;
/** A barrier is drawn up to this near another road (m). The engine keeps them 0.6 m from the pit lane. */
const WALL_CLEAR = 0.5;
/** Raked gravel, a shade per piece, this far above the verge (m). */
const GRAVEL = ['#b9ab8f', '#b2a488', '#beb196'];
const GRAVEL_LIFT = 0.06;
const CONCRETE = '#b9bdc0';
const CONCRETE_JOINT = '#a4a9ad';
const KERB_WIDTH = 1.4;
const KERB_LENGTH = 3;
/** Stretches that are tighter than this radius on average, over this many metres either way, get kerbs. */
const KERB_RADIUS = 130;
const KERB_REACH = 16;
/** The engine draws the lap this far above the ground. */
const ROAD = roadLift('main');

export interface Scenery {
  group: THREE.Group;
  /** What cameras can't see through. */
  solids: Solid[];
  /** What to build the ground from, if not from the track alone. */
  ground: GroundShape | null;
  /** A road or a building over the lap, which would hide the cars from above. */
  roof: Roof | null;
}

/** @param real the real land, for a circuit that has it: with its sea, if any, instead of grass all around, and the town on it */
export function buildScenery(track: Track, real: Land | null = null): Scenery {
  const sea = real?.sea ?? undefined;
  const look = lookOf(track.def.id);
  const { palette, kerbs } = look;
  const basin = buildBasin(track, palette);
  const { main } = track.paths;
  const half = (s: number) => main.halfAt(main.wrap(s));
  const others = track.routes.filter((id) => id !== 'main').map((id) => track.paths[id]!);
  /** Where another road, such as the pit lane, runs over the edge of the lap, or this near it (m). */
  const crossed = (s: number, lateral: number, near = 1) => {
    const [x, z] = main.pointAt(main.wrap(s), lateral);
    return others.some((road) => road.project(x, z).dist < road.width / 2 + near);
  };
  const group = new THREE.Group();

  // Grass to the horizon, under the ground the engine draws, in the middle of its shades: from high up, its edge would show.
  const land: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> = sea !== undefined ? buildSea(sea, palette.sky) : new THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>(
    new THREE.PlaneGeometry(40_000, 40_000).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: plainGrass(palette.grass), roughness: 1 }),
  );
  land.name = 'Land';
  land.renderOrder = -2;
  let lowest = Infinity;
  // The inside of a steep bank is metres below the middle of the road.
  for (let at = 0; at < main.length; at += 10)
    for (const lateral of [-VERGE_REACH, -VERGE_REACH / 2, 0, VERGE_REACH / 2, VERGE_REACH])
      lowest = Math.min(lowest, track.heightAt(...main.pointAt(at, lateral)));
  if (sea === undefined) land.position.y = Math.min(lowest, basin?.bottom ?? lowest, real?.lowest ?? lowest) - 1;
  // Where the race stops cars, so that they never hit anything people can't see.
  const barriers = barriersOf(track, runoff.width);
  const room = new Room(track, barriers);
  const city = buildCity(track, room, palette);
  const town = real && buildTown(track, real, room, palette);
  if (town) real!.over.push(...town.over);
  if (city) {
    land.geometry.dispose();
    land.geometry = city.land;
    land.position.y = city.landHeight;
    land.material.color.set(city.landColour);
  }

  /** The two colours of the kerbs in turn in a corner, null elsewhere. */
  const kerb = (s: number) => {
    if (inChicane(track, main.wrap(s))) return kerbs[Math.floor(s / KERB_LENGTH) % 2 ? 0 : 1];
    if (track.def.id.endsWith('-oval')) return null; // a short one bends as much as a corner, but none has kerbs
    let turn = 0;
    for (let d = -KERB_REACH; d <= KERB_REACH; d += 2) turn += main.ks[main.indexAt(main.wrap(s + d))]!;
    if (Math.abs(turn) / (KERB_REACH + 1) < 1 / KERB_RADIUS) return null;
    return Math.floor(s / KERB_LENGTH) % 2 ? kerbs[0] : kerbs[1];
  };
  const paving = track.def.data?.apron ? CONCRETE_SLABS : APRON;
  const tyres = tyreWalls(track, room, KERB_LENGTH);
  const beside = (side: Side): THREE.Mesh[] => {
    const at = side > 0 ? barriers.right : barriers.left;
    const barrier = (s: number) => at[main.indexAt(main.wrap(s))]!;
    /** Where the tarmac ends: past the apron, if there is one. */
    const edge = (s: number) => Math.min(half(s) + apronBeside(track, main.wrap(s), side), barrier(s));
    const bend = (s: number) => Math.min(edge(s) + VERGE_BEND, barrier(s));
    /** Is there tarmac that isn't raced on here, such as the rest of an oval that the lap turns off? */
    const paved = (s: number) => {
      const roads = Object.values(track.otherRoads);
      for (let lateral = edge(s) + 0.5; roads.length > 0 && lateral <= barrier(s); lateral += 2) {
        const [x, z] = main.pointAt(main.wrap(s), side * lateral);
        if (roads.some((road) => onRoad(road, x, z))) return true;
      }
      return false;
    };
    /** speedway.ts lays mown grass there, as far as the pit lane. */
    const lawn = SPEEDWAYS[track.def.id]?.lawn;
    const onLawn = (s: number) => side < 0 && lawn !== undefined && main.wrap(s - lawn.from) < lawn.to - lawn.from;
    const verge = (s: number) =>
      onLawn(s) || crossed(s, side * (edge(s) + 2)) || barrier(s) <= edge(s) || paved(s) ? null : palette.verge;
    const concrete = ((side < 0 || look.bothWalls) && look.wall) || [CONCRETE_JOINT, CONCRETE];
    /** From where to where the gravel is, in metres from the middle of the road. */
    const gravel = (s: number): [from: number, to: number] | null => {
      const bed = gravelBeside(track, s, side);
      return bed && [Math.min(half(s) + bed[0], barrier(s)), Math.min(half(s) + bed[1], barrier(s))];
    };
    /** The lines the verge is drawn between, from the road to the barrier. */
    const vergeEdges = (s: number): Edge[] => {
      const [from, to] = [bend(s), barrier(s)];
      const across = Array.from({ length: VERGE_STRIPS + 1 }, (_, i): Edge => [side * (from + ((to - from) * i) / VERGE_STRIPS), 0]);
      return [[side * edge(s), ROAD - 0.02], ...across];
    };
    /** Gravel lies on the verge, so it bends where the verge does. */
    const gravelEdges = (s: number): Edge[] => {
      // The last piece of a trap ends where there is none any more: as wide as it was.
      const [from, to] = gravel(s) ?? gravel(s - KERB_LENGTH) ?? [barrier(s), barrier(s)];
      const lines = vergeEdges(s).map((line) => ({ at: Math.abs(line[0]), y: onLap(track, s, line)[1] }));
      return [from, ...lines.map(({ at }) => Math.min(to, Math.max(from, at))), to].map((lateral) => {
        const k = Math.max(1, lines.findIndex(({ at }, i) => i > 0 && at >= lateral));
        const [a, b] = [lines[k - 1]!, lines[k]!];
        const y = a.y + (b.y - a.y) * Math.min(1, Math.max(0, (lateral - a.at) / Math.max(0.01, b.at - a.at)));
        return [side * lateral, y + GRAVEL_LIFT - onLap(track, s, [side * lateral, 0])[1]];
      });
    };
    const wall = (s: number) =>
      crossed(s, side * barrier(s), WALL_CLEAR) || tyres(s, side)
        ? null
        : ((look.tyres || inChicane(track, main.wrap(s)) ? null : kerb(s)) ?? (stretchAt(look, main.wrap(s))?.colours ?? concrete)[Math.floor(s / KERB_LENGTH) % 2]!);
    return [
      band(
        track,
        vergeEdges,
        verge,
        KERB_LENGTH,
      ),
      band(
        track,
        gravelEdges,
        (s) => {
          const bed = gravel(s);
          return bed && bed[1] - bed[0] > 0.3 && verge(s) && !crossed(s, side * bed[1]) ? GRAVEL[Math.floor(hash2(Math.round(s), side) * GRAVEL.length)]! : null;
        },
        KERB_LENGTH,
      ),
      band(
        track,
        // In strips, or a wide one would cut through the kerb where the ground isn't flat.
        (s) =>
          [0, 0.1, 0.3, 0.6, 1].map((t): Edge => [side * (half(s) + (edge(s) - half(s)) * t), ROAD - 0.02]),
        (s) => (edge(s) > half(s) && !crossed(s, side * half(s)) ? paving : null),
        KERB_LENGTH,
      ),
      band(
        track,
        (s) => [
          [side * half(s), ROAD],
          [side * (half(s) + KERB_WIDTH), ROAD],
        ],
        (s) => (crossed(s, side * half(s)) || barrier(s) < half(s) + KERB_WIDTH ? null : kerb(s)),
      ),
      band(
        track,
        (s) => {
          const [front, back] = [side * barrier(s), side * (barrier(s) + BARRIER_THICKNESS)];
          return [
            [front, -0.5],
            [front, BARRIER_HEIGHT],
            [back, BARRIER_HEIGHT],
            [back, -0.5],
          ];
        },
        wall,
        KERB_LENGTH,
      ),
    ];
  };
  const closed = city?.closed ?? town?.closed;
  const left = closed ? new Room(track, barriers, closed) : room;
  const shuto = buildShuto(track);
  const chongqing = buildChongqing(track);
  const lava = buildLavaCoast(track);
  const ground: GroundShape | null = shuto?.ground ?? chongqing?.ground ?? excelGround(track, city?.ground) ?? city?.ground ?? (look.woodland ? woodlandGround(track, palette) : null) ?? SPEEDWAYS[track.def.id]?.ground?.(track, plainGrass(palette.grass)) ?? null;
  if (ground?.plain !== undefined) land.position.y = ground.plain;
  const works = look.woodland && ground ? buildWorks(track, left, ground) : [];
  const overpass = track.def.id === 'santiago' ? movistarArena(track, left) : buildOverpass(track, left, plainGrass(palette.grass));
  const stadiums = buildStadiums(track, room, left);
  const built = overpass ?? stadiums ?? buildExcel(track, left);
  const roof: Roof | null = built ?? shuto?.roof ?? null;
  const angola = buildAngola(track, left);
  const around = buildTrackside(track, left, tyres, ground?.heightAt);
  const plants = (city ?? town)?.plant?.(left) ?? { meshes: [], solids: [] };
  const own = OWN_PITS[track.def.id]?.build(track, ground?.heightAt) ?? null;
  const pits = buildPitLane(track, look.street || look.pitFloors || look.garages === false || own ? look.colours : null, look.pitFloors, !own && look.garages !== false);
  const bridge = buildBridge(track);
  const rocks = buildPedrasNegras(track);
  group.add(
    land,
    ...beside(-1),
    ...beside(1),
    chequers(track),
    ...around.meshes,
    ...works,
    ...(SPEEDWAYS[track.def.id]?.paint?.(ovalAround(track)?.track ?? track, track) ?? []),
    ...(basin?.meshes ?? []),
    ...(basin?.plant(room) ?? []),
    ...(city?.meshes ?? []),
    ...(city?.boats ?? []),
    ...(town?.meshes ?? []),
    ...(shuto?.meshes ?? []),
    ...(chongqing?.meshes ?? []),
    ...(rocks?.meshes ?? []),
    ...angola,
    ...(lava?.meshes ?? []),
    ...plants.meshes,
    pits.group,
    ...(own ? [own.group] : []),
    ...bridge.meshes,
    ...(built ? [...built.meshes, ...built.over] : []),
    ...(shuto?.roof.over ?? []),
  );
  return {
    group,
    solids: [...around.solids, ...pits.solids, ...(own?.solids ?? []), ...bridge.solids, ...(built?.solids ?? []), ...(shuto?.solids ?? []), ...(chongqing?.solids ?? []), ...(lava?.solids ?? []), ...(rocks?.solids ?? []), ...(city?.solids ?? []), ...plants.solids, ...(town?.solids ?? [])],
    ground: ground ?? basin?.ground ?? apronGround(track, plainGrass(palette.grass)),
    roof,
  };
}

const onRoad = (road: Track['paths']['main'], x: number, z: number): boolean => {
  const { s, dist } = road.project(x, z);
  return dist < road.halfAt(s);
};

/** An edge of a strip: metres right of the centreline, and metres above the ground. */
type Edge = [lateral: number, up: number];

/**
 * Bands along the lap, side by side: `edges` gives the lines between them, always as many.
 * `colour` null leaves a gap.
 */
function band(
  track: Track,
  edges: (s: number) => Edge[],
  colour: (s: number) => string | null,
  length = KERB_LENGTH / 2,
): THREE.Mesh {
  const { main } = track.paths;
  const steps = Math.round(main.length / length);
  const positions: number[] = [];
  const colours: number[] = [];
  const c = new THREE.Color();
  const pointsAt = (s: number) => edges(s).map((edge) => onLap(track, s, edge));
  /** The points at the end of the last piece, if it was drawn: the next one starts there. */
  let last: ReturnType<typeof pointsAt> | null = null;
  for (let i = 0; i < steps; i++) {
    const [a, b] = [(i * main.length) / steps, ((i + 1) * main.length) / steps];
    const hex = colour(a);
    if (!hex) {
      last = null;
      continue;
    }
    c.set(hex);
    const from = last ?? pointsAt(a);
    const to = pointsAt(b);
    for (let k = 0; k + 1 < from.length; k++) {
      const [p, q, r, t] = [from[k]!, from[k + 1]!, to[k]!, to[k + 1]!];
      positions.push(...p, ...q, ...r, ...r, ...q, ...t);
      for (let v = 0; v < 6; v++) colours.push(c.r, c.g, c.b);
    }
    last = to;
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
  return band(
    track,
    () => [
      [-width / 2, 6],
      [width / 2, 6],
    ],
    () => '#23262b',
  );
}

function onLap(track: Track, s: number, [lateral, up]: Edge): [number, number, number] {
  const { main } = track.paths;
  const at = main.wrap(s);
  const [x, z] = main.pointAt(at, lateral);
  return [x, track.heightOn('main', at, x, z) + up, z];
}

function chequers(track: Track): THREE.Mesh {
  const { main } = track.paths;
  const squares = Math.round(main.halfAt(0) * 2);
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

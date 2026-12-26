/**
 * The town around a street circuit, from tracks/city/: its buildings, streets, water, beach and parks.
 * tracks/source/city.py makes those files from the map. To keep it calm and light it is all plain blocks
 * in a few pale colours: only what stands beside the track gets windows, and those are painted on by the
 * graphics card, not built.
 */
import type { Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import cleveland from '../../../../tracks/city/cleveland.json';
import docklandsMap from '../../../../tracks/city/london.json';
import longBeach from '../../../../tracks/city/long-beach.json';
import redHook from '../../../../tracks/city/new-york.json';
import marrakech from '../../../../tracks/city/marrakesh.json';
import montrealStreets from '../../../../tracks/city/montreal-street.json';
import puntaDelEste from '../../../../tracks/city/punta-del-este.json';
import invalides from '../../../../tracks/city/paris.json';
import eurMap from '../../../../tracks/city/rome.json';
import parqueOHiggins from '../../../../tracks/city/santiago.json';
import saoPauloMap from '../../../../tracks/city/sao-paulo.json';
import seoul from '../../../../tracks/city/seoul.json';
import surfersParadise from '../../../../tracks/city/surfers-paradise.json';
import { plainGrass, type GroundShape } from '../ground';
import { buildSea } from '../sea';
import * as around from './around';
import { boats } from './boats';
import { FlatBuilder, hash2, type V3 } from './build';
import { ringOf } from './landmarks';
import { besideBurke, burke } from './burke';
import { APARTMENTS, jamsil, PLAZA, riversOf, type JamsilOutlines } from './jamsil';
import { besideLandmark, longBeach as drawLongBeach, type Outlines } from './longBeach';
import { docklands, type DockOutlines } from './docklands';
import { downtown, type Skyline } from './downtown';
import { FAR_LAND, newYork, type Harbour, type PortOutlines, type PortScene } from './newYork';
import type { Palette } from './looks';
import { carParks, Cutting, FAUBOURG, montreal, mountRoyal, type Beyond, type MontrealOutlines } from './montreal';
import { EARTH, marrakesh, TERRACOTTA, type Oasis } from './marrakesh';
import { eur, OBELISK_LAWN, PIAZZA, TRAVERTINE, type EurOutlines } from './rome';
import { digging, LIMESTONE, paris, PAVING, type ParisMap } from './paris';
import type { Room } from './room';
import { BLOCKS, PARQUE, parque, RIDES } from './santiagoPark';
import { ANHEMBI, RIVER_LEVEL, saoPaulo, SAMPA, type AnhembiOutlines } from './saoPaulo';
import { drawTrees, type Tree } from './trees';

export interface CityMap {
  /** Height of the water (m), as heights of the track are. */
  sea: number;
  /** Where the water is, if there is no beach: to the south, unless it says north, around, none, or beach or river: as `mainland` has it. */
  side?: string;
  /** How steep the ground beside the water is at most: metres up for each metre. */
  rise?: number;
  grid: { x: number; z: number; step: number; columns: number; rows: number; reach: number };
  /** Distance to the shore at each point of the grid, more than 0 on land: signed bytes, 127 is `reach`. */
  shore: string;
  /** What covers the ground, on a grid of its own from the same corner: value, count, value, count... See COVER. */
  cover: { step: number; columns: number; rows: number; runs: number[] };
  /** With water around: its edges near the lap, as x, z of each corner, and what lies on the other side. */
  quays?: number[][];
  far?: Harbour;
  /** With a beach that runs any way: the land beyond the ground that is drawn, as rings of x, z, and the surf: how far off the beach (m), then x, z of each point. */
  mainland?: number[][][];
  surf?: number[][];
  /** Beside a river: the real ground at each point of the grid (signed bytes, half metres above the start line), what lies beyond it, and a motorway in a cutting: x, z of its middle, half its width, and its height. */
  relief?: string;
  mountain?: Beyond;
  trench?: number[][];
  /** Places in the lists of buildings and trees that no race camera can see: see unseen() in city.py. Not drawn. */
  hidden?: { buildings: number[]; trees: number[] };
  /** Along the western edge of the sea, from north to south. Empty where there is no beach. */
  coast: number[][];
  /** Bottom (less than 0: that deep into the ground) and top (m above the ground), detail (0 to 2, or -1 for a plain block with its roof in its height), then x, z of each corner. Empty for one that is left out because no camera sees it. */
  buildings: number[][];
  /** Pitched ones, for each building in turn. */
  roofs?: Roof[];
  /** Where there is no water: hotels with battlements (height, then x, z of each corner), their pools, and the wall of the gardens. */
  forts?: number[][];
  pools?: number[][];
  rampart?: number[][];
  /** Rivers through a town that has no shore of its own, as x, z of each corner. */
  riverbeds?: number[][];
  /** Wide rivers on dry land: each piece as rings of x, z. */
  rivers?: number[][][];
  /** Railway lines, as x, z of each point. With these the water around is London's docks (docklands.ts). */
  rails?: number[][];
  /** Outlines, as x, z of each corner, of what longBeach.ts, downtown.ts, newYork.ts, rome.ts, saoPaulo.ts and jamsil.ts build by hand. */
  landmarks?: object;
  /** Width, then x, z of each point. */
  streets: number[][];
  palms: number[];
  trees: number[];
  /** What is far from the track is drawn with fewer faces. */
  light?: boolean;
  /** Which share of those are cedars and cypresses, with a pointed crown. */
  cones?: number;
  /** How high each of the trees is (m), if that is known. 0 for one that no camera sees. */
  sizes?: number[];
  /** Umbrella pines. */
  pines?: number[];
  umbrellas: number[];
  /** x, z of each point. */
  docks?: number[][];
  /** x, z, heading, kind and size of each: see boats.ts. */
  boats?: number[][];
}

const CITIES: Record<string, CityMap> = { cleveland, london: docklandsMap, 'long-beach': longBeach, marrakesh: marrakech, 'montreal-street': montrealStreets, 'new-york': redHook, paris: invalides as unknown as CityMap, 'punta-del-este': puntaDelEste, rome: eurMap, santiago: parqueOHiggins, 'sao-paulo': saoPauloMap, seoul, 'surfers-paradise': surfersParadise };

const COVER = { park: 1, sand: 2, yard: 3 };
/** Buildings that stand this near each other share a mesh (m). */
const BLOCK = 400;
/** The ground slopes to the water over this distance (m). */
const BANK = 12;
const RISE = 0.16;
/** Water is drawn in squares of this size (m), and reaches this far. */
const WAVES = 48;
const HORIZON = 9000;
/** From here on trees have fewer faces, and from here on fewer still (m from the road). */
const FAR_TREES = [38, 90] as const;
/** Beside a river: no helicopter sees further than this from the lap (m), and the cameras beside the lap are at most so high above it. */
const FROM_AIR = 200;
const EYE = 8;
/** There, small streets are drawn only as far as this from the lap, and those beyond FROM_AIR in pieces this many times as long. */
const LANES = 350;
const LONGER = 2;
/** The ground there may be this far off (m). */
const ROUGH = 0.8;
const MAIN_STREET = 10;
/** Where there is a survey of the ground: metres from the road where it starts to count, and where nothing else does. */
const OWN_LAND = { from: 14, to: 55 };
/** Streets lie this far above the ground (m), and no lower than this above the water: bridges. */
const STREET = 0.12;
const BRIDGE = 2.2;
/** A tower at least this high has machinery on its roof (m). */
const TOWER = 25;
const SHOP = 4;
/** Further from the road than this (m), what Seoul and Paris have around them is drawn in bigger pieces. */
const FAR = 200;

const PAINTS = ['#f1ede4', '#e6e3dc', '#efe4d0', '#dde4e6', '#e8d5c2'];
const ROOFS = ['#bdbab2', '#c8c4ba', '#b3a99c'];
/** On houses. */
const TILES = ['#b98f78', '#a8a39b', '#a3785f', '#9da3a6'];
const SHOPS = ['#a3b0b4', '#aeb2ae', '#b8aa9c'];
const PAVEMENT = ['#aeaa9f', '#b6b2a6'].map((c) => new THREE.Color(c));
const SAND = ['#e3d2a4', '#dcc896'].map((c) => new THREE.Color(c));
const STONES = ['#a5a39c', '#8f8d86'].map((c) => new THREE.Color(c));
const YARD = ['#8b8b88', '#96958f'].map((c) => new THREE.Color(c));
const WET_SAND = new THREE.Color('#c3ab7c');
/** Far off, streets, roofs and gardens run together. */
const SUBURBS = '#97a084';
const ASPHALT = '#83868a';
const SHALLOWS = new THREE.Color('#5fbcbd');
const DEEP = new THREE.Color('#2a7fa6');
const RIVER = new THREE.Color('#4a93a3');
const FOAM = '#eef6f5';
/** London's road north of the halls lies up to 1.4 m lower than the water in the dock, which ends south of this line. */
const DOCK_EDGE = -14;
/** Beyond the port: the roofs and streets of a big city. */
const BOROUGHS = '#8f8f86';
/** Beyond Montreal's east end: streets and roofs with trees between them. */
const ROOFTOPS = '#94998a';
const UMBRELLAS = ['#e25b4a', '#f3c64b', '#f4f1e8', '#3f9fb5'];

export interface City {
  /** What to build the ground from. */
  ground: GroundShape & { /** Metres to the water, more than 0 on land. */ toShore?: (x: number, z: number) => number };
  /** All but the boats. */
  meshes: THREE.Mesh[];
  boats: THREE.InstancedMesh[];
  /** Is there a building or water within `margin` metres? */
  closed: (x: number, z: number, margin: number) => boolean;
  /** Palms, umbrellas and the trees in the parks, where there is still room for them. */
  plant: (room: Room) => { meshes: THREE.Mesh[]; solids: Solid[] };
  /** Far away, where the ground isn't drawn: the land stops at the coast. */
  land: THREE.BufferGeometry;
  landHeight: number;
  landColour: THREE.ColorRepresentation;
  /** What cameras can't see through. */
  solids: Solid[];
}

export function buildCity(track: Track, room: Room, palette: Palette): City | null {
  const map = CITIES[track.def.id];
  if (!map) return null;
  const ground = shapeOf(track, room, map, palette);
  if (map.side === 'none') return inland(track, room, map, ground, palette);
  if (map.side === 'beach') return seaside(map, room, ground, palette);
  if (map.side === 'river') return riverside(track, map, room, ground, palette);
  const north = map.side === 'north';
  const port = map.far ? portOf(track, room, map as CityMap & { far: Harbour }, ground) : null;
  const landmarks = port
    ? port.rest
    : north
    ? [...burke(track, room, map.sea), downtown(map.landmarks as Skyline, map.sea)]
    : map.landmarks ? drawLongBeach(map.landmarks as Outlines, room, ground.heightAt, map.sea) : [];
  const outer = map.rails ? beyond(track) : null;
  const buildings = drawBuildings(map, ground.heightAt, map.rails ? STOCK : port ? BRICK : PALE, [], map.rails ? 2 * BLOCK : BLOCK, outer);
  return {
    ground,
    meshes: [...buildings, ...landmarks, ...(port?.solid ?? []), drawStreets(map, room, ground.heightAt, outer), north || port ? lake(map.sea, palette.sky, map.rails && DOCK_EDGE) : drawWater(map), ...(map.coast.length > 0 ? [drawFoam(map)] : []), ...(map.docks ? [drawDocks(map.docks, map.sea)] : [])],
    boats: map.boats ? boats(map.boats, map.sea).filter(({ count }) => count > 0) : [],
    closed: closedBy(map, ground.toShore, port?.taken),
    plant: (left) => plant(map, left, ground.heightAt, palette),
    land: map.far ? landAcross(map.far) : map.coast.length > 0 ? landWest(map) : landBeside(map, north, north ? plainGrass(palette.grass) : SUBURBS),
    // Under the water beside it, where the ground is drawn. A lake is one sheet that reaches under the land, which has to be above it.
    landHeight: port ? map.sea + FAR_LAND : north ? -0.3 : map.sea - 3,
    landColour: port ? BOROUGHS : north ? plainGrass(palette.grass) : SUBURBS,
    solids: [...buildings, ...landmarks.filter(({ name }) => name === 'Landmarks'), ...(port?.solid ?? [])].map(solidOf),
  };
}

function solidOf(mesh: THREE.Mesh): Solid {
  const { position } = mesh.geometry.attributes as Record<string, THREE.BufferAttribute>;
  if (!(mesh instanceof THREE.InstancedMesh)) return { positions: position!.array, index: null };
  // Every one of them where it stands.
  const corners = mesh.geometry.toNonIndexed().attributes.position as THREE.BufferAttribute;
  const positions = new Float32Array(mesh.count * corners.count * 3);
  const [matrix, p] = [new THREE.Matrix4(), new THREE.Vector3()];
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    for (let k = 0; k < corners.count; k++) p.fromBufferAttribute(corners, k).applyMatrix4(matrix).toArray(positions, (i * corners.count + k) * 3);
  }
  return { positions, index: null };
}

function portOf(track: Track, room: Room, map: CityMap & { far: Harbour }, { heightAt, toShore, coverAt }: ReturnType<typeof shapeOf>): PortScene {
  if (map.rails) return docklands(track, room, { outlines: map.landmarks as DockOutlines, quays: map.quays!, far: map.far, rails: map.rails, heightAt, sea: map.sea });
  const outlines = map.landmarks as PortOutlines;
  const built = besideAny([...map.buildings.map((b) => b.slice(3)), ...Object.values(outlines)]);
  return newYork(track, room, {
    outlines,
    quays: map.quays!,
    far: map.far,
    heightAt,
    sea: map.sea,
    north: map.grid.z,
    yard: (x, z, margin) => toShore(x, z) > margin && coverAt(x, z) === COVER.yard && !built(x, z, margin),
  });
}

/** Everything across the water. */
function landAcross({ land }: Pick<Harbour, 'land'>, colour: THREE.ColorRepresentation = BOROUGHS): THREE.BufferGeometry {
  const faces = new FlatBuilder();
  for (const [edge, ...holes] of land) {
    const [ring, inner] = [ringOf(edge!), holes.map(ringOf)];
    const all = [...ring, ...inner.flat()];
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(ring, inner)) {
      const at = (n: number): V3 => [all[n]!.x, 0, all[n]!.y];
      faces.tri(at(i!), at(k!), at(j!), colour);
    }
  }
  return faces.build();
}

/** What covers the ground of a town without water. */
const soilOf = (map: CityMap) => (map.forts ? EARTH : isPark(map) ? PARQUE : map.riverbeds ? ANHEMBI : map.rivers ? PLAZA : isParis(map) ? PAVING : PIAZZA);
const isPark = ({ landmarks }: CityMap) => landmarks !== undefined && 'elipse' in landmarks;
const isParis = (map: CityMap): map is CityMap & ParisMap => 'palaces' in map;

/** Is a triangle far from the track, with its back to every camera there? */
export function facingAway(track: Track, room: Room): (a: V3, b: V3, c: V3) => boolean {
  /** Higher over the road than the television helicopter flies, and how far beside it a camera may be (m). */
  const [HIGH, WIDE] = [60, 30];
  const main = track.paths.main!;
  const lap = Array.from({ length: Math.ceil(main.length / 20) }, (_, i) => main.pointAt(i * 20)).map(([x, z]): V3 => [x, track.heightAt(x, z) + HIGH, z]);
  return (a, b, c) => {
    if ([a, b, c].some(([x, , z]) => room.fromRoad(x, z, FAR) < FAR)) return false;
    const corner = new THREE.Vector3(...a);
    const front = new THREE.Vector3(...b).sub(corner).cross(new THREE.Vector3(...c).sub(corner)).normalize();
    return lap.every((at) => new THREE.Vector3(...at).sub(corner).dot(front) < -WIDE);
  };
}

/** Dry land as far as the eye can see, on the same slope as the track. */
function inland(track: Track, room: Room, map: CityMap, ground: ReturnType<typeof shapeOf>, palette: Palette): City {
  const { plain } = soilOf(map);
  // The streets, not the bottom of the moat.
  const heightAt = isParis(map) ? track.heightAt.bind(track) : ground.heightAt;
  // The towers of Seoul and São Paulo go on for kilometres: in bigger pieces.
  const buildings = drawBuildings(map, heightAt, map.forts ? TERRACOTTA : isPark(map) ? BLOCKS : map.riverbeds ? SAMPA : map.rivers ? APARTMENTS : isParis(map) ? LIMESTONE : TRAVERTINE, map.roofs, map.rivers || map.riverbeds ? 3 * BLOCK : BLOCK, null, isParis(map) ? facingAway(track, room) : undefined);
  const [landmarks, ...rest]: readonly [THREE.Mesh, ...THREE.Mesh[]] = map.forts
    ? marrakesh(map as unknown as Oasis, heightAt)
    : map.riverbeds
    ? saoPaulo(track, map.landmarks as AnhembiOutlines, map.riverbeds, heightAt)
    : map.rivers
    ? [jamsil(map.landmarks as JamsilOutlines, heightAt), riversOf(map.rivers, heightAt)]
    : isParis(map)
    ? paris(map, heightAt)
    : isPark(map)
    ? parque(map.pools!, heightAt)
    : eur(map.landmarks as EurOutlines, heightAt);
  const kept = isParis(map) ? [...map.moat, map.river, ...map.palaces.map(({ walls }) => walls[0]!)] : isPark(map) ? RIDES.map(([x, z, r]) => [x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r]) : map.forts || map.rivers || map.riverbeds ? [] : [OBELISK_LAWN];
  const faces = new FlatBuilder();
  const at = (x: number, z: number): V3 => [x, track.heightAt(x, z) - 1, z];
  // Only around the ground that is drawn, which may lie lower than this in places.
  const [x0, z0, x1, z1] = ground.bounds;
  for (const [left, top, right, bottom] of [
    [-HORIZON, -HORIZON, HORIZON, z0],
    [-HORIZON, z1, HORIZON, HORIZON],
    [-HORIZON, z0, x0, z1],
    [x1, z0, HORIZON, z1],
  ] as const)
    faces.quad(at(left, top), at(left, bottom), at(right, bottom), at(right, top), plain);
  return {
    ground,
    meshes: [...buildings, landmarks, ...rest, drawStreets(map, room, heightAt)],
    boats: [],
    closed: besideAny([...map.buildings.map((b) => b.slice(3)), ...(map.forts ?? []).map((f) => f.slice(1)), ...(map.pools ?? []), ...kept, ...(Object.values(map.landmarks ?? {}) as number[][])]),
    plant: (left) => plant(map, left, ground.heightAt, palette),
    land: faces.build(),
    landHeight: 0,
    landColour: plain,
    solids: [...buildings, landmarks].map(solidOf),
  };
}

/** A beach that follows the real coast, and the open sea. */
function seaside(map: CityMap, room: Room, ground: ReturnType<typeof shapeOf>, palette: Palette): City {
  const buildings = drawBuildings(map, ground.heightAt, RAMBLA);
  // The lawns that shapeOf() paints, from far away.
  const lawns = new THREE.Color(palette.grass[2]).lerp(new THREE.Color(palette.grass[3]), 0.5);
  return {
    ground,
    meshes: [...buildings, drawStreets(map, room, ground.heightAt), lake(map.sea, palette.sky), drawSurf(map.surf!, map.sea)],
    boats: [],
    closed: closedBy(map, ground.toShore),
    plant: (left) => plant(map, left, ground.heightAt, palette),
    land: landAcross({ land: map.mainland! }, lawns),
    landHeight: map.sea + FAR_LAND,
    landColour: lawns,
    solids: buildings.map(solidOf),
  };
}

/** Montreal: streets above a river, a motorway in a cutting, and a mountain behind downtown. */
function riverside(track: Track, map: CityMap, room: Room, ground: ReturnType<typeof shapeOf>, palette: Palette): City {
  const { heightAt, whole, cutting } = ground;
  const outer = beyond(track);
  const buildings = drawBuildings(map, whole, FAUBOURG, [], BLOCK, outer);
  const landmarks = montreal(map.landmarks as MontrealOutlines, whole, map.sea);
  const closed = closedBy(map, ground.toShore, cutting!.rings());
  return {
    ground,
    // Streets cross the motorway at their own height.
    meshes: [...buildings, ...landmarks, cutting!.build(whole), mountRoyal(map.mountain!, ground.bounds), drawStreets(map, room, whole, outer), lake(map.sea, palette.sky)],
    boats: [],
    closed,
    plant: (left) => {
      const { meshes, solids } = plant(map, left, heightAt, palette);
      return { meshes: [...meshes, carParks(left, heightAt)], solids };
    },
    land: landAcross({ land: map.mainland! }, ROOFTOPS),
    landHeight: map.sea + FAR_LAND,
    landColour: ROOFTOPS,
    solids: [...buildings, ...landmarks].map(solidOf),
  };
}

/** Knows what is so far off that only the cameras beside the lap see it, from below. */
export interface Outer {
  /** Metres from there to the lap. */
  away: (x: number, z: number) => number;
  /** Does a wall from p to q, with its front to the left of that, turn its back on all of the lap? */
  turned: (p: THREE.Vector2, q: THREE.Vector2) => boolean;
  /** No camera beside the lap is higher than this. */
  eye: number;
}

export function beyond(track: Track): Outer {
  const { main } = track.paths;
  const lap = Array.from({ length: Math.ceil(main.length / 10) }, (_, i) => main.pointAt(i * 10, 0));
  /** The cameras stand this far from the middle of the road at most (m). */
  const BESIDE = 15;
  return {
    away: (x, z) => lap.reduce((least, [px, pz]) => Math.min(least, Math.hypot(px - x, pz - z)), Infinity),
    turned: (p, q) => {
      const long = p.distanceTo(q) || 1;
      const [nx, nz] = [(q.y - p.y) / long, (p.x - q.x) / long];
      return lap.every(([x, z]) => (x - p.x) * nx + (z - p.y) * nz < -BESIDE);
    },
    eye: Math.max(...lap.map(([x, z]) => track.heightAt(x, z))) + EYE,
  };
}

function plant(map: CityMap, room: Room, heightAt: (x: number, z: number) => number, palette: Palette): ReturnType<City['plant']> {
  const { pines = [] } = map;
  if (map.palms.length + map.umbrellas.length + map.trees.length + pines.length === 0) return { meshes: [], solids: [] };
  const small = new FlatBuilder();
  const { palms, umbrellas } = map;
  for (let i = 0; i < palms.length; i += 2) {
    const [x, z] = [palms[i]!, palms[i + 1]!];
    if (room.free(x, z, 2)) around.palm(small, heightAt, x, z, i);
  }
  for (let i = 0; i < umbrellas.length; i += 2) umbrella(small, heightAt, umbrellas[i]!, umbrellas[i + 1]!, i);
  const details = new THREE.Mesh(small.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }));
  details.name = 'City';
  details.castShadow = true;

  const parks: Tree[] = [];
  const distant = (x: number, z: number): Pick<Tree, 'far'> => {
    const away = room.fromRoad(x, z, FAR_TREES[1]);
    return away < FAR_TREES[0] ? {} : { far: away < FAR_TREES[1] ? 1 : 2 };
  };
  const hidden = new Set(map.hidden?.trees);
  for (let i = 0; i < map.trees.length; i += 2) {
    const [x, z] = [map.trees[i]!, map.trees[i + 1]!];
    if (room.free(x, z, 3)) parks.push({ x, z, size: map.sizes ? map.sizes[i / 2]! / 9.5 : 0.75 + hash2(i, 3) * 0.5, round: hash2(i, 5) >= (map.cones ?? 0), ...(map.light ? distant(x, z) : {}), unseen: hidden.has(i / 2) || map.sizes?.[i / 2] === 0 });
  }
  for (let i = 0; i < pines.length; i += 2) {
    const [x, z] = [pines[i]!, pines[i + 1]!];
    if (room.free(x, z, 4)) parks.push({ x, z, size: 0.85 + hash2(i, 4) * 0.35, round: true, umbrella: true });
  }
  const trees = drawTrees({ heightAt }, parks, palette);
  return { meshes: [details, ...trees], solids: trees.map(solidOf) };
}

function closedBy({ buildings, landmarks, side, streets }: CityMap, toShore: (x: number, z: number) => number, taken: readonly number[][] = []): City['closed'] {
  // The airport's paddock has a street behind it.
  const lanes = side !== 'north' ? [] : streets.flatMap(([width, ...line]) =>
    Array.from({ length: line.length / 2 - 1 }, (_, i) => {
      const [ax, az, bx, bz] = line.slice(2 * i, 2 * i + 4) as [number, number, number, number];
      const share = width! / 2 / (Math.hypot(bx - ax, bz - az) || 1);
      const [nx, nz] = [(az - bz) * share, (bx - ax) * share];
      return [ax + nx, az + nz, bx + nx, bz + nz, bx - nx, bz - nz, ax - nx, az - nz];
    }),
  );
  const built = besideAny([...lanes, ...taken, ...buildings.map((b) => b.slice(3)), ...(Object.values(landmarks ?? {}) as number[][])]);
  return (x, z, margin) =>
    toShore(x, z) < 4 + margin ||
    (landmarks !== undefined && side === undefined && besideLandmark(x, z, margin)) ||
    (side === 'north' && besideBurke(x, z, margin)) ||
    built(x, z, margin);
}

/** Is a place in one of these outlines (x, z of each corner), or within `margin` metres of it? Finds them by map square. */
export function besideAny(rings: readonly number[][]): City['closed'] {
  const CELL = 24;
  /** Nothing is asked for with more room than this (m). */
  const MOST = 6;
  const cells = new Map<string, number[][]>();
  for (const ring of rings) {
    const [xs, zs] = [0, 1].map((k) => ring.filter((_, i) => i % 2 === k)) as [number[], number[]];
    const from = [Math.min(...xs) - MOST, Math.min(...zs) - MOST].map((v) => Math.floor(v / CELL)) as [number, number];
    const to = [Math.max(...xs) + MOST, Math.max(...zs) + MOST].map((v) => Math.floor(v / CELL)) as [number, number];
    for (let i = from[0]; i <= to[0]; i++)
      for (let j = from[1]; j <= to[1]; j++) {
        const cell = cells.get(`${i},${j}`);
        if (cell) cell.push(ring);
        else cells.set(`${i},${j}`, [ring]);
      }
  }
  const near = (ring: readonly number[], x: number, z: number, margin: number): boolean => {
    let inside = false;
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const [ax, az, bx, bz] = [ring[i]!, ring[i + 1]!, ring[j]!, ring[j + 1]!];
      if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
      const t = THREE.MathUtils.clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1);
      if (Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t) < margin) return true;
    }
    return inside;
  };
  return (x, z, margin) =>
    (cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`)?.some((ring) => near(ring, x, z, Math.min(MOST, margin + 0.5))) ?? false);
}

/** The real land, but with a clean shore, and never in the way of the track. */
function shapeOf(track: Track, room: Room, map: CityMap, palette: Palette): GroundShape & { toShore: (x: number, z: number) => number; coverAt: (x: number, z: number) => number; whole: (x: number, z: number) => number; cutting: Cutting | null } {
  const { grid, sea } = map;
  const shore = Int8Array.from(atob(map.shore), (c) => c.charCodeAt(0));
  const { step, columns, rows, runs } = map.cover;
  const cover = new Uint8Array(columns * rows);
  for (let i = 0, at = 0; i < runs.length; i += 2) cover.fill(runs[i]!, at, (at += runs[i + 1]!));

  const place = (v: number, from: number, count: number) =>
    THREE.MathUtils.clamp((v - from) / grid.step, 0, count - 1.001);
  /** Metres to the shore: more than 0 on land. */
  const toShore = (x: number, z: number): number => (map.side === 'none' ? Infinity : (onGrid(shore, x, z) / 127) * grid.reach);
  /** Between the points of the grid. */
  function onGrid(values: Int8Array, x: number, z: number): number {
    const [u, v] = [place(x, grid.x, grid.columns), place(z, grid.z, grid.rows)];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const row = (k: number) =>
      THREE.MathUtils.lerp(values[k * grid.columns + i]!, values[k * grid.columns + i + 1]!, u - i);
    return THREE.MathUtils.lerp(row(j), row(j + 1), v - j);
  }
  const nearest = (v: number, count: number) => THREE.MathUtils.clamp(Math.round(v / step), 0, count - 1);
  const coverAt = (x: number, z: number) => cover[nearest(z - grid.z, rows) * columns + nearest(x - grid.x, columns)]!;

  const dug = isParis(map) ? digging(map) : null;
  const relief = map.relief ? Int8Array.from(atob(map.relief), (c) => c.charCodeAt(0)) : null;
  /** The track's own land, which is only right beside the road, or the survey's from there on. */
  const land = (x: number, z: number): number => {
    const own = track.heightAt(x, z);
    if (!relief) return own;
    const share = THREE.MathUtils.smoothstep(Math.min(OWN_LAND.to, room.fromRoad(x, z, OWN_LAND.to)), OWN_LAND.from, OWN_LAND.to);
    return share === 0 ? own : THREE.MathUtils.lerp(own, onGrid(relief, x, z) / 2, share);
  };
  const cutting = map.trench ? new Cutting(map.trench, room) : null;

  const whole = (x: number, z: number): number => {
    const real = land(x, z);
    if (dug) return real - dug.down(x, z);
    const from = toShore(x, z);
    const slope = Math.min(1, Math.abs(from) / BANK);
    const shaped =
      from > 0
        ? THREE.MathUtils.clamp(real, sea + 0.2 + slope, sea + 0.4 + from * (map.rise ?? RISE) + (from > grid.reach - 1 ? 100 : 0))
        : Math.min(real, sea - 0.3 - slope * 1.7);
    if (shaped === real) return real;
    // The land beside the track stays: where the lap crosses the river, on a bank.
    const steps = [1.5, 2.5, 3.5, 4.5, 5.5];
    return THREE.MathUtils.lerp(real, shaped, steps.filter((margin) => room.free(x, z, margin)).length / steps.length);
  };

  const heightAt = cutting ? (x: number, z: number) => cutting.dig(x, z, whole(x, z)) : whole;

  const [first, last] = [map.coast[0], map.coast.at(-1)];
  const [left, top, right, bottom] = track.bounds();
  const north = map.side === 'north';
  const around = map.side === 'around';
  const grass = palette.grass.map((c) => new THREE.Color(c));
  return {
    bounds: [grid.x, grid.z, grid.x + (grid.columns - 1) * grid.step, grid.z + (grid.rows - 1) * grid.step],
    heightAt,
    whole,
    cutting,
    toShore,
    coverAt,
    // Hills hide more of a big square's faults than a plain would. Under water there are no parks.
    ...(map.relief ? { farAt: (x: number, z: number) => room.fromRoad(x, z, FROM_AIR) > FROM_AIR, kindAt: (x: number, z: number) => (toShore(x, z) < -BANK ? -1 : coverAt(x, z)), offAt: ROUGH } : {}),
    ...(map.rails ? { farAt: (x: number, z: number) => room.fromRoad(x, z, FAR) > FAR, kindAt: (x: number, z: number) => (toShore(x, z) < -BANK ? -1 : room.fromRoad(x, z, 2 * FAR) < 2 * FAR ? coverAt(x, z) : 0), offAt: ROUGH } : {}),
    ...(map.rivers || dug ? { farAt: (x: number, z: number) => room.fromRoad(x, z, FAR) > FAR, kindAt: dug ? (x: number, z: number) => (room.fromRoad(x, z, 2 * FAR) < 2 * FAR ? coverAt(x, z) : 0) + 10 * dug.down(x, z) : coverAt } : {}),
    // The edges of the beach or the harbour by the track, so that they aren't jagged.
    fineAt: (x, z) => {
      if (map.side === 'none') return dug?.beside(x, z, 12) ?? false;
      if (cutting) return cutting.beside(x, z);
      if (around) return room.fromRoad(x, z, 190) < 190 && Math.abs(toShore(x, z)) < 20;
      if (map.side === 'beach') {
        if (room.fromRoad(x, z, 200) >= 200) return false;
        const here = coverAt(x, z);
        return [-8, 0, 8].some((dx) => [-8, 0, 8].some((dz) => coverAt(x + dx, z + dz) !== here || Math.abs(toShore(x + dx, z + dz)) < 8));
      }
      if (north) return room.fromRoad(x, z, 170) < 170 && Math.abs(toShore(x, z)) < 26;
      if (!first || !last) return x > left - 150 && x < right + 150 && z > top && z < bottom + 200 && Math.abs(toShore(x, z)) < 20;
      const coast = THREE.MathUtils.mapLinear(z, first[1]!, last[1]!, first[0]!, last[0]!);
      if (x < coast - 130 || x > coast + 40 || z < -900 || z > 1700) return false;
      const here = coverAt(x, z);
      return [-12, 0, 12].some((dx) => [-12, 0, 12].some((dz) => coverAt(x + dx, z + dz) !== here || Math.abs(toShore(x + dx, z + dz)) < 8));
    },
    colourAt: (x, z, grain, out) => {
      if (map.side === 'none') {
        const { covers } = soilOf(map);
        if (dug?.grass(x, z)) return out.copy(dug.bank);
        const [a, b] = room.free(x, z, 3) ? covers[coverAt(x, z)]! : covers[0]!;
        // Drier and redder in patches.
        return out.lerpColors(a, b, (0.5 + 0.5 * Math.sin(x / 61 + Math.cos(z / 47) * 2)) * 0.6 + grain * 0.4);
      }
      if (north) {
        if (toShore(x, z) < 6) return out.lerpColors(STONES[0]!, STONES[1]!, grain);
        if (coverAt(x, z) === 0) return out.lerpColors(PAVEMENT[0]!, PAVEMENT[1]!, grain);
        // Mown in patches, as on the other circuits.
        const patch = 0.5 + 0.5 * Math.sin(x / 53 + Math.cos(z / 41) * 2);
        return out.lerpColors(grass[1]!, grass[2]!, patch * 0.8 + grain * 0.2);
      }
      if (map.side === 'beach' && room.free(x, z, 3) && toShore(x, z) >= 7) {
        // Sand blows into the grass: no hard edge between the two.
        const [u, v] = [(x - grid.x) / step, (z - grid.z) / step];
        const [i, j] = [Math.floor(u), Math.floor(v)];
        const sandy = (a: number, b: number) => (coverAt(grid.x + (i + a) * step, grid.z + (j + b) * step) === COVER.sand ? 1 : 0);
        const share = THREE.MathUtils.lerp(THREE.MathUtils.lerp(sandy(0, 0), sandy(1, 0), u - i), THREE.MathUtils.lerp(sandy(0, 1), sandy(1, 1), u - i), v - j);
        out.lerpColors(SAND[0]!, SAND[1]!, grain);
        return share > 0.98 ? out : out.lerp(new THREE.Color().lerpColors(grass[2]!, grass[3]!, grain), 1 - THREE.MathUtils.smoothstep(share, 0.1, 0.9));
      }
      // A footpath along the barriers.
      const kind = room.free(x, z, 3) ? coverAt(x, z) : 0;
      if (kind === COVER.sand) return toShore(x, z) < 7 ? out.copy(WET_SAND) : out.lerpColors(SAND[0]!, SAND[1]!, grain);
      if (kind === COVER.yard || (around && toShore(x, z) < 0)) return out.lerpColors(YARD[0]!, YARD[1]!, grain);
      if (map.side === 'river' && toShore(x, z) < 5) return out.lerpColors(STONES[0]!, STONES[1]!, grain);
      if (toShore(x, z) < 0) return out.copy(WET_SAND);
      if (kind === COVER.park) return out.lerpColors(grass[2]!, grass[3]!, grain);
      return out.lerpColors(PAVEMENT[0]!, PAVEMENT[1]!, grain);
    },
  };
}

/** Faces with a place on the wall they belong to: metres along it, metres up, and how much there is to see (0 to 1). */
export class Facades {
  readonly positions: number[] = [];
  readonly colours: number[] = [];
  readonly places: number[] = [];
  private readonly c = new THREE.Color();

  tri(points: readonly V3[], places: readonly V3[] | null, colour: THREE.ColorRepresentation): void {
    this.c.set(colour);
    for (let i = 0; i < 3; i++) {
      this.positions.push(...points[i]!);
      this.colours.push(this.c.r, this.c.g, this.c.b);
      this.places.push(...(places?.[i] ?? [0, 0, 0]));
    }
  }
}

export interface Paints {
  walls: readonly string[];
  roofs: readonly string[];
  /** On houses, and how high those are at most (m). */
  tiles: readonly string[];
  houses: number;
  /** On what is higher than TOWER, if that is built of something else. */
  tall?: readonly string[];
  /** At the foot of what stands beside the track. */
  shops?: readonly string[];
  /** From one window to the next, and how much of that is wall (m). */
  windows?: readonly [every: number, wall: number];
  /** The ground of courtyards that go all the way down. Without it they are only dips in a pitched roof. */
  courts?: string;
}

const PALE: Paints = { walls: PAINTS, roofs: ROOFS, tiles: TILES, houses: 9 };

/** White houses with tiled roofs, and towers of white and grey concrete with some of red brick. */
const RAMBLA: Paints = {
  walls: PAINTS,
  tall: ['#eae7df', '#dcd9d0', '#c9cccb', '#aeb2b5', '#c4836b', '#e3ddcf', '#a88e80', '#cfd8da'],
  roofs: ROOFS,
  tiles: ['#b9684a', '#a85d44', '#a8a39b', '#c07a58', '#8f8a84'],
  houses: 9,
};

/** Old warehouses and row houses, with flat roofs of tar. */
const BRICK: Paints = {
  walls: ['#96604f', '#875346', '#a5775f', '#c4b9a7', '#a59f95', '#7c544a', '#b09078'],
  // The big warehouses on Imlay Street are of bare concrete.
  tall: ['#cbc6ba', '#c0b9ab', '#b9ab98'],
  roofs: ['#8f8d88', '#a19f99', '#7b7a78'],
  tiles: ['#6f6d6b', '#827f7b', '#908d88'],
  houses: 14,
  shops: ['#5d6a70', '#6d5148', '#77797a'],
  windows: [3.4, 1.9],
};

/** London: terraces of yellow stock brick under slate, and newer blocks in white, grey and brick. */
const STOCK: Paints = {
  walls: ['#b59a74', '#a98a66', '#c2ab88', '#9f7a5c', '#d8d3c6', '#b0a08a'],
  tall: ['#d9dad6', '#b9c0c4', '#c7b69c', '#a8b0b6', '#e4e2da'],
  roofs: ['#a4a29c', '#b3b0a8', '#8f9091'],
  tiles: ['#6f6a68', '#7d7672', '#8a6a58', '#77777a'],
  houses: 10,
  windows: [3.6, 1.9],
};

/** How high a pitched roof is, and for each part of its top the outline and those of the yards inside it. 0 for a flat roof. */
export type Roof = readonly [high: number, ...tops: number[][][]] | 0;

/**
 * @param roofs pitched ones, for each building in turn, if they have any
 * @param block buildings that stand this near each other share a mesh (m)
 * @param outer if given, what is far off has no walls and roofs that nobody sees
 * @param turnedAway can nobody at the track see the front of this triangle? Then it isn't drawn
 */
export function drawBuildings(map: Pick<CityMap, 'buildings' | 'hidden'>, heightAt: (x: number, z: number) => number, paints = PALE, roofs: readonly Roof[] = [], block = BLOCK, outer: Outer | null = null, turnedAway: (a: V3, b: V3, c: V3) => boolean = () => false): THREE.Mesh[] {
  const blocks = new Map<string, Facades>();
  const shopfronts = paints.shops ?? SHOPS;
  const hidden = new Set(map.hidden?.buildings);
  map.buildings.forEach(([bottom, top, detail, ...ring], k) => {
    if (ring.length === 0 || hidden.has(k)) return;
    const corners = Array.from({ length: ring.length / 2 }, (_, i) => new THREE.Vector2(ring[2 * i], ring[2 * i + 1]));
    const middle = corners.reduce((sum, p) => sum.add(p), new THREE.Vector2()).divideScalar(corners.length);
    // Only low buildings beside the track cast shadows. A tower's would darken long stretches of the road, and the
    // sun's shadows reach only 90 m from the picture's subject: it would come and go.
    const shade = detail === 2 && top! < TOWER;
    const key = `${Math.floor(middle.x / block)},${Math.floor(middle.y / block)},${shade}`;
    let faces = blocks.get(key);
    if (!faces) blocks.set(key, (faces = new Facades()));
    const draw = (...[corners, places, colour]: Parameters<Facades['tri']>) => {
      if (!turnedAway(corners[0]!, corners[1]!, corners[2]!)) faces.tri(corners, places, colour);
    };
    const heights = corners.map((p) => heightAt(p.x, p.y));
    const base = Math.max(...heights);
    const foot = bottom! !== 0 ? base + bottom! : Math.min(...heights) - 0.5;
    const roof = base + top!;
    const far = outer && Math.min(...corners.map((p) => outer.away(p.x, p.y))) > FROM_AIR ? outer : null;
    const wallPaints = (top! >= TOWER && paints.tall) || paints.walls;
    const paint = wallPaints[Math.floor(hash2(k, 1) * wallPaints.length)]!;
    const tint = (hex: string) => new THREE.Color(hex).offsetHSL(0, 0, (hash2(k, 2) - 0.5) * 0.04);

    const walls = (ring: readonly THREE.Vector2[], from: number, to: number, colour: THREE.Color, seen: number) => {
      let along = 0;
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length]!;
        const long = p.distanceTo(q);
        if (far?.turned(p, q)) return;
        const [a, b, c, d]: [V3, V3, V3, V3] = [[p.x, from, p.y], [q.x, from, q.y], [q.x, to, q.y], [p.x, to, p.y]];
        const [ua, ub] = [along, along + long];
        const [low, high] = [from - base, to - base];
        draw([a, c, b], [[ua, low, seen], [ub, high, seen], [ub, low, seen]], colour);
        draw([a, d, c], [[ua, low, seen], [ua, high, seen], [ub, high, seen]], colour);
        along += long;
      });
    };
    /** @param holes what it slopes to, at the height `inner` */
    const lid = (ring: readonly THREE.Vector2[], y: number, colour: THREE.Color, holes: THREE.Vector2[][] = [], inner = y) => {
      if (far && y > far.eye) return;
      const all = [...ring, ...holes.flat()];
      for (const [i, j, l] of THREE.ShapeUtils.triangulateShape([...ring], holes)) {
        const at = (n: number): V3 => [all[n]!.x, n < ring.length ? y : inner, all[n]!.y];
        draw([at(i!), at(l!), at(j!)], null, colour);
      }
    };

    // Shops, or an entrance, at the foot of what stands beside the track.
    const shops = detail === 2 && foot < base && top! > 2 * SHOP;
    if (shops) walls(corners, foot, base + SHOP, tint(shopfronts[k % shopfronts.length]!), 0);
    walls(corners, shops ? base + SHOP : foot, roof, tint(paint), detail === 2 ? 1 : Math.max(0, detail!) * 0.5);
    const covers = top! < paints.houses ? paints.tiles : paints.roofs;
    const cover = tint(covers[k % covers.length]!);
    const pitched = roofs[k];
    if (pitched) {
      const [high, ...tops] = pitched;
      const parts = tops.map((rings) => rings.map(ringOf));
      lid(corners, roof, cover, parts.map(([top]) => top!), roof + high);
      for (const [top, ...yards] of parts) {
        lid(top!, roof + high, cover, yards, paints.courts ? roof + high : roof);
        for (const yard of yards) {
          if (!paints.courts) continue;
          // Seen from inside: the other way round than the walls of the building.
          const turned = THREE.ShapeUtils.area(yard) > 0 === THREE.ShapeUtils.area(corners) > 0;
          walls(turned ? [...yard].reverse() : yard, base, roof + high, tint(paint), detail! * 0.5);
          lid(yard, base + 0.2, new THREE.Color(paints.courts));
        }
        if (!paints.courts) for (const yard of yards) lid(yard, roof, tint(paints.roofs[k % paints.roofs.length]!));
      }
    } else lid(corners, roof, cover);
    if (detail! > 0 && top! >= TOWER && !pitched) {
      const small = corners.map((p) => p.clone().lerp(middle, 0.6));
      walls(small, roof, roof + 3.5, tint(ROOFS[(k + 1) % ROOFS.length]!), 0);
      lid(small, roof + 3.5, tint(ROOFS[k % ROOFS.length]!));
    }
  });

  const material = facadeMaterial(paints.windows);
  return [...blocks].map(([key, { positions, colours, places }]) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    geometry.setAttribute('place', new THREE.Float32BufferAttribute(places, 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'City';
    mesh.castShadow = key.endsWith('true');
    mesh.receiveShadow = true;
    return mesh;
  });
}

/** Rows of windows between pale floors, by default in long bands. From far away they run into one even shade, so they never flicker. */
export function facadeMaterial([every, wall]: readonly [every: number, wall: number] = [7, 0.7]): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  // One program for each kind of window.
  material.customProgramCacheKey = () => `facade ${every} ${wall}`;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 place;\nvarying vec3 vPlace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = place;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec3 vPlace;
        /** Share of this pixel that is in the part of each step from 'from' to 1. */
        float opening(float at, float from) {
          float w = max(fwidth(at), 1e-4);
          float f = fract(at);
          float sharp = clamp((f - from) / w + 0.5, 0.0, 1.0) * clamp((1.0 - f) / w + 0.5, 0.0, 1.0);
          return mix(sharp, 1.0 - from, smoothstep(0.25, 0.6, w));
        }`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        if (vPlace.z > 0.0) {
          float glass = opening(vPlace.y / 3.2, 0.42) * opening(vPlace.x / ${every.toFixed(3)}, ${(wall / every).toFixed(3)});
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.29, 0.36), glass * 0.5 * vPlace.z);
        }`,
      );
  };
  return material;
}

function drawStreets(map: CityMap, room: Room, heightAt: (x: number, z: number) => number, outer: Outer | null = null): THREE.Mesh {
  const faces = new FlatBuilder();
  const [STEP, LONG] = [12, 60];
  for (const [width, ...line] of map.streets) {
    const points = Array.from({ length: line.length / 2 }, (_, i) => new THREE.Vector2(line[2 * i], line[2 * i + 1]));
    /** The two sides of the street at a point, square to the way it runs there. */
    const sides = (at: THREE.Vector2, way: THREE.Vector2): [V3, V3] => {
      const y = Math.max(heightAt(at.x, at.y), (map.riverbeds ? RIVER_LEVEL : map.sea) + BRIDGE) + STREET;
      const [nx, nz] = [(-way.y * width!) / 2, (way.x * width!) / 2];
      return [[at.x - nx, y, at.y - nz], [at.x + nx, y, at.y + nz]];
    };
    const open = (at: THREE.Vector2) => room.free(at.x, at.y, width! / 2);
    /** As far as the street goes from `from`, where there is room for it, towards `to`, where there isn't. */
    const end = (from: THREE.Vector2, to: THREE.Vector2) => {
      let [free, taken] = [from.clone(), to.clone()];
      while (free.distanceTo(taken) > 0.5) {
        const middle = free.clone().lerp(taken, 0.5);
        if (open(middle)) free = middle;
        else taken = middle;
      }
      return free;
    };
    /** Is the ground between two points one slope, with nothing in the way? Then the street is a single piece there. */
    const even = (from: THREE.Vector2, to: THREE.Vector2) => {
      const pieces = Math.ceil(from.distanceTo(to) / STEP);
      const [a, b] = [heightAt(from.x, from.y), heightAt(to.x, to.y)];
      return Array.from({ length: pieces + 1 }, (_, k) => k / pieces).every((share) => {
        const at = from.clone().lerp(to, share);
        return open(at) && Math.abs(heightAt(at.x, at.y) - (a + (b - a) * share)) < 0.03;
      });
    };
    let last: [V3, V3] | null = null;
    let left: THREE.Vector2 | null = null;
    points.forEach((p, i) => {
      const next = points[i + 1];
      const before = points[i - 1];
      const way = (next ?? p).clone().sub(before ?? p).normalize();
      const away = next && outer ? outer.away((p.x + next.x) / 2, (p.y + next.y) / 2) - p.distanceTo(next) / 2 : 0;
      if (away > LANES && width! < MAIN_STREET) {
        last = left = null;
        return;
      }
      const far = (map.rivers !== undefined || isParis(map)) && next !== undefined && [p, p.clone().lerp(next, 0.5), next].every((at) => room.fromRoad(at.x, at.y, FAR) > FAR);
      const steps = next && !(map.light && even(p, next)) ? Math.ceil(p.distanceTo(next) / (far ? LONG : away > FROM_AIR ? STEP * LONGER : STEP)) : 1;
      for (let k = 0; k < steps; k++) {
        const at = next ? p.clone().lerp(next, k / steps) : p;
        const here = k === 0 ? way : next!.clone().sub(p).normalize();
        const now = open(at) ? sides(at, here) : null;
        // Streets that the track cuts off go on right up to its barriers.
        const from = last ?? (now && left ? sides(end(at, left), here) : null);
        const to = now ?? (last && left ? sides(end(left, at), here) : null);
        if (from && to) faces.quad(from[0], from[1], to[1], to[0], ASPHALT);
        last = now;
        left = at;
      }
    });
  }
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(faces.build(), material);
  mesh.name = 'Streets';
  mesh.receiveShadow = true;
  return mesh;
}

/** The river and the sea lie at one level. The ground covers them wherever it is higher. */
function drawWater({ grid, shore, sea, coast }: CityMap): THREE.Mesh {
  const bytes = Int8Array.from(atob(shore), (c) => c.charCodeAt(0));
  const [x1, z1] = [grid.x + (grid.columns - 1) * grid.step, grid.z + (grid.rows - 1) * grid.step];
  const faces = new FlatBuilder();
  const coastAt = (z: number) => {
    if (coast.length === 0) return Infinity;
    const i = coast.findIndex(([, at]) => at! >= z);
    return coast[i < 0 ? coast.length - 1 : i]![0]!;
  };
  const c = new THREE.Color();
  const n = WAVES / grid.step;
  for (let row = 0; row * n < grid.rows - 1; row++)
    for (let column = 0; column * n < grid.columns - 1; column++) {
      const [i, j] = [Math.min(grid.columns - 1, column * n + n / 2), Math.min(grid.rows - 1, row * n + n / 2)];
      if (bytes[j * grid.columns + i]! >= 126) continue;
      const [x, z] = [grid.x + column * WAVES, grid.z + row * WAVES];
      const [right, down] = [Math.min(x1, x + WAVES), Math.min(z1, z + WAVES)];
      const out = x + WAVES / 2 - coastAt(z);
      const shade = (k: number) => {
        if (out > -60) c.lerpColors(SHALLOWS, DEEP, THREE.MathUtils.smoothstep(out, 20, 420));
        else c.copy(RIVER);
        return c.offsetHSL(0, 0, (hash2(column * 2 + k, row) - 0.5) * 0.025).clone();
      };
      const [a, b, d, e]: [V3, V3, V3, V3] = [[x, sea, z], [x, sea, down], [right, sea, down], [right, sea, z]];
      faces.tri(a, b, d, shade(0));
      faces.tri(a, d, e, shade(1));
    }
  // The open sea, out to the horizon.
  const flat = (points: [number, number][]) =>
    faces.quad(...(points.map(([x, z]) => [x, sea, z]) as [V3, V3, V3, V3]), DEEP);
  if (coast.length === 0) {
    const { west, east } = quays({ grid, shore });
    flat([[-HORIZON, z1], [-HORIZON, HORIZON], [HORIZON, HORIZON], [HORIZON, z1]]);
    flat([[-HORIZON, west], [-HORIZON, z1], [grid.x, z1], [grid.x, west]]);
    flat([[x1, east], [x1, z1], [HORIZON, z1], [HORIZON, east]]);
  } else {
    const [north, south] = [coastAt(grid.z), coastAt(z1)];
    flat([[x1, -HORIZON], [x1, HORIZON], [HORIZON, HORIZON], [HORIZON, -HORIZON]]);
    flat([[north, -HORIZON], [north, grid.z], [x1, grid.z], [x1, -HORIZON]]);
    flat([[south, z1], [south, HORIZON], [x1, HORIZON], [x1, z1]]);
  }
  const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }));
  mesh.name = 'Water';
  // Before the ground, which covers it in the view of the whole circuit too: there the ground leaves no depth behind.
  mesh.renderOrder = -1.5;
  mesh.receiveShadow = true;
  return mesh;
}

/** A lake as far as the eye can see. The ground covers it wherever it is higher. */
/** @param north where it ends, if land north of there is lower than the water */
function lake(sea: number, sky: string, north?: number): THREE.Mesh {
  const mesh = buildSea(sea, sky);
  if (north !== undefined) {
    // Small pieces, as far as the river: one huge sheet this little below the ground shows through it near its edge.
    const [wide, deep] = [9000, 4500];
    mesh.geometry.dispose();
    mesh.geometry = new THREE.PlaneGeometry(wide, deep, 12, 6).rotateX(-Math.PI / 2).translate(0, 0, north + deep / 2);
  }
  mesh.name = 'Water';
  // Before the land and the ground, which cover it in the view of the whole circuit too: there they leave no depth behind.
  mesh.renderOrder = -2.5;
  return mesh;
}

/** With the water to one side: where it meets the land along the western and the eastern edge of the ground that is drawn. */
function quays({ grid, shore }: Pick<CityMap, 'grid' | 'shore'>, north = false): { west: number; east: number } {
  const bytes = Int8Array.from(atob(shore), (c) => c.charCodeAt(0));
  const end = (column: number) => {
    let row = 0;
    while (row < grid.rows - 1 && bytes[row * grid.columns + column]! > 0 !== north) row++;
    return grid.z + row * grid.step;
  };
  return { west: end(0), east: end(grid.columns - 1) };
}

/** Land beyond the ground that is drawn, where the water is to the south or the north. */
function landBeside(map: CityMap, north: boolean, colour: THREE.ColorRepresentation): THREE.BufferGeometry {
  const { grid } = map;
  const x1 = grid.x + (grid.columns - 1) * grid.step;
  const { west, east } = quays(map, north);
  const faces = new FlatBuilder();
  const flat = (x: number, z: number, right: number, down: number) =>
    faces.quad([x, 0, z], [x, 0, down], [right, 0, down], [right, 0, z], colour);
  if (north) {
    const z1 = grid.z + (grid.rows - 1) * grid.step;
    flat(-HORIZON, z1, HORIZON, HORIZON);
    flat(-HORIZON, west, grid.x, z1);
    flat(x1, east, HORIZON, z1);
    return faces.build();
  }
  flat(-HORIZON, -HORIZON, HORIZON, grid.z);
  flat(-HORIZON, grid.z, grid.x, west);
  flat(x1, grid.z, HORIZON, east);
  return faces.build();
}

/** Land beyond the ground that is drawn, as far as the coast. */
function landWest({ grid, coast }: CityMap): THREE.BufferGeometry {
  const south = grid.z + (grid.rows - 1) * grid.step;
  const x1 = grid.x + (grid.columns - 1) * grid.step;
  const faces = new FlatBuilder();
  const flat = (x: number, z: number, right: number, down: number) =>
    faces.quad([x, 0, z], [x, 0, down], [right, 0, down], [right, 0, z], SUBURBS);
  flat(-HORIZON, -HORIZON, coast[0]![0]!, grid.z);
  flat(-HORIZON, grid.z, x1, south);
  flat(-HORIZON, south, coast.at(-1)![0]!, HORIZON);
  return faces.build();
}

/** Three lines of surf along the beach, broken up. */
function drawFoam({ coast, sea }: CityMap): THREE.Mesh {
  const faces = new FlatBuilder();
  const STEP = 12;
  const last = coast.at(-1)![1]!;
  const at = (z: number) => {
    const i = Math.max(1, coast.findIndex(([, v]) => v! >= z));
    const [a, b] = [coast[i - 1]!, coast[i]!];
    return THREE.MathUtils.mapLinear(z, a[1]!, b[1]!, a[0]!, b[0]!);
  };
  [6, 24, 46].forEach((out, line) => {
    const edge = (z: number, k: number): { x: number; wide: number } => {
      const swell = Math.sin(z / 37 + line * 2) * 3 + Math.sin(z / 90 + line) * 4;
      const wide = line === 0 ? 2.4 + hash2(k, line) : Math.max(0, Math.sin(z / 58 + line * 1.7) * 2.6 + hash2(k, line) - 0.4);
      return { x: at(z) + out + swell, wide };
    };
    for (let z = coast[0]![1]!, k = 0; z + STEP <= last; z += STEP, k++) {
      const [a, b] = [edge(z, k), edge(z + STEP, k + 1)];
      if (a.wide + b.wide === 0) continue;
      const y = sea + 0.14;
      faces.quad([a.x, y, z], [b.x, y, z + STEP], [b.x + b.wide, y, z + STEP], [a.x + a.wide, y, z], FOAM);
    }
  });
  const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  mesh.name = 'Foam';
  return mesh;
}

/** Lines of breaking waves, broken up: the one on the beach all the way, those farther out in long stretches. */
function drawSurf(surf: readonly number[][], sea: number): THREE.Mesh {
  const faces = new FlatBuilder();
  const y = sea + 0.14;
  surf.forEach(([off, ...line], k) => {
    const count = line.length / 2;
    const edges = Array.from({ length: count }, (_, i): [V3, V3] => {
      const at = (j: number) => {
        const n = THREE.MathUtils.clamp(j, 0, count - 1);
        return [line[2 * n]!, line[2 * n + 1]!] as const;
      };
      const [[ax, az], [bx, bz]] = [at(i - 1), at(i + 1)];
      const long = Math.hypot(bx - ax, bz - az) || 1;
      const [nx, nz] = [(az - bz) / long, (bx - ax) / long];
      const [x, z] = at(i);
      const swell = Math.sin(i / 3.1 + k * 2) * 2.5 + Math.sin(i / 7.7 + k) * 3.5;
      const wide = off! < 10 ? 1.2 + 1.3 * hash2(i, k) : Math.max(0, Math.sin(i / 4.1 + k * 1.7) * 1.7 + 1.5 * hash2(i, k) - 0.6);
      return [[x + nx * (swell - wide), y, z + nz * (swell - wide)], [x + nx * (swell + wide), y, z + nz * (swell + wide)]];
    });
    edges.slice(1).forEach(([c, d], i) => {
      const [a, b] = edges[i]!;
      if (Math.hypot(b[0] - a[0], b[2] - a[2]) + Math.hypot(d[0] - c[0], d[2] - c[2]) > 0) faces.quad(a, b, d, c, FOAM);
    });
  });
  const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 }));
  mesh.name = 'Foam';
  return mesh;
}

/** Floating docks: narrow grey decks just above the water. */
function drawDocks(docks: readonly number[][], sea: number): THREE.Mesh {
  const faces = new FlatBuilder();
  for (const line of docks)
    for (let i = 0; i + 3 < line.length; i += 2) faces.wall([line[i]!, sea - 0.2, line[i + 1]!], [line[i + 2]!, sea - 0.2, line[i + 3]!], 0.75, 2.4, '#b8b2a4');
  const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  mesh.name = 'Docks';
  mesh.receiveShadow = true;
  return mesh;
}

function umbrella(faces: FlatBuilder, heightAt: (x: number, z: number) => number, x: number, z: number, k: number): void {
  const y = heightAt(x, z);
  faces.wall([x - 0.04, y, z], [x + 0.04, y, z], 2.2, 0.08, '#e8e4da');
  const colour = UMBRELLAS[Math.floor(hash2(k, 5) * UMBRELLAS.length)]!;
  const rim = (i: number): V3 => [x + Math.cos((i / 6) * Math.PI * 2) * 1.5, y + 1.9, z + Math.sin((i / 6) * Math.PI * 2) * 1.5];
  for (let i = 0; i < 6; i++) faces.tri(rim(i + 1), rim(i), [x, y + 2.6, z], i % 2 ? colour : '#f6f3ea');
}

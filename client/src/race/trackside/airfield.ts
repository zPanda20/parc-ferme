/**
 * What lies around an old airport, from tracks/airfield/: the city with its real heights and roofs, streets, parks and
 * cemeteries, runways and paths, and the trees. tracks/source/airfield.py makes that file. All of it is level.
 */
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import berlin from '../../../../tracks/airfield/berlin.json';
import { FlatBuilder, hash2, type V3 } from './build';
import { Facades, facadeMaterial } from './city';
import type { Palette } from './looks';
import { drawTrees } from './trees';

/** An outline and then its holes, as x, z of each corner. */
type Area = number[][];

interface Airfield {
  ground: Record<string, Area[]>;
  paint: [colour: string, ...area: Area][];
  roofs: string[];
  /** Height (m), the number of its roof's colour, how much there is to see of its windows (0 to 2), outline and courtyards. */
  buildings: [height: number, roof: number, detail: number, ...area: Area][];
  trees: number[];
}

/** Both ways round Berlin start on the same line. */
export const AIRFIELD = berlin as unknown as Airfield;

const GROUND: Record<string, string> = {
  concrete: '#a19a8d', asphalt: '#7c7d7e', street: '#64676b', path: '#a39d8c', pitch: '#5b8a4c', wood: '#5d7146', city: '#92938a',
};
/** Pale render and old brick. */
const WALLS = ['#d8cfbd', '#cbc4b6', '#ddd8cb', '#c4b9a4', '#d2c3a6', '#b9b4aa'];
/** Buildings that stand this near each other share a mesh (m). */
const BLOCK = 500;
/** This far above the ground, which is a little under the track's level away from the road (m). */
const LIFT = 0.03;
const FOOT = -1.2;

const corners = (ring: readonly number[]) => Array.from({ length: ring.length / 2 }, (_, i) => new THREE.Vector2(ring[2 * i], ring[2 * i + 1]));

/** Lays a flat area down. */
function lay([outline, ...holes]: Area, tri: (a: THREE.Vector2, b: THREE.Vector2, c: THREE.Vector2) => void): void {
  const rings = [corners(outline!), ...holes.map(corners)];
  const all = rings.flat();
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(rings[0]!, rings.slice(1))) tri(all[a!]!, all[b!]!, all[c!]!);
}

/**
 * Paint and other thin layers on the ground: one with a higher `over` lies on top. What lies `under` the roads is painted
 * onto the ground before anything else is drawn, or from far away it would cover them.
 */
export function layer(faces: FlatBuilder, name: string, over: number, under = false): THREE.Mesh {
  const mesh = new THREE.Mesh(
    faces.build(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -over, polygonOffsetUnits: -over }),
  );
  mesh.name = name;
  mesh.receiveShadow = true;
  if (under) {
    mesh.material.depthWrite = false;
    mesh.renderOrder = -0.9 + over / 10;
  }
  return mesh;
}

export function flatArea(faces: FlatBuilder, area: Area, y: number, colour: THREE.ColorRepresentation): void {
  lay(area, (a, b, c) => {
    // Facing up, whichever way round the outline goes.
    const up = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0;
    const [p, q] = up ? [b, c] : [c, b];
    faces.tri([a.x, y, a.y], [p.x, y, p.y], [q.x, y, q.y], colour);
  });
}

export function buildAirfield({ ground, buildings, roofs, trees }: Airfield, palette: Palette): { meshes: THREE.Mesh[]; solids: Solid[] } {
  const floor = new FlatBuilder();
  for (const [kind, areas] of Object.entries(ground)) for (const area of areas) flatArea(floor, area, LIFT, GROUND[kind]!);

  const blocks = new Map<string, Facades>();
  buildings.forEach(([height, roof, detail, ...area], k) => {
    const [x, z] = area[0] as [number, number];
    const key = `${Math.floor(x / BLOCK)},${Math.floor(z / BLOCK)}`;
    let faces = blocks.get(key);
    if (!faces) blocks.set(key, (faces = new Facades()));
    const tint = (hex: string) => new THREE.Color(hex).offsetHSL(0, 0, (hash2(k, 2) - 0.5) * 0.04);
    // The container homes and other low halls have walls like their roofs.
    const wall = tint(height < 4 ? '#c9ccca' : WALLS[Math.floor(hash2(k, 1) * WALLS.length)]!);
    for (const ring of area.map(corners)) {
      let along = 0;
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length]!;
        const next = along + p.distanceTo(q);
        const [a, b, c, d]: [V3, V3, V3, V3] = [[p.x, FOOT, p.y], [q.x, FOOT, q.y], [q.x, height, q.y], [p.x, height, p.y]];
        const seen = height < 4 ? 0 : detail / 2;
        faces!.tri([a, b, c], [[along, 0, seen], [next, 0, seen], [next, height, seen]], wall);
        faces!.tri([a, c, d], [[along, 0, seen], [next, height, seen], [along, height, seen]], wall);
        along = next;
      });
    }
    lay(area, (a, b, c) => faces!.tri([[a.x, height, a.y], [b.x, height, b.y], [c.x, height, c.y]], null, tint(roofs[roof]!)));
  });
  const material = facadeMaterial();
  material.side = THREE.DoubleSide;
  const city = [...blocks.values()].map(({ positions, colours, places }) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    geometry.setAttribute('place', new THREE.Float32BufferAttribute(places, 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'City';
    mesh.receiveShadow = true;
    return mesh;
  });

  // Crowns without trunks: nobody gets near them.
  const planted = Array.from({ length: trees.length / 2 }, (_, i) => ({
    x: trees[2 * i]!, z: trees[2 * i + 1]!, size: 1 + hash2(i, 5) * 0.55, round: hash2(i, 6) < palette.round, bare: true,
  }));
  const woods = drawTrees({ heightAt: () => -0.8 }, planted, palette);
  for (const mesh of woods) mesh.castShadow = false;
  return {
    meshes: [layer(floor, 'Airfield', 1, true), ...city, ...woods],
    solids: city.map(({ geometry }) => ({ positions: geometry.attributes.position!.array, index: null })),
  };
}

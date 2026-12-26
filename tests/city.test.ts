import { barriersOf, Track } from 'race-manager-3d-engine';
import type * as THREE from 'three';
import { expect, test } from 'vitest';
import { buildCity } from '../client/src/race/trackside/city';
import { lookOf } from '../client/src/race/trackside/looks';
import { OWN_PITS } from '../client/src/race/trackside/ownPits';
import { Room } from '../client/src/race/trackside/room';
import { runoff } from '../rules/openwheel/runoff';
import { trackDef } from '../shared/track';

const track = new Track(trackDef('surfers-paradise'));
const room = new Room(track, barriersOf(track, runoff.width));
const city = buildCity(track, room, lookOf(track.def.id).palette)!;
const { main } = track.paths;

const corners = (names: readonly string[]): [x: number, y: number, z: number][] =>
  city.meshes
    .filter(({ name }) => names.includes(name))
    .flatMap(({ geometry }) => {
      const { array } = geometry.attributes.position as THREE.BufferAttribute;
      return Array.from({ length: array.length / 3 }, (_, i) => [array[3 * i]!, array[3 * i + 1]!, array[3 * i + 2]!] as [number, number, number]);
    });

test('only circuits with a map of their town get one', () => {
  const other = new Track(trackDef('spa'));
  expect(buildCity(other, new Room(other, barriersOf(other, runoff.width)), lookOf('spa').palette)).toBeNull();
});

test('nothing of the town stands on the track', () => {
  // Leaves may hang over a wall a little.
  expect(corners(['City', 'Trees']).filter(([x, , z]) => !room.free(x, z, -0.8))).toEqual([]);
});

test('the town leaves the land beside the track as the race has it', () => {
  for (let s = 0; s < main.length; s += 15)
    for (const lateral of [-main.halfAt(s), 0, main.halfAt(s)]) {
      const [x, z] = main.pointAt(s, lateral);
      expect(city.ground.heightAt(x, z)).toBeCloseTo(track.heightAt(x, z), 5);
    }
});

test('the track is on dry land and the sea is east of it', () => {
  const [x0, , x1] = track.bounds();
  const water = corners(['Water'])[0]![1];
  for (let s = 0; s < main.length; s += 15) expect(track.heightAt(...main.pointAt(s))).toBeGreaterThan(water + 0.5);
  expect(city.ground.heightAt(x1 + 300, 0)).toBeLessThan(water);
  expect(city.ground.heightAt((x0 + x1) / 2, 900)).toBeGreaterThan(water);
});

test('it stays light enough for a laptop', () => {
  const triangles = city.meshes.reduce((sum, { geometry }) => sum + geometry.attributes.position!.count / 3, 0);
  expect(triangles).toBeLessThan(80_000);
  // Each mesh is a draw call.
  expect(city.meshes.length).toBeLessThan(110);
});

const beach = new Track(trackDef('long-beach'));
const space = new Room(beach, barriersOf(beach, runoff.width));
const harbour = buildCity(beach, space, lookOf('long-beach').palette)!;
const cornersOf = (meshes: readonly THREE.Mesh[]): [x: number, y: number, z: number][] =>
  meshes.flatMap(({ geometry }) => {
    const { array } = geometry.attributes.position as THREE.BufferAttribute;
    return Array.from({ length: array.length / 3 }, (_, i) => [array[3 * i]!, array[3 * i + 1]!, array[3 * i + 2]!] as [number, number, number]);
  });

test('Long Beach has its town on dry land and its harbour to the south', () => {
  expect(new Set(harbour.meshes.map(({ name }) => name))).toEqual(new Set(['City', 'Docks', 'Landmarks', 'Spray', 'Streets', 'Water']));
  const water = cornersOf(harbour.meshes.filter(({ name }) => name === 'Water'))[0]![1];
  const lap = beach.paths.main;
  for (let s = 0; s < lap.length; s += 15) {
    const [x, z] = lap.pointAt(s);
    expect(beach.heightAt(x, z)).toBeGreaterThan(water + 0.5);
    expect(harbour.ground.heightAt(x, z)).toBeCloseTo(beach.heightAt(x, z), 5);
  }
  expect(harbour.ground.heightAt(0, beach.bounds()[3] + 700)).toBeLessThan(water);
});

test('nothing of Long Beach stands on the track, and it stays light', () => {
  const left = new Room(beach, barriersOf(beach, runoff.width), harbour.closed);
  const plants = harbour.plant(left);
  const buildings = harbour.meshes.filter(({ name }) => name === 'City');
  // Leaves may hang over a wall a little.
  expect(cornersOf([...buildings, ...plants.meshes]).filter(([x, , z]) => !space.free(x, z, -0.8))).toEqual([]);
  const triangles = cornersOf([...harbour.meshes, ...plants.meshes]).length / 3;
  const afloat = harbour.boats.reduce((sum, { geometry, count }) => sum + (geometry.attributes.position!.count / 3) * count, 0);
  expect(triangles).toBeLessThan(80_000);
  expect(afloat).toBeLessThan(60_000);
  expect(harbour.meshes.length + plants.meshes.length + harbour.boats.length).toBeLessThan(110);
  for (const boat of harbour.boats) expect(boat.count).toBeGreaterThan(0);
});

test('the landmarks of Long Beach keep off the track, and its footbridges go over it', () => {
  const landmarks = harbour.meshes.filter(({ name }) => name === 'Landmarks');
  let over = 0;
  for (const { geometry } of landmarks) {
    const { array } = geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < array.length; i += 3) {
      const [x, y, z] = [array[i]!, array[i + 1]!, array[i + 2]!];
      if (space.free(x, z)) continue;
      over++;
      expect(y - beach.heightAt(x, z)).toBeGreaterThan(4.5);
    }
  }
  expect(over).toBeGreaterThan(0);
  expect(landmarks.reduce((sum, { geometry }) => sum + geometry.attributes.position!.count / 3, 0)).toBeLessThan(35_000);
});

const airport = new Track(trackDef('cleveland'));
const field = new Room(airport, barriersOf(airport, runoff.width));
const burke = buildCity(airport, field, lookOf('cleveland').palette)!;

test('Cleveland has its lake to the north and its airport on dry land', () => {
  expect(new Set(burke.meshes.map(({ name }) => name))).toEqual(new Set(['Aprons', 'City', 'Landmarks', 'Markings', 'Planes', 'Skyline', 'Streets', 'Water']));
  const water = burke.meshes.find(({ name }) => name === 'Water')!.position.y;
  const lap = airport.paths.main;
  for (let s = 0; s < lap.length; s += 15) {
    const [x, z] = lap.pointAt(s);
    expect(airport.heightAt(x, z)).toBeGreaterThan(water + 0.5);
    expect(burke.ground.heightAt(x, z)).toBeCloseTo(airport.heightAt(x, z), 5);
  }
  expect(burke.ground.heightAt(0, airport.bounds()[1] - 300)).toBeLessThan(water);
  expect(burke.ground.heightAt(0, airport.bounds()[3] + 300)).toBeGreaterThan(water);
  // The land beyond has to be above the lake, which reaches under it.
  expect(burke.landHeight).toBeGreaterThan(water);
});

test('nothing at Cleveland stands on the track, and it stays light', () => {
  const plants = burke.plant(new Room(airport, barriersOf(airport, runoff.width), burke.closed));
  const planes = burke.meshes.filter((mesh) => mesh.name === 'Planes') as THREE.InstancedMesh[];
  const parked = planes.flatMap((mesh) =>
    Array.from({ length: mesh.count }, (_, i) => [mesh.instanceMatrix.array[16 * i + 12]!, mesh.instanceMatrix.array[16 * i + 14]!] as const),
  );
  expect(parked.length).toBeGreaterThan(12);
  expect(parked.filter(([x, z]) => !field.clearOfLap(x, z, 10))).toEqual([]);
  // The windsock is inside the lap; all else is outside it. Leaves may hang over a wall a little.
  const standing = cornersOf([...burke.meshes.filter(({ name }) => ['City', 'Landmarks', 'Skyline'].includes(name)), ...plants.meshes]);
  expect(standing.filter(([x, , z]) => !field.clearOfLap(x, z, -0.8))).toEqual([]);
  const each = planes.reduce((sum, { geometry, count }) => sum + (geometry.attributes.position!.count / 3) * count, 0);
  const fixed = cornersOf([...burke.meshes.filter(({ name }) => name !== 'Planes'), ...plants.meshes]).length / 3;
  expect(each + fixed).toBeLessThan(60_000);
  expect(burke.meshes.length + plants.meshes.length + burke.boats.length).toBeLessThan(110);
});

test('downtown Cleveland stands to the south-west of its airport, with Key Tower the highest', () => {
  const skyline = cornersOf(burke.meshes.filter(({ name }) => name === 'Skyline'));
  const [x, y, z] = skyline.reduce((top, p) => (p[1] > top[1] ? p : top));
  // On the bluff, 20 m above the airport.
  expect(y).toBeCloseTo(309, 0);
  expect(x).toBeLessThan(airport.bounds()[0]);
  expect(z).toBeGreaterThan(airport.bounds()[3]);
  expect(Math.max(...cornersOf(burke.meshes.filter(({ name }) => name === 'City')).map(([, high]) => high))).toBeLessThan(y);
});

const redHook = new Track(trackDef('new-york'));
const quayside = new Room(redHook, barriersOf(redHook, runoff.width));
const port = buildCity(redHook, quayside, lookOf('new-york').palette)!;

test('Red Hook has water around it, and its lap on dry land', () => {
  const names = new Set(port.meshes.map(({ name }) => name));
  for (const name of ['City', 'Containers', 'Landmarks', 'Markings', 'Ships', 'Skyline', 'Streets', 'Trees', 'Water']) expect(names).toContain(name);
  const water = port.meshes.find(({ name }) => name === 'Water')!.position.y;
  const lap = redHook.paths.main;
  for (let s = 0; s < lap.length; s += 15) {
    const [x, z] = lap.pointAt(s);
    expect(redHook.heightAt(x, z)).toBeGreaterThan(water + 0.5);
    expect(port.ground.heightAt(x, z)).toBeCloseTo(redHook.heightAt(x, z), 5);
  }
  // The Atlantic Basin between the piers, and Buttermilk Channel.
  for (const [x, z] of [[-150, -60], [-500, -150], [-300, -400]] as const) expect(port.ground.heightAt(x, z)).toBeLessThan(water);
  expect(port.landHeight).toBeGreaterThan(water);
});

test('nothing of the port stands on the track, but gantries over it and paint on it', () => {
  const inTheWay = port.meshes.filter(({ name }) => ['City', 'Landmarks', 'Ships', 'Skyline'].includes(name)).flatMap(({ name, geometry }) => {
    const { array } = geometry.attributes.position as THREE.BufferAttribute;
    return Array.from({ length: array.length / 3 }, (_, i) => [array[3 * i]!, array[3 * i + 1]!, array[3 * i + 2]!] as const)
      .filter(([x, y, z]) => !quayside.free(x, z, -0.3) && y < redHook.heightAt(x, z) + 6)
      .map((at) => [name, ...at]);
  });
  expect(inTheWay).toEqual([]);
  const stacks = port.meshes.find(({ name }) => name === 'Containers') as THREE.InstancedMesh;
  const places = Array.from({ length: stacks.count }, (_, i) => [stacks.instanceMatrix.array[16 * i + 12]!, stacks.instanceMatrix.array[16 * i + 14]!] as const);
  expect(places.length).toBeGreaterThan(500);
  expect(places.filter(([x, z]) => !quayside.free(x, z, 9) || !port.closed(x, z, 0))).toEqual([]);
});

test('New York stays light', () => {
  const triangles = [...port.meshes, ...port.boats].reduce((sum, mesh) => {
    const { index, attributes } = mesh.geometry;
    return sum + ((index?.count ?? attributes.position!.count) / 3) * ((mesh as THREE.InstancedMesh).count ?? 1);
  }, 0);
  expect(triangles).toBeLessThan(120_000);
});

const medina = new Track(trackDef('marrakesh'));
const between = new Room(medina, barriersOf(medina, runoff.width));
const oasis = buildCity(medina, between, lookOf('marrakesh').palette)!;

test('Marrakesh has its town, hotels and garden wall on dry land that slopes as the track does', () => {
  expect(new Set(oasis.meshes.map(({ name }) => name))).toEqual(new Set(['City', 'Landmarks', 'Pools', 'Streets']));
  const [x0, z0, x1, z1] = medina.bounds();
  for (const [x, z] of [[x0 - 300, z0 - 300], [0, 0], [x1 + 300, z1 + 300], [100, -400]] as const) expect(oasis.ground.heightAt(x, z)).toBe(medina.heightAt(x, z));
  // Far away the land lies just under the ground that is drawn, or it would show through.
  const { array } = oasis.land.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < array.length; i += 3) expect(array[i + 1]! + oasis.landHeight).toBeCloseTo(medina.heightAt(array[i]!, array[i + 2]!) - 1, 1);
});

test('nothing of Marrakesh stands on the track, and it stays light', () => {
  const plants = oasis.plant(new Room(medina, barriersOf(medina, runoff.width), oasis.closed));
  // Leaves may hang over a wall a little.
  expect(cornersOf([...oasis.meshes.filter(({ name }) => name !== 'Streets'), ...plants.meshes]).filter(([x, , z]) => !between.free(x, z, -0.8))).toEqual([]);
  expect(cornersOf([...oasis.meshes, ...plants.meshes]).length / 3).toBeLessThan(75_000);
  expect(oasis.meshes.length + plants.meshes.length).toBeLessThan(60);
});

test('the pit buildings, boards and lamps of Marrakesh keep off the track', () => {
  const { solids } = OWN_PITS.marrakesh!.build(medina);
  const over = new Set<number>();
  for (const { positions } of solids)
    for (let i = 0; i < positions.length; i += 3) {
      const [x, y, z] = [positions[i]!, positions[i + 1]!, positions[i + 2]!];
      if (between.clearOfLap(x, z, 0)) continue;
      const up = y - medina.heightAt(x, z);
      if (up < 4.5) over.add(Math.round(x) * 10_000 + Math.round(z));
    }
  expect([...over]).toEqual([]);
});

const seafront = new Track(trackDef('punta-del-este'));
const walled = new Room(seafront, barriersOf(seafront, runoff.width));
const brava = buildCity(seafront, walled, lookOf('punta-del-este').palette)!;

test('Punta del Este has its towers, its streets, its beach and the ocean, with the track on dry land', () => {
  expect(new Set(brava.meshes.map(({ name }) => name))).toEqual(new Set(['City', 'Foam', 'Streets', 'Water']));
  expect(cornersOf(brava.meshes.filter(({ name }) => name === 'City')).filter(([x, , z]) => !walled.free(x, z, -0.8))).toEqual([]);
  const water = brava.meshes.find(({ name }) => name === 'Water')!.position.y;
  const lap = seafront.paths.main;
  for (let s = 0; s < lap.length; s += 15) {
    const [x, z] = lap.pointAt(s);
    expect(seafront.heightAt(x, z)).toBeGreaterThan(water + 1);
    expect(brava.ground.heightAt(x, z)).toBeCloseTo(seafront.heightAt(x, z), 5);
  }
  // The ocean is to the south-east, and the bay across the peninsula.
  expect(brava.ground.heightAt(500, 300)).toBeLessThan(water);
  expect(brava.ground.heightAt(-1000, 0)).toBeLessThan(water);
  expect(brava.landHeight).toBeGreaterThan(water);
});

test('the surf of Punta del Este breaks on the water, and its streets stop at the barriers', () => {
  const surf = cornersOf(brava.meshes.filter(({ name }) => name === 'Foam'));
  expect(surf.length).toBeGreaterThan(0);
  // The line on the beach may wash over the sand a little.
  expect(surf.filter(([x, y, z]) => brava.ground.heightAt(x, z) > y + 1)).toEqual([]);
  expect(cornersOf(brava.meshes.filter(({ name }) => name === 'Streets')).filter(([x, , z]) => !walled.free(x, z, -0.8))).toEqual([]);
  expect(cornersOf(brava.meshes).length / 3).toBeLessThan(80_000);
});

test('the paddock of Punta del Este keeps off the track, and reaches the beach but not the water', () => {
  const { solids } = OWN_PITS['punta-del-este']!.build(seafront, brava.ground.heightAt);
  const pit = seafront.paths.pit!;
  const water = brava.meshes.find(({ name }) => name === 'Water')!.position.y;
  const [inTheWay, wet] = [[] as number[][], [] as number[][]];
  let far = 0;
  for (const { positions } of solids)
    for (let i = 0; i < positions.length; i += 3) {
      const [x, y, z] = [positions[i]!, positions[i + 1]!, positions[i + 2]!];
      const lane = pit.project(x, z);
      if (y - seafront.heightAt(x, z) < 4.5 && (!walled.clearOfLap(x, z, 0) || lane.dist < pit.halfAt(lane.s))) inTheWay.push([x, y, z]);
      if (brava.ground.heightAt(x, z) < water) wet.push([x, y, z]);
      far = Math.max(far, lane.dist);
    }
  expect(inTheWay).toEqual([]);
  expect(wet).toEqual([]);
  expect(far).toBeGreaterThan(80);
});

const colombo = new Track(trackDef('rome'));
const walls = new Room(colombo, barriersOf(colombo, runoff.width));
const eur = buildCity(colombo, walls, lookOf('rome').palette)!;

test('Rome has its palaces, La Nuvola with its cloud and the streets of the EUR on the hills of the track', () => {
  expect(new Set(eur.meshes.map(({ name }) => name))).toEqual(new Set(['City', 'Cloud', 'Glass', 'Landmarks', 'Streets']));
  for (const [x, z] of [[0, 0], [-650, -256], [135, 47], [-192, 95]] as const) expect(eur.ground.heightAt(x, z)).toBe(colombo.heightAt(x, z));
  // Far away the land lies just under the ground that is drawn, and only around it.
  const [x0, z0, x1, z1] = eur.ground.bounds;
  const { array } = eur.land.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < array.length; i += 3) {
    const [x, y, z] = [array[i]!, array[i + 1]!, array[i + 2]!];
    expect(x > x0 && x < x1 && z > z0 && z < z1).toBe(false);
    expect(y + eur.landHeight).toBeCloseTo(colombo.heightAt(x, z) - 1, 1);
  }
});

test('the landmarks of Rome are as high as the real ones', () => {
  const corners = cornersOf(eur.meshes.filter(({ name }) => name === 'Landmarks'));
  const top = (x: number, z: number, reach: number) => Math.max(...corners.filter((p) => Math.hypot(p[0] - x, p[2] - z) < reach).map((p) => p[1])) - colombo.heightAt(x, z);
  // From the ground in the middle, which can lie higher than the corners. The obelisk, the Palazzo della Civiltà with its podium, the hall of the Palazzo dei Congressi, and the basilica.
  for (const [x, z, reach, high] of [[-192, 95, 8, 45], [-651, -257, 45, 68], [115, 41, 32, 37], [-1150, 78, 30, 72]] as const) {
    expect(top(x, z, reach)).toBeGreaterThan(high - 4);
    expect(top(x, z, reach)).toBeLessThan(high + 6);
  }
});

test('nothing of Rome stands on the track, and it stays light', () => {
  const plants = eur.plant(new Room(colombo, barriersOf(colombo, runoff.width), eur.closed));
  // Leaves may hang over a wall a little.
  expect(cornersOf([...eur.meshes.filter(({ name }) => name !== 'Streets'), ...plants.meshes]).filter(([x, , z]) => !walls.free(x, z, -0.8))).toEqual([]);
  expect(cornersOf([...eur.meshes, ...plants.meshes]).length / 3).toBeLessThan(80_000);
  expect(eur.meshes.length + plants.meshes.length).toBeLessThan(75);
});

const invalides = new Track(trackDef('paris'));
const barriers = new Room(invalides, barriersOf(invalides, runoff.width));
const paris = buildCity(invalides, barriers, lookOf('paris').palette)!;

test('Paris has Les Invalides with its dry moat, and the Seine between its quays', () => {
  expect(new Set(paris.meshes.map(({ name }) => name))).toEqual(new Set(['City', 'Gold', 'Landmarks', 'Lawns', 'Streets', 'Water']));
  const below = (x: number, z: number) => invalides.heightAt(x, z) - paris.ground.heightAt(x, z);
  // In the Cour d'honneur, in the moat west of the forecourt, and in the river beside the Pont Alexandre III.
  expect(below(-50, 234)).toBe(0);
  expect(below(-146.5, 98.5)).toBeGreaterThan(2);
  expect(below(60, -560)).toBeGreaterThan(8);
  // The moat and the river stay off the road and what is beside it.
  const { main } = invalides.paths;
  for (let s = 0; s < main!.length; s += 5) {
    const [x, z] = main!.pointAt(s);
    for (const [dx, dz] of [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]] as const) expect(below(x + dx, z + dz)).toBe(0);
  }
});

test('the landmarks of Paris are as high as the real ones', () => {
  const corners = cornersOf(paris.meshes.filter(({ name }) => name === 'Landmarks' || name === 'Gold'));
  // The dome with its spire, the north front, the Eiffel Tower and the Tour Montparnasse.
  for (const [x, z, reach, high] of [[-64, 398, 8, 107], [-137, 172, 12, 24], [-1390, 26, 20, 330], [628, 1832, 40, 210]] as const) {
    const top = Math.max(...corners.filter((p) => Math.hypot(p[0] - x, p[2] - z) < reach).map((p) => p[1])) - invalides.heightAt(x, z);
    expect(top).toBeGreaterThan(high - 3);
    expect(top).toBeLessThan(high + 3);
  }
});

test('nothing of Paris stands on the track, and what is far off is light', () => {
  const plants = paris.plant(new Room(invalides, barriersOf(invalides, runoff.width), paris.closed));
  const lap = Array.from({ length: 96 }, (_, i) => invalides.paths.main!.pointAt(i * 20));
  const away = ([x, , z]: readonly number[]) => Math.min(...lap.map(([a, b]) => Math.hypot(a - x!, b - z!)));
  const corners = cornersOf([...paris.meshes.filter(({ name }) => name !== 'Streets'), ...plants.meshes]);
  // The walls are 7.25 m from the middle of the road, and farther where a street goes straight on.
  expect(corners.filter((p) => away(p) < 40 && !barriers.free(p[0], p[2], -0.8))).toEqual([]);
  expect(corners.length / 3).toBeLessThan(150_000);
  expect(corners.filter((p) => away(p) > 450).length / 3).toBeLessThan(13_000);
  expect(paris.meshes.length + plants.meshes.length).toBeLessThan(75);
});

const anhembi = new Track(trackDef('sao-paulo'));
const avenue = new Room(anhembi, barriersOf(anhembi, runoff.width));
const sampa = buildCity(anhembi, avenue, lookOf('sao-paulo').palette)!;

test('São Paulo has its streets, its exhibition hall and its rivers in their beds, on the ground of the track', () => {
  expect(new Set(sampa.meshes.map(({ name }) => name))).toEqual(new Set(['City', 'Landmarks', 'Markings', 'Paint', 'River', 'Streets']));
  for (const [x, z] of [[0, 0], [300, 190], [800, -100]] as const) expect(sampa.ground.heightAt(x, z)).toBe(anhembi.heightAt(x, z));
  const hall = cornersOf(sampa.meshes.filter(({ name }) => name === 'Landmarks')).filter(([x]) => x > 700);
  expect(Math.max(...hall.map(([, y]) => y))).toBeGreaterThan(18);
  // The water lies under the banks and under every street that crosses it.
  const water = Math.max(...cornersOf(sampa.meshes.filter(({ name }) => name === 'River')).map(([, y]) => y));
  expect(Math.min(...cornersOf(sampa.meshes.filter(({ name }) => name === 'Streets')).map(([, y]) => y))).toBeGreaterThan(water + 2);
  expect(anhembi.heightAt(300, 190)).toBeLessThan(water);
});

test('nothing of São Paulo stands on the track, and it stays light', () => {
  const plants = sampa.plant(new Room(anhembi, barriersOf(anhembi, runoff.width), sampa.closed));
  const flat = ['Streets', 'Paint', 'Markings'];
  expect(cornersOf([...sampa.meshes.filter(({ name }) => !flat.includes(name)), ...plants.meshes]).filter(([x, , z]) => !avenue.free(x, z, -0.8))).toEqual([]);
  expect(cornersOf([...sampa.meshes, ...plants.meshes]).length / 3).toBeLessThan(55_000);
  expect(sampa.meshes.length + plants.meshes.length).toBeLessThan(60);
});

test("Montreal leaves out only what stands far from the lap", async () => {
  const { default: map } = await import('../tracks/city/montreal-street.json');
  const lap = new Track(trackDef('montreal-street')).paths.main;
  const away = (x: number, z: number) => Math.hypot(...([0, 1] as const).map((k) => lap.pointAt(lap.project(x, z).s, 0)[k] - [x, z][k]!));
  expect(map.hidden.buildings.length).toBeGreaterThan(200);
  for (const k of map.hidden.buildings) {
    const ring = map.buildings[k]!.slice(3);
    for (let i = 0; i < ring.length; i += 2) expect(away(ring[i]!, ring[i + 1]!)).toBeGreaterThan(195);
  }
  for (const k of map.hidden.trees) expect(away(map.trees[2 * k]!, map.trees[2 * k + 1]!)).toBeGreaterThan(195);
});

const complex = new Track(trackDef('seoul'));
const jamsilWalls = new Room(complex, barriersOf(complex, runoff.width));
const jamsil = buildCity(complex, jamsilWalls, lookOf('seoul').palette)!;

test('Seoul has its apartments, halls, rivers and streets, and the Lotte World Tower at its real height', () => {
  expect(new Set(jamsil.meshes.map(({ name }) => name))).toEqual(new Set(['City', 'Landmarks', 'Streets', 'Water']));
  const top = Math.max(...cornersOf(jamsil.meshes.filter(({ name }) => name === 'Landmarks')).map(([, y]) => y));
  expect(top - complex.heightAt(2575, -38)).toBeGreaterThan(545);
  expect(top - complex.heightAt(2575, -38)).toBeLessThan(560);
  // The rivers lie on the ground, however far they go.
  for (const [x, y, z] of cornersOf(jamsil.meshes.filter(({ name }) => name === 'Water'))) expect(y - complex.heightAt(x, z)).toBeCloseTo(0.5, 3);
});

test('nothing of Seoul stands on the track, and it stays light', () => {
  const plants = jamsil.plant(new Room(complex, barriersOf(complex, runoff.width), jamsil.closed));
  // Leaves may hang over a wall a little.
  expect(cornersOf([...jamsil.meshes.filter(({ name }) => name !== 'Streets'), ...plants.meshes]).filter(([x, , z]) => !jamsilWalls.free(x, z, -0.8))).toEqual([]);
  expect(cornersOf([...jamsil.meshes, ...plants.meshes]).length / 3).toBeLessThan(60_000);
  expect(jamsil.meshes.length + plants.meshes.length).toBeLessThan(75);
});

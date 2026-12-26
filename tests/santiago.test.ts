import { barriersOf, roadLift, Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { buildScenery } from '../client/src/race/scenery';
import { buildCity } from '../client/src/race/trackside/city';
import { lookOf } from '../client/src/race/trackside/looks';
import { Room } from '../client/src/race/trackside/room';
import { ARENA } from '../client/src/race/trackside/santiago';
import { ELIPSE } from '../client/src/race/trackside/santiagoPark';
import { runoff } from '../rules/openwheel/runoff';
import { trackDef } from '../shared/track';

const track = new Track(trackDef('santiago'));
const { main } = track.paths;
const { group, roof } = buildScenery(track);
group.updateMatrixWorld(true);
const parts = ['Movistar Arena', 'Hall over the road'].map((name) => group.getObjectByName(name)!);
const down = (x: number, z: number) => new THREE.Raycaster(new THREE.Vector3(x, 200, z), new THREE.Vector3(0, -1, 0)).intersectObjects(parts)[0];
const point = (s: number, lateral: number, up: number) => {
  const [x, z] = main.pointAt(main.wrap(s), lateral);
  return new THREE.Vector3(x, track.heightOn('main', main.wrap(s), x, z) + roadLift('main') + up, z);
};
const gate = main.project(-201.6, -13.9).s;

test('the dome of the Movistar Arena stands inside the long curve', () => {
  const top = down(ARENA.x + 1, ARENA.z + 1)!.point.y - track.heightAt(ARENA.x, ARENA.z);
  expect(top).toBeGreaterThan(36);
  expect(top).toBeLessThan(42);
});

test('just after turn 10 the lap runs through a building, with room above the cars', () => {
  const turn = (track.def.data!.turns as { number: number; s: number }[]).find((t) => t.number === 10)!.s;
  expect(gate - turn).toBeGreaterThan(20);
  expect(gate - turn).toBeLessThan(80);
  for (const lateral of [-5, 0, 5]) {
    const [hit] = new THREE.Raycaster(point(gate, lateral, 0), new THREE.Vector3(0, 1, 0)).intersectObjects(parts);
    expect(hit!.distance, `at ${lateral}`).toBeGreaterThan(4.5);
    expect(hit!.distance, `at ${lateral}`).toBeLessThan(7);
  }
});

test('nothing of them is in the way of the cars, all round the lap, as far as the barriers', () => {
  const { left, right } = barriersOf(track, runoff.width);
  for (let s = 0; s < main.length; s += 4)
    for (const share of [-1, 0, 1]) {
      const beside = (at: number) => (share < 0 ? -left[main.indexAt(main.wrap(at))]! : share * right[main.indexAt(main.wrap(at))]!);
      const [a, b] = [point(s, beside(s), 0.5), point(s + 4, beside(s + 4), 0.5)];
      const way = b.clone().sub(a);
      expect(new THREE.Raycaster(a, way.clone().normalize(), 0, way.length()).intersectObjects(parts), `at ${s}, ${share}`).toHaveLength(0);
    }
});

test('from above, cars show through the part over the road and through nothing else', () => {
  expect(roof!.over.map(({ name }) => name)).toEqual(['Hall over the road']);
  expect(roof!.covers(...main.pointAt(gate))).toBe(true);
  for (const s of [gate - 16, gate + 16, 0]) expect(roof!.covers(...main.pointAt(s)), `at ${s}`).toBe(false);
});

const city = buildCity(track, new Room(track, barriersOf(track, runoff.width)), lookOf(track.def.id).palette)!;
const corners = (mesh: THREE.Mesh) => {
  const { array } = mesh.geometry.attributes.position!;
  return Array.from({ length: array.length / 3 }, (_, i) => [array[3 * i]!, array[3 * i + 1]!, array[3 * i + 2]!] as const);
};

test('nothing of the park or the city stands on the track', () => {
  const room = new Room(track, barriersOf(track, runoff.width));
  const left = new Room(track, barriersOf(track, runoff.width), city.closed);
  const standing = city.meshes.filter(({ name }) => name === 'City' || name === 'Landmarks');
  // Leaves may hang over a wall a little.
  expect([...standing, ...city.plant(left).meshes].flatMap(corners).filter(([x, , z]) => !room.free(x, z, -0.8))).toEqual([]);
});

test('the ground beside the track stays as the race has it', () => {
  for (let s = 0; s < main.length; s += 15) {
    const [x, z] = main.pointAt(s, main.halfAt(s));
    expect(city.ground.heightAt(x, z)).toBeCloseTo(track.heightAt(x, z), 5);
  }
});

test('the reviewing stand faces the start line, behind the barrier', () => {
  const { frame, long, deep } = ELIPSE;
  const room = new Room(track, barriersOf(track, runoff.width));
  expect(room.fits(frame, long, deep, 0)).toBe(true);
  expect(Math.abs(frame.z + (frame.dirZ * long) / 2)).toBeLessThan(40);
});

test('every piece of Santiago together stays light enough for a laptop', () => {
  let triangles = 0;
  group.traverse((thing) => {
    if (thing instanceof THREE.Mesh) triangles += ((thing.geometry.index?.count ?? thing.geometry.attributes.position!.count) / 3) * (thing instanceof THREE.InstancedMesh ? thing.count : 1);
  });
  expect(triangles).toBeLessThan(400_000);
});

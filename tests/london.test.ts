import { barriersOf, Track, type CameraDef } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { expect, test } from 'vitest';
import cameras from '../tracks/cameras/london.json';
import { buildScenery } from '../client/src/race/scenery';
import { NAMES } from '../client/src/race/trackside/boardNames';
import { lookOf, stretchAt } from '../client/src/race/trackside/looks';
import { Room } from '../client/src/race/trackside/room';
import { runoff } from '../rules/openwheel/runoff';
import { trackDef } from '../shared/track';

const track = new Track({ ...trackDef('london'), cameras: cameras as CameraDef[] });
const { main, pit } = track.paths;
const { group, ground } = buildScenery(track);
group.updateMatrixWorld(true);
const named = (...names: string[]) => {
  const found: THREE.Mesh[] = [];
  group.traverse((o) => {
    if (o instanceof THREE.Mesh && names.includes(o.name)) found.push(o);
  });
  return found;
};
const cornersOf = (meshes: readonly THREE.Mesh[]) =>
  meshes.flatMap((mesh) => {
    const { array } = mesh.geometry.attributes.position as THREE.BufferAttribute;
    return Array.from({ length: array.length / 3 }, (_, i) => new THREE.Vector3(array[3 * i], array[3 * i + 1], array[3 * i + 2]).applyMatrix4(mesh.matrixWorld));
  });

test('the docks, the yacht, the cranes and the stands leave the lap and the pit lane free', () => {
  const room = new Room(track, barriersOf(track, runoff.width));
  const low = cornersOf(named('Landmarks', 'City', 'Race day', 'Trackside')).filter(({ x, y, z }) => y < track.heightAt(x, z) + 3.5);
  expect(low.length).toBeGreaterThan(1000);
  expect(low.filter(({ x, z }) => !room.free(x, z, -0.8))).toEqual([]);
  expect(low.filter(({ x, z }) => pit!.project(x, z).dist < pit!.width / 2)).toEqual([]);
});

test('the water of the dock lies south of the halls, and never over the road', () => {
  const [water] = named('Water');
  const down = (x: number, z: number) => new THREE.Raycaster(new THREE.Vector3(x, 100, z), new THREE.Vector3(0, -1, 0)).intersectObject(water!)[0]?.point.y ?? -Infinity;
  for (let s = 0; s < main.length; s += 5) {
    const [x, z] = main.pointAt(s);
    expect(track.heightAt(x, z), `at ${s}`).toBeGreaterThan(down(x, z) + 0.3);
  }
  expect(ground!.heightAt(0, 150)).toBeLessThan(down(0, 150));
});

test('the land has the height of the race beside the road, and the floor of the halls is level', () => {
  for (let s = 0; s < main.length; s += 15) {
    const [x, z] = main.pointAt(s);
    expect(ground!.heightAt(x, z)).toBeCloseTo(track.heightAt(x, z), 3);
  }
  expect(ground!.heightAt(0, 30)).toBe(0);
});

test('the stands on the start straight fit under the ceiling', () => {
  for (const { y } of cornersOf(named('Race day'))) expect(y).toBeLessThan(10.5);
});

test('the walls by the dock have their own colours', () => {
  const look = lookOf('london');
  expect(stretchAt(look, 400)?.names.map((n) => NAMES[n]![0])).toEqual(['PAXON', 'PAXON']);
  expect(stretchAt(look, 1750)?.names.map((n) => NAMES[n]![0])).toEqual(['HALCYON', 'OVERVOLT']);
  expect(stretchAt(look, 0)).toBeUndefined();
});

test('it stays light enough for a laptop', () => {
  let triangles = 0;
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const { index, attributes } = o.geometry as THREE.BufferGeometry;
    triangles += ((index?.count ?? attributes.position!.count) / 3) * (o instanceof THREE.InstancedMesh ? o.count : 1);
  });
  expect(triangles).toBeLessThan(260_000);
});

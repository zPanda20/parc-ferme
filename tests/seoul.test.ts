import { roadLift, Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { buildScenery } from '../client/src/race/scenery';
import { trackDef } from '../shared/track';

const track = new Track(trackDef('seoul'));
const { group, roof } = buildScenery(track);
group.updateMatrixWorld(true);
const parts = group.children.filter(({ name }) => ['Stadiums', 'Stadium roof'].includes(name)) as THREE.Mesh[];

const point = (path: string, s: number, lateral: number, up: number) => {
  const road = track.paths[path]!;
  const [x, z] = road.pointAt(s, lateral);
  return new THREE.Vector3(x, track.heightOn(path, s, x, z) + roadLift(path) + up, z);
};

test('nothing of the stadiums is in the way of the cars, on the lap or in the pit lane', () => {
  expect(parts).toHaveLength(2);
  const ray = new THREE.Raycaster();
  for (const path of ['main', 'pit']) {
    const { length, width } = track.paths[path]!;
    for (const lateral of [-width / 2, 0, width / 2])
      for (let s = 0; s + 4 < length; s += 4) {
        const [a, b] = [point(path, s, lateral, 0.6), point(path, s + 4, lateral, 0.6)];
        const way = b.clone().sub(a);
        ray.set(a, way.clone().normalize());
        ray.far = way.length();
        expect(ray.intersectObjects(parts), `${path} at ${s}, ${lateral}`).toHaveLength(0);
      }
  }
});

test('the lap goes under the stands of the Olympic Stadium twice, with room above the cars, and is open to the sky inside', () => {
  const above = (s: number) => new THREE.Raycaster(point('main', s, 0, 0), new THREE.Vector3(0, 1, 0)).intersectObjects(parts)[0]?.distance ?? Infinity;
  for (const s of [385, 395, 890, 900]) {
    expect(above(s), `at ${s}`).toBeGreaterThan(6);
    expect(above(s), `at ${s}`).toBeLessThan(12);
  }
  for (const s of [100, 560, 700, 790, 1500]) expect(above(s), `at ${s}`).toBe(Infinity);
});

test('from above, cars show through the roof they drive under and through nothing else', () => {
  expect(roof!.over.map(({ name }) => name)).toEqual(['Stadium roof']);
  const { main } = track.paths;
  for (const s of [385, 395, 890, 900]) expect(roof!.covers(...main.pointAt(s)), `at ${s}`).toBe(true);
  for (const s of [100, 560, 700, 790, 1500]) expect(roof!.covers(...main.pointAt(s)), `at ${s}`).toBe(false);
});

test('both stadiums together stay light', () => {
  const triangles = group.children
    .filter(({ name }) => name.startsWith('Stadium'))
    .reduce((sum, mesh) => sum + (mesh as THREE.Mesh).geometry.attributes.position!.count / 3, 0);
  expect(triangles).toBeLessThan(45_000);
});

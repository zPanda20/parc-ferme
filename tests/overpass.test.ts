import { roadLift, Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { buildScenery } from '../client/src/race/scenery';
import { trackDef } from '../shared/track';

const track = new Track(trackDef('rome'));
const { main } = track.paths;
const { group, roof } = buildScenery(track);
group.updateMatrixWorld(true);
const parts = group.children.filter(({ name }) => name.startsWith('Overpass'));

/** Under the bridge, in metres along the lap. */
const UNDER = [713, 759] as const;
const point = (s: number, lateral: number, up: number) => {
  const [x, z] = main.pointAt(main.wrap(s), lateral);
  return new THREE.Vector3(x, track.heightOn('main', main.wrap(s), x, z) + roadLift('main') + up, z);
};

test('in Rome a road crosses over the lap, about 11 m up', () => {
  expect(parts).toHaveLength(2);
  for (const s of [715, 736, 757])
    for (const lateral of [-5, 0, 5]) {
      const [hit] = new THREE.Raycaster(point(s, lateral, 0), new THREE.Vector3(0, 1, 0)).intersectObjects(parts);
      expect(hit!.distance, `at ${s}, ${lateral}`).toBeGreaterThan(9);
      expect(hit!.distance, `at ${s}, ${lateral}`).toBeLessThan(11);
    }
});

test('nothing of it is in the way of the cars, as far as the barriers', () => {
  for (const lateral of [-7, 0, 7])
    for (let s = UNDER[0] - 60; s < UNDER[1] + 60; s += 4) {
      const [a, b] = [point(s, lateral, 0.5), point(s + 4, lateral, 0.5)];
      const way = b.clone().sub(a);
      expect(new THREE.Raycaster(a, way.clone().normalize(), 0, way.length()).intersectObjects(parts), `at ${s}, ${lateral}`).toHaveLength(0);
    }
});

test('from above, cars show through the bridge and through nothing else', () => {
  expect(roof!.over.map(({ name }) => name)).toEqual(['Overpass']);
  expect(roof!.covers(...main.pointAt(736))).toBe(true);
  for (const s of [UNDER[0] - 12, UNDER[1] + 12, 1500]) expect(roof!.covers(...main.pointAt(s)), `at ${s}`).toBe(false);
});

test('a track without such a road gets none', () => expect(buildScenery(new Track(trackDef('norisring'))).roof).toBeNull());

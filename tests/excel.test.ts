import { roadLift, Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { buildScenery } from '../client/src/race/scenery';
import { trackDef } from '../shared/track';

const track = new Track(trackDef('london'));
const { main, pit } = track.paths;
const { group, roof } = buildScenery(track);
group.updateMatrixWorld(true);
const halls = group.children.filter(({ name }) => name.startsWith('Hall') || name.startsWith('Entrance'));

const point = (s: number, lateral: number, up: number) => {
  const [x, z] = main.pointAt(main.wrap(s), lateral);
  return new THREE.Vector3(x, track.heightOn('main', main.wrap(s), x, z) + roadLift('main') + up, z);
};
const up = new THREE.Vector3(0, 1, 0);

test('in London the start is indoors, under a ceiling at least 9 m up', () => {
  for (const s of [-150, -60, 0, 60, 130])
    for (const lateral of [-5, 0, 5]) {
      const [hit] = new THREE.Raycaster(point(s, lateral, 0), up).intersectObjects(halls);
      expect(hit!.distance, `at ${s}, ${lateral}`).toBeGreaterThan(9);
      expect(hit!.distance, `at ${s}, ${lateral}`).toBeLessThan(14);
    }
});

test('the halls stand in the way of no car, on the lap or in the pit lane', () => {
  const clear = (a: THREE.Vector3, b: THREE.Vector3, where: string) => {
    const way = b.clone().sub(a);
    expect(new THREE.Raycaster(a, way.clone().normalize(), 0, way.length()).intersectObjects(halls), where).toHaveLength(0);
    expect(new THREE.Raycaster(a, up, 0, 3).intersectObjects(halls), `above ${where}`).toHaveLength(0);
  };
  for (const lateral of [-4.5, 0, 4.5]) for (let s = 0; s < main.length; s += 4) clear(point(s, lateral, 0.5), point(s + 4, lateral, 0.5), `at ${s}, ${lateral}`);
  const inPit = (s: number) => {
    const [x, z] = pit!.pointAt(s);
    return new THREE.Vector3(x, track.heightOn('pit', s, x, z) + 0.5, z);
  };
  for (let s = 0; s + 4 < pit!.length; s += 4) clear(inPit(s), inPit(s + 4), `in the pit lane at ${s}`);
});

test('from above cars show through the roof, and it is only indoors under it', () => {
  expect(roof!.over.map(({ name }) => name)).toEqual(['Halls', 'Hall lights', 'Entrance']);
  expect(roof!.covers(...main.pointAt(0))).toBe(true);
  expect(roof!.covers(...main.pointAt(800))).toBe(false);
  const indoors = (s: number, height: number) => {
    const { x, y, z } = point(s, 0, height);
    return roof!.indoors!(x, y, z);
  };
  expect([indoors(0, 2), indoors(0, 30), indoors(340, 2), indoors(800, 2)]).toEqual([true, false, false, false]);
});

import { roadLift, Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { buildBridge } from '../client/src/race/bridge';
import { trackDef } from '../shared/track';

const track = new Track(trackDef('suzuka'));
const { main } = track.paths;
const { over, under } = track.crossing!;
const heightAt = (s: number, lateral = 0) => track.heightOn('main', main.wrap(s), ...main.pointAt(main.wrap(s), lateral));

test('Suzuka goes over itself with room for the cars below', () => {
  const [above, below] = [over, under].map(([a, b]) => heightAt((a + b) / 2)) as [number, number];
  expect(above - below).toBeGreaterThan(5.5);
  expect(above - below).toBeLessThan(7);
});

test('the road runs onto the bridge and off it without a step, right across', () => {
  for (const end of over)
    for (const lateral of [-5.5, 0, 5.5])
      for (let s = end - 12; s < end + 12; s++) expect(Math.abs(heightAt(s + 1, lateral) - heightAt(s, lateral)), `at ${s}`).toBeLessThan(0.12);
});

test('nothing of the bridge is in the way of either road', () => {
  const { meshes } = buildBridge(track);
  expect(meshes).toHaveLength(1);
  // Cars are a metre high and drive up to the edges.
  for (const [from, to] of [over, under])
    for (const lateral of [-5.8, 0, 5.8])
      for (let s = from - 10; s < to + 10; s += 2) {
        const [a, b] = [s, s + 2].map((at) => {
          const [x, z] = main.pointAt(main.wrap(at), lateral);
          return new THREE.Vector3(x, heightAt(at, lateral) + roadLift('main') + 0.5, z);
        }) as [THREE.Vector3, THREE.Vector3];
        const way = b.clone().sub(a);
        const ray = new THREE.Raycaster(a, way.clone().normalize(), 0, way.length());
        expect(ray.intersectObjects(meshes), `at ${s}, ${lateral}`).toHaveLength(0);
      }
});

test('a track without a crossing gets no bridge', () => expect(buildBridge(new Track(trackDef('spa'))).meshes).toHaveLength(0));

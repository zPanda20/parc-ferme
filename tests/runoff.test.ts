import { barriersOf, Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { buildScenery } from '../client/src/race/scenery';
import { openWheel } from '../rules/openwheel';
import { roomBeside } from '../rules/openwheel/runoff';
import { trackDef, TRACKS } from '../shared/track';

test.each(TRACKS.map((t) => [t.id, t] as const))('there is room beside the road at %s', (_, def) => {
  const track = new Track(def);
  const { left, right } = barriersOf(track, openWheel.runoff!.width);
  const half = track.paths.main.width / 2;
  const room = [...left, ...right].map((r) => r - half);
  expect(Math.min(...room)).toBeGreaterThanOrEqual(0);
  // The pit lane and other parts of the lap take some of it, but not much.
  const least = def.id === 'norisring' ? 2 : 4;
  expect(room.filter((r) => r >= least).length / room.length).toBeGreaterThan(0.6);
});

test('the Wall of Champions is right beside the road, on the outside only', () => {
  const track = new Track(trackDef('montreal'));
  expect(roomBeside(track, 4100, 1)).toBeLessThan(2);
  expect(roomBeside(track, 4100, -1)).toBe(5);
});

test('walls that run over the start line are there on both sides of it', () => {
  const track = new Track(trackDef('daytona'));
  for (const s of [5700, 10]) expect(roomBeside(track, s, 1)).toBeLessThan(2);
  expect(roomBeside(track, 1500, 1)).toBe(15);
});

test('the barriers people see stand where cars are stopped', () => {
  const track = new Track(trackDef('test-circuit'));
  const { group } = buildScenery(track);
  group.updateMatrixWorld(true);
  const { main } = track.paths;
  const { left, right } = barriersOf(track, openWheel.runoff!.width);
  for (const [side, at] of [[-1, left], [1, right]] as const)
    for (let s = 20; s < main.length; s += 97) {
      const [x, z] = main.pointAt(s);
      const p = main.sample(s);
      const out = new THREE.Vector3(-p.tz * side, 0, p.tx * side);
      const ray = new THREE.Raycaster(new THREE.Vector3(x, track.heightAt(x, z) + 0.6, z), out, 0, 40);
      const hit = ray.intersectObject(group, true)[0];
      expect(hit!.distance).toBeCloseTo(at[main.indexAt(s)]!, 0);
    }
});

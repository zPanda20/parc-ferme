import { barriersOf, Track } from 'race-manager-3d-engine';
import type * as THREE from 'three';
import { expect, test } from 'vitest';
import { buildCity } from '../client/src/race/trackside/city';
import { lookOf } from '../client/src/race/trackside/looks';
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

test('Long Beach has its streets, its harbour and its landmarks, and nothing else yet', () => {
  const beach = new Track(trackDef('long-beach'));
  const space = new Room(beach, barriersOf(beach, runoff.width));
  const plain = buildCity(beach, space, lookOf('long-beach').palette)!;
  expect(plain.meshes.map(({ name }) => name).sort()).toEqual(['Landmarks', 'Landmarks', 'Spray', 'Streets', 'Water']);
  expect(plain.plant(space).meshes).toEqual([]);
  const water = (plain.meshes.find(({ name }) => name === 'Water')!.geometry.attributes.position as THREE.BufferAttribute).getY(0);
  const lap = beach.paths.main;
  for (let s = 0; s < lap.length; s += 15) {
    const [x, z] = lap.pointAt(s);
    expect(beach.heightAt(x, z)).toBeGreaterThan(water + 0.5);
    expect(plain.ground.heightAt(x, z)).toBeCloseTo(beach.heightAt(x, z), 5);
  }
  // The sea is to the south.
  expect(plain.ground.heightAt(0, beach.bounds()[3] + 700)).toBeLessThan(water);
});

test('the landmarks of Long Beach keep off the track, and its footbridges go over it', () => {
  const beach = new Track(trackDef('long-beach'));
  const space = new Room(beach, barriersOf(beach, runoff.width));
  const plain = buildCity(beach, space, lookOf('long-beach').palette)!;
  const landmarks = plain.meshes.filter(({ name }) => name === 'Landmarks');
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

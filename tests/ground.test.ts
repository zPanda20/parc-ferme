import { roadLift, Track } from 'race-manager-3d-engine';
import type * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { buildGround } from '../client/src/race/ground';
import { buildLand } from '../client/src/race/land';
import { trackDef, TRACKS } from '../shared/track';

const CELL = 24;

/** Gives the height of the mesh at a place, from the triangle there. */
function heights(mesh: THREE.Mesh) {
  const p = mesh.geometry.attributes.position!.array;
  const index = mesh.geometry.index?.array ?? Array.from({ length: p.length / 3 }, (_, i) => i);
  const cells = new Map<string, number[]>();
  const cellOf = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  for (let t = 0; t < index.length; t += 3) {
    const [xs, zs] = [0, 2].map((axis) => [0, 1, 2].map((k) => p[index[t + k]! * 3 + axis]!)) as [number[], number[]];
    for (let x = Math.floor(Math.min(...xs) / CELL); x <= Math.max(...xs) / CELL; x++)
      for (let z = Math.floor(Math.min(...zs) / CELL); z <= Math.max(...zs) / CELL; z++) {
        const key = `${x},${z}`;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key)!.push(t);
      }
  }
  return (x: number, z: number) => {
    for (const t of cells.get(cellOf(x, z)) ?? []) {
      const [a, b, c] = [0, 1, 2].map((k) => index[t + k]! * 3) as [number, number, number];
      const [bx, bz, cx, cz] = [p[b]! - p[a]!, p[b + 2]! - p[a + 2]!, p[c]! - p[a]!, p[c + 2]! - p[a + 2]!];
      const area = bx * cz - cx * bz;
      if (Math.abs(area) < 1e-3) continue; // a wall
      const u = ((x - p[a]!) * cz - cx * (z - p[a + 2]!)) / area;
      const v = (bx * (z - p[a + 2]!) - (x - p[a]!) * bz) / area;
      if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001)
        return p[a + 1]! + u * (p[b + 1]! - p[a + 1]!) + v * (p[c + 1]! - p[a + 1]!);
    }
    throw new Error(`No ground at ${x}, ${z}.`);
  };
}

/** The most that this ground comes above any road (m). */
function above(track: Track, groundAt: (x: number, z: number) => number): number {
  let highest = -Infinity;
  for (const [id, path] of [...track.routes.map((id) => [id, track.paths[id]!] as const), ...Object.entries(track.otherRoads)]) {
    for (let s = 0; s < path.length; s += 3)
      for (const side of [-0.5, -0.25, 0, 0.25, 0.5]) {
        const [x, z] = path.pointAt(s, side * 2 * path.halfAt(s));
        highest = Math.max(highest, groundAt(x, z) - track.heightOn(id, s, x, z) - roadLift(id));
      }
  }
  return highest;
}

test.each(TRACKS.map((t) => [t.id, t] as const))('the ground stays under the roads at %s', (_, def) => {
  const track = new Track(def);
  expect(above(track, heights(buildGround(track, ['#000', '#000', '#000', '#000'])))).toBeLessThan(0);
});

describe('the real land at Monaco', () => {
  const plain = new Track(trackDef('monaco'));
  const track = new Track(trackDef('monaco'));
  const land = buildLand(track)!;
  const { main } = track.paths;

  test('stays under the roads, and leaves their heights alone', () => {
    expect(above(plain, heights(land.ground))).toBeLessThan(0);
    for (let s = 0; s < main.length; s += 7)
      for (const lateral of [-6, 0, 6]) {
        const [x, z] = main.pointAt(s, lateral);
        expect(track.heightAt(x, z)).toBeCloseTo(plain.heightAt(x, z), 6);
      }
  });

  test('has the road above the water, the sea off the harbour front and the Rock behind it', () => {
    for (let s = 0; s < main.length; s += 7) expect(track.heightAt(...main.pointAt(s))).toBeGreaterThan(land.sea! + 0.8);
    expect(track.heightAt(250, -100)).toBe(land.sea!);
    expect(track.heightAt(200, 400) - land.sea!).toBeGreaterThan(45);
  });

  test('leaves room for cars under the roof of the tunnel, and none elsewhere', () => {
    const p = land.roof!.geometry.attributes.position!;
    let lowest = Infinity;
    for (let i = 0; i < p.count; i++) lowest = Math.min(lowest, p.getY(i) - plain.heightAt(p.getX(i), p.getZ(i)));
    expect(lowest).toBeGreaterThan(5);
    expect(land.inTunnel(...main.pointAt(1650))).toBe(true);
    expect(land.inTunnel(...main.pointAt(600))).toBe(false);
  });

  test('is light enough for a laptop', () => {
    const triangles = (land.ground.geometry.attributes.position!.count + land.roof!.geometry.attributes.position!.count) / 3;
    expect(triangles).toBeLessThan(26_000);
  });
});

test('circuits without a file of their own keep the plain ground', () => {
  expect(buildLand(new Track(trackDef('monza')))).toBeNull();
});

describe('the real land at Bern', () => {
  const plain = new Track(trackDef('bern'));
  const track = new Track(trackDef('bern'));
  const land = buildLand(track)!;
  const { main } = track.paths;

  test('stays under the roads, and leaves their heights alone', () => {
    expect(above(plain, heights(land.ground))).toBeLessThan(0);
    for (let s = 0; s < main.length; s += 7)
      for (const lateral of [-4, 0, 4]) {
        const [x, z] = main.pointAt(s, lateral);
        expect(track.heightAt(x, z)).toBeCloseTo(plain.heightAt(x, z), 6);
      }
  });

  test('has the river far below the start, no sea and no tunnel, and the Bear Pit dug out', () => {
    expect(land.sea).toBeNull();
    expect(land.roof).toBeNull();
    expect(land.inTunnel(...main.pointAt(100))).toBe(false);
    expect(track.heightAt(-161, 400)).toBeCloseTo(-69, 0);
    expect(track.heightAt(-74, 470) - track.heightAt(-74, 490)).toBeGreaterThan(3);
  });
});

describe('the real land at Hong Kong', () => {
  const track = new Track(trackDef('hong-kong'));
  const land = buildLand(track)!;

  test('is nearly level by the harbour, with the sea just below it and the Peak behind the town', () => {
    expect(land.sea).toBe(-4.48);
    expect(land.roof).toBeNull();
    // Beside the start line, and out on the water.
    expect(Math.abs(track.heightAt(-30, 90))).toBeLessThan(1);
    expect(track.heightAt(300, -300)).toBeLessThan(-2);
    // The road is higher by the Star Ferry's piers, as in the survey: 6.2 m above the sea against 4.5 m at the start.
    const [x, z] = track.paths.main!.pointAt(1120, 0);
    expect(track.heightAt(x, z)).toBeGreaterThan(1.4);
    expect(track.heightAt(x, z)).toBeLessThan(2.1);
    const { array } = land.ground.geometry.attributes.position!;
    let top = -Infinity;
    for (let i = 1; i < array.length; i += 3) top = Math.max(top, array[i]!);
    expect(top).toBeGreaterThan(420);
    expect(top).toBeLessThan(560);
  });
});

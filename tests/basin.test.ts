import { barriersOf, Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { buildBasin } from '../client/src/race/basin';
import { buildGround } from '../client/src/race/ground';
import { lookOf } from '../client/src/race/trackside/looks';
import { ennaPits } from '../client/src/race/trackside/ennaPits';
import { Room } from '../client/src/race/trackside/room';
import { runoff } from '../rules/openwheel/runoff';
import { trackDef } from '../shared/track';

const { palette } = lookOf('enna-pergusa');
const plain = new Track(trackDef('enna-pergusa'));
const track = new Track(trackDef('enna-pergusa'));
const basin = buildBasin(track, palette)!;
const { main, pit } = track.paths;
const meshOf = (name: string) => basin.meshes.find((mesh) => mesh.name === name)!;

/** What a ray straight down from high above hits first. */
function topmost(meshes: THREE.Mesh[], x: number, z: number): string {
  for (const mesh of meshes) mesh.updateMatrixWorld();
  return new THREE.Raycaster(new THREE.Vector3(x, 500, z), new THREE.Vector3(0, -1, 0)).intersectObjects(meshes)[0]?.object.name ?? 'nothing';
}

describe('the lake at Pergusa', () => {
  test('leaves the roads as they are', () => {
    for (const path of [main, pit!])
      for (let s = 0; s < path.length; s += 9)
        for (const lateral of [-20, -7, 0, 7, 20]) {
          const [x, z] = path.pointAt(s, lateral);
          expect(track.heightAt(x, z)).toBe(plain.heightAt(x, z));
        }
  });

  test('has water where the lake is, with the shore all round it and nothing sticking out', () => {
    const ground = buildGround(track, palette.grass, basin.ground);
    const drawn = [ground, meshOf('Lake'), meshOf('Shore'), meshOf('Hills')];
    const water = meshOf('Lake').geometry.attributes.position!;
    const count = water.count / 2;
    const middle = [0, 2].map((axis) => Array.from({ length: count }, (_, i) => water.array[i * 3 + axis]!).reduce((a, b) => a + b, 0) / count) as [number, number];
    for (let i = 0; i < count; i += 5) {
      const [x, z] = [water.getX(i), water.getZ(i)];
      for (const t of [0.05, 0.4, 0.75, 0.93]) expect(topmost(drawn, middle[0] + (x - middle[0]) * t, middle[1] + (z - middle[1]) * t)).toBe('Lake');
      // Just past the edge, away from the water inside it, and just before.
      const [dx, dz] = [x - water.getX(i + count), z - water.getZ(i + count)];
      const l = Math.hypot(dx, dz);
      for (const out of [-9, -4]) expect(topmost(drawn, x + (dx / l) * out, z + (dz / l) * out)).toBe('Lake');
      for (const out of [2, 8, 20]) expect(topmost(drawn, x + (dx / l) * out, z + (dz / l) * out)).toBe('Shore');
    }
  });

  test('lies below the lap, between hills', () => {
    const { y } = meshOf('Lake').position;
    for (let s = 0; s < main.length; s += 20) expect(track.heightAt(...main.pointAt(s)) - y).toBeGreaterThan(2);
    const [x0, z0, x1, z1] = basin.ground.bounds;
    expect(track.heightAt((x0 * 3 + x1) / 4, z1) - y).toBeGreaterThan(50);
    expect(z1 - z0).toBeGreaterThan(2000);
    expect(basin.bottom).toBeLessThan(y);
  });

  test('is light enough for a laptop', () => {
    const room = new Room(track, barriersOf(track, runoff.width));
    const triangles = [...basin.meshes, ...basin.plant(room)].reduce((sum, { geometry }) => sum + (geometry.index?.count ?? geometry.attributes.position!.count) / 3, 0);
    expect(triangles).toBeLessThan(60_000);
  });
});

test('circuits without a lake keep their ground', () => {
  expect(buildBasin(new Track(trackDef('imola')), palette)).toBeNull();
});

test("Pergusa's pit buildings and bridges stand clear of the pit lane and the lap", () => {
  const { group, solids } = ennaPits(track);
  const { positions } = solids[0]!;
  const inTheWay: string[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = [positions[i]!, positions[i + 1]!, positions[i + 2]!];
    const [lane, lap] = [pit!.project(x, z), main.project(x, z)];
    const free = Math.min(lane.dist - pit!.halfAt(lane.s), lap.dist - main.halfAt(lap.s));
    if (free < 0.3 && y - track.heightAt(x, z) < 5) inTheWay.push(`${x.toFixed(1)}, ${z.toFixed(1)}: ${free.toFixed(1)}`);
  }
  expect(inTheWay.slice(0, 5)).toEqual([]);
  const triangles = group.children.reduce((sum, mesh) => sum + (mesh as THREE.Mesh).geometry.attributes.position!.count / 3, 0);
  expect(triangles).toBeLessThan(9000);
});

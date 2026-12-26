import { barriersOf, Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { DIJON_UNDERPASS, dijonPits } from '../client/src/race/trackside/dijonPits';
import { lookOf } from '../client/src/race/trackside/looks';
import { buildPylons } from '../client/src/race/trackside/pylons';
import { underpassOf } from '../client/src/race/trackside/underpass';
import { woodlandGround } from '../client/src/race/trackside/woodland';
import { runoff } from '../rules/openwheel/runoff';
import { trackDef } from '../shared/track';
import country from '../tracks/country/dijon.json';

const track = new Track(trackDef('dijon'));
const { pit, main } = track.paths;

test("Dijon's buildings stand clear of the pit lane and the lap, and what hangs over the road leaves room", () => {
  const { group, solids } = dijonPits(track);
  const { positions } = solids[0]!;
  const inTheWay: string[] = [];
  let nearest = Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = [positions[i]!, positions[i + 1]!, positions[i + 2]!];
    if (y - track.heightAt(x, z) > 5) continue;
    const [lane, lap] = [pit!.project(x, z), main.project(x, z)];
    const free = Math.min(lane.dist - pit!.halfAt(lane.s), lap.dist - main.halfAt(lap.s));
    nearest = Math.min(nearest, free);
    if (free < 0.3) inTheWay.push(`${x.toFixed(1)}, ${z.toFixed(1)}: ${free.toFixed(1)}`);
  }
  expect(inTheWay.slice(0, 5)).toEqual([]);
  expect(nearest).toBeLessThan(5);
  const triangles = group.children.reduce((sum, mesh) => sum + (mesh as THREE.Mesh).geometry.attributes.position!.count / 3, 0);
  expect(triangles).toBeLessThan(11_000);
});

test('the road under the straight has room for a van, and banks wherever the ground is left out', () => {
  const ground = woodlandGround(track, lookOf('dijon').palette)!;
  const under = underpassOf(track)!;
  const { middle, way, tunnel, ramps } = DIJON_UNDERPASS;
  const place = (u: number, v: number) => [middle[0] + u * way[0] - v * way[1], middle[1] + u * way[1] + v * way[0]] as const;
  // The lap and its barriers stay on whole ground.
  const barriers = barriersOf(track, runoff.width);
  for (let s = 0; s < main.length; s += 2) {
    const i = main.indexAt(s);
    for (const lateral of [-barriers.left[i]! - 0.4, 0, barriers.right[i]! + 0.4]) expect(ground.gapAt!(...main.pointAt(s, lateral))).toBe(false);
  }
  for (let s = 0; s < pit!.length; s += 2) for (const side of [-1, 1]) expect(ground.gapAt!(...pit!.pointAt(s, side * pit!.halfAt(s)))).toBe(false);
  // Just outside both ends the road is well below the lap, and it reaches the ground at the end of its ramps.
  for (const [u, out] of [[tunnel[0], -1], [tunnel[1], 1]] as const) expect(track.heightAt(...middle) - ground.heightAt(...place(u + out, 0))).toBeGreaterThan(4.5);
  for (const u of ramps) expect(ground.heightAt(...place(u, 0))).toBeCloseTo(track.heightAt(...place(u, 0)), 3);
  const mesh = under.build(ground.heightAt, (_x, _z, out) => out);
  const covered = new THREE.Box3().setFromObject(mesh);
  const [x0, z0, x1, z1] = [middle[0] - 90, middle[1] - 90, middle[0] + 90, middle[1] + 90];
  let gaps = 0;
  for (let x = x0; x < x1; x += 1.5)
    for (let z = z0; z < z1; z += 1.5)
      if (ground.gapAt!(x, z)) {
        gaps++;
        expect(covered.containsPoint(new THREE.Vector3(x, ground.heightAt(x, z), z))).toBe(true);
      }
  expect(gaps).toBeGreaterThan(300);
});

test('the pylons stand on the ground, and their wires hang well above the road', () => {
  const ground = woodlandGround(track, lookOf('dijon').palette)!;
  const [pylons, wires] = buildPylons(country.power, ground.heightAt) as [THREE.Mesh, THREE.LineSegments];
  const near = (object: THREE.Mesh | THREE.LineSegments, most: number) => {
    const p = object.geometry.attributes.position!;
    let lowest = Infinity;
    for (let i = 0; i < p.count; i++) {
      const [x, z] = [p.getX(i), p.getZ(i)];
      const { s, dist } = main.project(x, z);
      if (dist < main.halfAt(s) + most) lowest = Math.min(lowest, p.getY(i) - track.heightAt(x, z));
    }
    return lowest;
  };
  expect(near(pylons, 20)).toBe(Infinity);
  expect(near(wires, 20)).toBeGreaterThan(12);
});

test("the ground around Dijon is the track's own beside the road, and meets the plain far away", () => {
  const ground = woodlandGround(track, lookOf('dijon').palette)!;
  for (let s = 0; s < main.length; s += 50)
    for (const lateral of [-60, 0, 60]) {
      const [x, z] = main.pointAt(s, lateral);
      expect(ground.heightAt(x, z)).toBeCloseTo(track.heightAt(x, z), 6);
    }
  const [x0, z0, x1, z1] = ground.bounds;
  for (let x = x0; x <= x1; x += 60) for (let z = z0; z <= z1; z += 60) expect(ground.heightAt(x, z)).toBeGreaterThan(ground.plain!);
});

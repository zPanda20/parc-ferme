import { Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { dijonPits } from '../client/src/race/trackside/dijonPits';
import { lookOf } from '../client/src/race/trackside/looks';
import { woodlandGround } from '../client/src/race/trackside/woodland';
import { trackDef } from '../shared/track';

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
  expect(triangles).toBeLessThan(9000);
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

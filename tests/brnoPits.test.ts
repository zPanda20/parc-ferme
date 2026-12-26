import { Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { buildPitLane } from '../client/src/race/pitLane';
import { brnoPits } from '../client/src/race/trackside/brnoPits';
import { trackDef } from '../shared/track';
import country from '../tracks/country/brno.json';

const track = new Track(trackDef('brno'));
const { pit, main } = track.paths;
const { group, solids } = brnoPits(track);

test("Brno's pit building, race control and gantries stand clear of the pit lane and the lap", () => {
  const { positions } = solids[0]!;
  const inTheWay: string[] = [];
  let nearest = Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = [positions[i]!, positions[i + 1]!, positions[i + 2]!];
    // The gantries reach over the road, higher than any car.
    if (y > track.heightAt(x, z) + 5) continue;
    const [lane, lap] = [pit!.project(x, z), main.project(x, z)];
    const free = Math.min(lane.dist - pit!.width / 2, lap.dist - main.halfAt(lap.s));
    nearest = Math.min(nearest, free);
    if (free < 0.3) inTheWay.push(`${x.toFixed(1)}, ${z.toFixed(1)}: ${free.toFixed(1)}`);
  }
  expect(inTheWay.slice(0, 5)).toEqual([]);
  expect(nearest).toBeLessThan(5);
});

test('they are cheap to draw, and take the place of the plain garages', () => {
  const triangles = group.children.reduce((sum, mesh) => sum + (mesh as THREE.Mesh).geometry.attributes.position!.count / 3, 0);
  expect(triangles).toBeLessThan(9000);
  expect(group.children).toHaveLength(2);
  const corners = (garages: boolean) => buildPitLane(track, null, 0, garages).solids[0]?.positions.length ?? 0;
  expect(corners(true)).toBeGreaterThan(0);
  expect(corners(false)).toBe(0);
});

test('its woods are off the road and as high as the survey says', () => {
  const { trees, heights, houses } = country;
  expect(heights).toHaveLength(trees.length / 2);
  expect(Math.min(...heights)).toBeGreaterThan(4);
  expect(Math.max(...heights)).toBeLessThan(37);
  const near = heights.filter((_, i) => main.project(trees[i * 2]!, trees[i * 2 + 1]!).dist < 20);
  expect(near).toEqual([]);
  expect(houses.every((house) => house[5]! > 2)).toBe(true);
});

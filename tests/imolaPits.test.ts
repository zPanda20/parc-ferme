import { Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { buildPitLane } from '../client/src/race/pitLane';
import { imolaPits } from '../client/src/race/trackside/imolaPits';
import { trackDef } from '../shared/track';

const track = new Track(trackDef('imola'));
const { pit, main } = track.paths;
const { group, solids } = imolaPits(track);

test("Imola's pit buildings and tower stand clear of the pit lane and the lap", () => {
  const { positions } = solids[0]!;
  const inTheWay: string[] = [];
  let nearest = Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const [x, z] = [positions[i]!, positions[i + 2]!];
    const [lane, lap] = [pit!.project(x, z), main.project(x, z)];
    const free = Math.min(lane.dist - pit!.width / 2, lap.dist - main.halfAt(lap.s));
    nearest = Math.min(nearest, free);
    if (free < 0.3) inTheWay.push(`${x.toFixed(1)}, ${z.toFixed(1)}: ${free.toFixed(1)}`);
  }
  expect(inTheWay.slice(0, 5)).toEqual([]);
  expect(nearest).toBeLessThan(2);
});

test('they are cheap to draw, and take the place of the plain garages', () => {
  const triangles = group.children.reduce((sum, mesh) => sum + (mesh as THREE.Mesh).geometry.attributes.position!.count / 3, 0);
  expect(triangles).toBeLessThan(9000);
  expect(group.children).toHaveLength(2);
  const corners = (garages: boolean) => buildPitLane(track, null, 0, garages).solids[0]?.positions.length ?? 0;
  expect(corners(true)).toBeGreaterThan(0);
  expect(corners(false)).toBe(0);
});

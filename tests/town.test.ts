import { barriersOf, Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { buildLand } from '../client/src/race/land';
import { lookOf } from '../client/src/race/trackside/looks';
import { Room } from '../client/src/race/trackside/room';
import { buildTown } from '../client/src/race/trackside/town';
import { runoff } from '../rules/openwheel/runoff';
import { trackDef } from '../shared/track';
import bern from '../tracks/town/bern.json';
import map from '../tracks/town/monaco.json';

const isBoat = (mesh: THREE.Mesh): mesh is THREE.InstancedMesh => mesh instanceof THREE.InstancedMesh;

function townOf(id: string) {
  const track = new Track(trackDef(id));
  const land = buildLand(track)!;
  const room = new Room(track, barriersOf(track, runoff.width));
  const town = buildTown(track, land, room, lookOf(id).palette)!;
  const trees = town.plant?.(room).meshes ?? [];
  return { track, land, room, town, main: track.paths.main, meshes: [...town.meshes, ...trees] as THREE.Mesh[] };
}

test('only circuits with a map of their town get one', () => {
  const { land, room } = townOf('monaco');
  const other = new Track(trackDef('spa'));
  expect(buildTown(other, land, room, lookOf('spa').palette)).toBeNull();
});

describe.each(['monaco', 'bern', 'hong-kong'])('the town at %s', (id) => {
  const { track, land, room, town, main, meshes } = townOf(id);

  test('nothing of the town stands on the track, except over the tunnel', () => {
    const wrong: number[][] = [];
    for (const mesh of meshes.filter((m) => !isBoat(m) && !town.over.includes(m as (typeof town.over)[0]))) {
      const { array } = mesh.geometry.attributes.position!;
      for (let i = 0; i < array.length; i += 3) {
        const [x, y, z] = [array[i]!, array[i + 1]!, array[i + 2]!];
        if (!room.free(x, z, -0.8) && !land.inTunnel(x, z)) wrong.push([x, y, z]);
      }
    }
    expect(wrong).toEqual([]);
  });

  test('what stands over the tunnel leaves room for the cars', () => {
    for (const mesh of town.over) mesh.updateMatrixWorld();
    const ray = new THREE.Raycaster();
    for (let s = 0; s < main.length; s += 5)
      for (const lateral of [-5, 0, 5]) {
        const [x, z] = main.pointAt(s, lateral);
        ray.set(new THREE.Vector3(x, track.heightAt(x, z), z), new THREE.Vector3(0, 1, 0));
        const over = ray.intersectObjects(town.over)[0];
        if (over) expect([s, land.inTunnel(x, z), over.distance > 4.5]).toEqual([s, true, true]);
      }
  });

  test('the helicopter can see the car all the way round', () => {
    // The engine's camera path, for a car on its own: 20 m behind, 20 m to the side.
    const SPEED = 45;
    const STEP = 5;
    const camera = new THREE.Vector3();
    const target = new THREE.Vector3();
    const goal = new THREE.Vector3();
    const ray = new THREE.Raycaster();
    const hidden: number[] = [];
    for (let s = -100; s < main.length; s += STEP) {
      const at = (s + main.length) % main.length;
      const [x, z] = main.pointAt(at);
      const [nx, nz] = main.pointAt((at + 2) % main.length);
      const [fx, fz] = [(nx - x) / 2, (nz - z) / 2];
      target.set(x, track.heightAt(x, z) + 0.6, z);
      goal.set(x - fx * 20 + fz * 20, target.y + 24, z - fz * 20 - fx * 20);
      goal.y = Math.max(goal.y, land.floorUnderHelicopter(goal.x, goal.z, target.y) + 18);
      if (s === -100) camera.copy(goal);
      else camera.lerp(goal, 1 - Math.exp((-STEP / SPEED) * 1.8 * 1.5));
      if (s < 0) continue;
      const way = target.clone().sub(camera);
      ray.set(camera, way.clone().normalize());
      ray.far = way.length() - 1;
      const through = land.inTunnel(x, z) ? town.over : [];
      if (ray.intersectObjects(meshes.filter((m) => m.name === 'City' && !through.includes(m as (typeof town.over)[0]))).length) hidden.push(at);
    }
    expect(hidden).toEqual([]);
  });

  test('it stays light enough for a laptop', () => {
    const triangles = meshes.reduce((sum, m) => sum + (m.geometry.attributes.position!.count / 3) * (isBoat(m) ? m.count : 1), 0);
    // Roofs with a slope cost Bern more, but it has fewer for its land.
    expect(triangles).toBeLessThan(id === 'bern' ? 95_000 : 80_000);
    // Each mesh is a draw call.
    expect(meshes.length).toBeLessThan(110);
  });
});

test('boats float on the harbour, clear of the quays', () => {
  const { track, land } = townOf('monaco');
  const dry = map.boats.filter(([x, z]) => track.heightAt(x!, z!) > land.sea! + 0.3);
  expect(dry).toEqual([]);
});

test('the Aare runs below Bern, and its bridges stand clear of it', () => {
  const { track } = townOf('bern');
  for (const [, , , x0, y0, z0, x1, y1, z1] of bern.bridges as unknown as [string, number, number[], ...number[]][]) {
    const [x, z] = [(x0! + x1!) / 2, (z0! + z1!) / 2];
    expect(Math.min(y0!, y1!) - track.heightAt(x, z)).toBeGreaterThan(5);
  }
});

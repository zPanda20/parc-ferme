import { barriersOf, Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { lookOf } from '../client/src/race/trackside/looks';
import { Room } from '../client/src/race/trackside/room';
import { SPEEDWAYS } from '../client/src/race/trackside/speedways';
import { buildTrackside, tyreWalls } from '../client/src/race/trackside/trackside';
import { runoff } from '../rules/openwheel/runoff';
import { TRACKS } from '../shared/track';

/** Anything over a road leaves this much room (m). */
const HEADROOM = 5;
/** Barriers are this thick (m), and the posts of the start lights stand in them. Tyre walls take their place, two stacks deep. */
const BARRIER = 0.42;
const TYRES = 1.6;

const circuits = TRACKS.map((t) => [t.id, t] as const);

test.each(circuits)('no car can reach what stands around %s', (_, def) => {
  const track = new Track(def);
  const barriers = barriersOf(track, runoff.width);
  const room = new Room(track, barriers);
  const { meshes } = buildTrackside(track, room, tyreWalls(track, room, 3));
  const empty = new Room(track, barriers);
  const { main } = track.paths;
  const slice = main.length / main.count;
  /** In the line of one part of the lap's barrier, and in front of no part's: two parts can run close by each other. */
  const inTheBarrier = (x: number, z: number, thick: number) => {
    let within = false;
    for (let i = 0; i < main.count; i++) {
      const [dx, dz] = [x - main.xs[i]!, z - main.zs[i]!];
      if (Math.hypot(dx, dz) > 45) continue;
      const along = Math.abs(dx * main.txs[i]! + dz * main.tzs[i]!);
      if (along > slice) continue;
      const lateral = dz * main.txs[i]! - dx * main.tzs[i]!;
      const behind = Math.abs(lateral) - (lateral > 0 ? barriers.right : barriers.left)[i]!;
      // The next point along has a wall of its own, up to half a metre in or out of this one's.
      if (behind < -0.02 && along <= slice / 2) return false;
      if (behind > -0.02 && behind < thick) within = true;
    }
    return within;
  };

  const inTheWay: string[] = [];
  const roads = [main, ...track.routes.filter((id) => id !== 'main').map((id) => track.paths[id]!)];
  const check = (name: string, x: number, y: number, z: number) => {
    // Cars may drive on a lawn, so it lies flat, and beside the roads.
    if (name === 'Lawn') {
      const onRoad = roads.some((road) => {
        const { s, dist } = road.project(x, z);
        return dist < road.halfAt(s) - 0.05;
      });
      if (onRoad || Math.abs(y - track.heightAt(x, z)) > 0.25) inTheWay.push(`${name} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      return;
    }
    if (y - track.heightAt(x, z) >= HEADROOM || empty.free(x, z, -0.5) || inTheBarrier(x, z, name === 'TyreWalls' ? TYRES : BARRIER)) return;
    inTheWay.push(`${name} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  };
  const m = new THREE.Matrix4();
  for (const mesh of meshes)
    if (mesh instanceof THREE.InstancedMesh)
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m);
        check(mesh.name, m.elements[12], m.elements[13], m.elements[14]);
      }
    else {
      const { array } = mesh.geometry.attributes.position!;
      for (let i = 0; i < array.length; i += 3) check(mesh.name, array[i]!, array[i + 1]!, array[i + 2]!);
    }
  expect(inTheWay.slice(0, 5)).toEqual([]);
  const names = meshes.map((mesh) => mesh.name);
  if (lookOf(def.id).plain) for (const name of ['Crowd', 'Trees']) expect(names).not.toContain(name);
  // On a speedway the people are painted on the stands.
  else expect(names).toEqual(expect.arrayContaining(['Trackside', SPEEDWAYS[def.id] ? 'Seats' : 'Crowd', ...(lookOf(def.id).palette.woods > 0 ? ['Trees'] : [])]));
});

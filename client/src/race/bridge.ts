/**
 * What holds up the lap where it goes over itself, as at Suzuka: a concrete deck between two walls, with
 * the other road through the opening. The road on top and its barriers are part of the lap (scenery.ts).
 */
import { roadLift, type Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import { FlatBuilder, type V3 } from './trackside/build';

/** Thickness of the deck (m). */
const SLAB = 0.9;
/** The deck sticks out this far past the road, to carry the barriers (m). */
const LEDGE = 0.7;
/** From the edge of the road below to the walls (m). There is a kerb's width in it. */
const BESIDE = 2;
/** The walls go this far into the ground (m). */
const FOOTING = 1.5;
const STEP = 2;

const CONCRETE = '#b9bdc0';
const JOINT = '#a9aeb2';
const SHADE = '#8d9296';
const BAND = '#c93434';

export function buildBridge(track: Track): { meshes: THREE.Mesh[]; solids: Solid[] } {
  const { crossing } = track;
  const def = track.def.elevation.bridge;
  if (!crossing || !def) return { meshes: [], solids: [] };

  const { main } = track.paths;
  const [from, to] = crossing.over;
  const middle = main.project(def.x, def.z, (from + to) / 2, (to - from) / 2).s;
  const under = main.sample((crossing.under[0] + crossing.under[1]) / 2);
  const outer = main.halfAt(middle) + LEDGE;

  // The walls run along the road below, which need not cross at a right angle.
  const cos = under.tx * def.dirX + under.tz * def.dirZ;
  const sin = under.tz * def.dirX - under.tx * def.dirZ;
  const opening = (main.halfAt((crossing.under[0] + crossing.under[1]) / 2) + BESIDE) / Math.abs(sin);
  /** Where a wall is, along the bridge, `lateral` metres right of its middle. `end` is -1 for the first one, 1 for the other. */
  const wallAt = (end: number, lateral: number) => end * opening + (lateral * cos) / sin;

  const top = def.top + roadLift('main') - 0.05;
  /** `along` is metres from the middle of the bridge. */
  const at = (along: number, lateral: number, y: number): V3 => {
    const [x, z] = main.pointAt(THREE.MathUtils.clamp(middle + along, from, to), lateral);
    return [x, y, z];
  };
  const foot = (along: number, lateral: number) => {
    const [x, , z] = at(along, lateral, 0);
    return Math.min(track.heightAt(x, z), top - SLAB) - FOOTING;
  };

  const faces = new FlatBuilder();
  for (const side of [-1, 1]) {
    const lateral = side * outer;
    const [first, last] = [wallAt(-1, lateral), wallAt(1, lateral)];
    const stretch = (a: number, b: number, open: boolean) => {
      const steps = Math.max(1, Math.round((b - a) / STEP));
      for (let i = 0; i < steps; i++) {
        const [u0, u1] = [a + ((b - a) * i) / steps, a + ((b - a) * (i + 1)) / steps];
        const [low0, low1] = open ? [top - SLAB, top - SLAB] : [foot(u0, lateral), foot(u1, lateral)];
        const colour = open ? BAND : i % 2 ? CONCRETE : JOINT;
        faces.quad(at(u0, lateral, low0), at(u1, lateral, low1), at(u1, lateral, top), at(u0, lateral, top), colour);
        // The ledge outside the barrier.
        const inside = side * main.halfAt(middle);
        faces.quad(at(u0, inside, top), at(u1, inside, top), at(u1, lateral, top), at(u0, lateral, top), CONCRETE);
      }
    };
    stretch(from - middle, first, false);
    stretch(first, last, true);
    stretch(last, to - middle, false);
  }
  const strips = Math.ceil((2 * outer) / STEP);
  for (let i = 0; i < strips; i++) {
    const [v0, v1] = [-outer + (2 * outer * i) / strips, -outer + (2 * outer * (i + 1)) / strips];
    const below = top - SLAB;
    faces.quad(at(wallAt(-1, v0), v0, below), at(wallAt(1, v0), v0, below), at(wallAt(1, v1), v1, below), at(wallAt(-1, v1), v1, below), SHADE);
    for (const end of [-1, 1]) {
      const [u0, u1] = [wallAt(end, v0), wallAt(end, v1)];
      faces.quad(at(u0, v0, foot(u0, v0)), at(u1, v1, foot(u1, v1)), at(u1, v1, below), at(u0, v0, below), i % 2 ? CONCRETE : JOINT);
    }
  }

  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(faces.build(), material);
  mesh.name = 'Bridge';
  mesh.castShadow = mesh.receiveShadow = true;
  return { meshes: [mesh], solids: [{ positions: mesh.geometry.attributes.position!.array, index: null }] };
}

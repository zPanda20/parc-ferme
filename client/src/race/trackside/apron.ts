/** An airport's apron: concrete all around the lap, up to where the grass of the airfield begins. `data.apron` in the track's file is its outline. */
import type { Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import type { GroundShape } from '../ground';

type Point = [x: number, z: number];

/** Weathered slabs, as in Luke's photos, in two shades. */
export const CONCRETE_SLABS = '#a19a8d';
const CONCRETE = new THREE.Color(CONCRETE_SLABS);
const SLABS = new THREE.Color('#8f897e');
/** The ground is fine this near the outline, so that its edge isn't ragged (m). */
const EDGE = 26;
/** How far the ground goes past the circuit (m), as in ground.ts. */
const MARGIN = 280;

export const inside = (ring: readonly Point[], x: number, z: number): boolean =>
  ring.reduce((is, [ax, az], i) => {
    const [bx, bz] = ring.at(i - 1)!;
    return az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax) ? !is : is;
  }, false);

function away(ring: readonly Point[], x: number, z: number): number {
  let least = Infinity;
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring.at(i - 1)!;
    const [dx, dz] = [bx - ax, bz - az];
    const t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    least = Math.min(least, Math.hypot(x - ax - dx * t, z - az - dz * t));
  });
  return least;
}

/** Null for a circuit that isn't on one. */
export function apronGround(track: Track, grass: THREE.ColorRepresentation): GroundShape | null {
  const ring = track.def.data?.apron as Point[] | undefined;
  if (!ring) return null;
  const [x0, z0, x1, z1] = track.bounds();
  const plain = new THREE.Color(grass);
  return {
    bounds: [x0 - MARGIN, z0 - MARGIN, x1 + MARGIN, z1 + MARGIN],
    heightAt: (x, z) => track.heightAt(x, z),
    // What lies around it is drawn a little above this: see airfield.ts.
    plain: -0.7,
    fineAt: (x, z) => away(ring, x, z) < EDGE,
    colourAt: (x, z, grain, out) =>
      inside(ring, x, z) ? out.lerpColors(CONCRETE, SLABS, grain) : out.copy(plain).multiplyScalar(0.97 + grain * 0.06),
  };
}

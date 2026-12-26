/**
 * A road that dives under the lap in a cutting, as the one into Dijon-Prenois does. The ground there is left out of the
 * ground mesh (GroundShape.gapAt), and this draws the banks, the road and the tunnel instead.
 */
import type { Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { hash2, FlatBuilder, type V3 } from './build';
import { DIJON_UNDERPASS } from './dijonPits';
import type { Room } from './room';

type HeightAt = (x: number, z: number) => number;

export interface UnderpassPlan {
  /** Where it crosses the middle of the lap, and which way it runs. */
  middle: [x: number, z: number];
  way: [x: number, z: number];
  /** Metres along it, from the middle: where the ramps start, and both ends of the tunnel. */
  ramps: [from: number, to: number];
  tunnel: [from: number, to: number];
  /** From the lap down to the road (m). */
  deep: number;
}

const PLANS: Record<string, UnderpassPlan> = { dijon: DIJON_UNDERPASS };

/** Half the road, and half the bottom of the cutting (m). */
const ROAD = 3.4;
const BOTTOM = 4.1;
/** Metres the banks rise per metre. */
const STEEP = 0.95;
/** Half the strip that is drawn here, up to where the ground mesh is whole again. That mesh has squares of 3 m. */
const REACH = 16;
/** Banks shallower than this are left to the ground mesh (m). */
const SHALLOW = 0.4;
const STEP = 2;
const ACROSS = 1.6;
/** The roof of the tunnel is this far under the lap (m). */
const SLAB = 0.95;

const CONCRETE = '#b4b2aa';
const EDGE = '#c9c7bf';
const INSIDE = '#6f6f6b';
const ASPHALT = '#6f7173';
const LINE = '#e4e4de';

export interface Underpass {
  /** The height of the ground there, given what it would be without the cutting. */
  cut(x: number, z: number, ground: number): number;
  gapAt(x: number, z: number): boolean;
  /** Ground around it that has to be drawn finely. */
  near(x: number, z: number): boolean;
  /** Keeps other roads and buildings out of it. */
  take(room: Room): void;
  build(heightAt: HeightAt, colourAt: (x: number, z: number, out: THREE.Color) => THREE.Color): THREE.Mesh;
}

export function underpassOf(track: Track): Underpass | null {
  const plan = PLANS[track.def.id];
  if (!plan) return null;
  const { middle, way, ramps, tunnel, deep } = plan;
  const local = (x: number, z: number): [u: number, v: number] => {
    const [dx, dz] = [x - middle[0], z - middle[1]];
    return [dx * way[0] + dz * way[1], dz * way[0] - dx * way[1]];
  };
  const place = (u: number, v: number): [x: number, z: number] => [middle[0] + u * way[0] - v * way[1], middle[1] + u * way[1] + v * way[0]];
  const bottom = track.heightAt(...middle) - deep;
  const tops = ramps.map((u) => track.heightAt(...place(u, 0)));
  /** Height of the road: level in the tunnel, and up to the ground at the end of each ramp. */
  const floor = (u: number) => {
    const end = u < 0 ? 0 : 1;
    const share = (u - tunnel[end]) / (ramps[end]! - tunnel[end]);
    return bottom + (tops[end]! - bottom) * Math.min(1, Math.max(0, share));
  };
  const open = (u: number) => (u <= tunnel[0] && u > ramps[0]) || (u >= tunnel[1] && u < ramps[1]);
  const cut = (x: number, z: number, ground: number) => {
    const [u, v] = local(x, z);
    return open(u) && Math.abs(v) < REACH ? Math.min(ground, floor(u) + Math.max(0, Math.abs(v) - BOTTOM) * STEEP) : ground;
  };

  return {
    cut,
    gapAt: (x, z) => {
      const ground = track.heightAt(x, z);
      return ground - cut(x, z, ground) > SHALLOW;
    },
    near: (x, z) => {
      const [u, v] = local(x, z);
      return u > ramps[0] - 20 && u < ramps[1] + 20 && Math.abs(v) < REACH + 20;
    },
    take: (room) => {
      for (let u = ramps[0] + 8; u <= ramps[1] - 8; u += 2) if (open(u)) room.take(...place(u, 0), BOTTOM);
    },
    build: (heightAt, colourAt) => {
      const faces = new FlatBuilder();
      const shade = new THREE.Color();
      const at = (u: number, v: number, y: number): V3 => {
        const [x, z] = place(u, v);
        return [x, y, z];
      };
      /** A band from one line across the road to the next. */
      const strip = (us: [number, number], vs: [number, number], y: (u: number, v: number) => number, colour: THREE.ColorRepresentation) =>
        faces.quad(at(us[0], vs[0], y(us[0], vs[0])), at(us[1], vs[0], y(us[1], vs[0])), at(us[1], vs[1], y(us[1], vs[1])), at(us[0], vs[1], y(us[0], vs[1])), colour);

      for (const end of [0, 1] as const) {
        const [portal, foot, out] = [tunnel[end], ramps[end], end ? 1 : -1];
        const steps = Math.ceil(Math.abs(foot - portal) / STEP);
        const along = (i: number) => portal + ((foot - portal) * i) / steps;
        // A hair inside the cutting, where the ground is at its real height already.
        const bank = (u: number, v: number) => {
          const [x, z] = place(u === portal ? u + out * 0.01 : u, v);
          return heightAt(x, z) + 0.04;
        };
        for (let i = 0; i < steps; i++) {
          const us: [number, number] = [along(i), along(i + 1)];
          for (const side of [-1, 1])
            for (let k = 0; BOTTOM + k * ACROSS < REACH; k++) {
              const vs: [number, number] = [side * (BOTTOM + k * ACROSS), side * Math.min(REACH, BOTTOM + (k + 1) * ACROSS)];
              const [x, z] = place((us[0] + us[1]) / 2, (vs[0] + vs[1]) / 2);
              strip(us, vs, bank, colourAt(x, z, shade).multiplyScalar(0.96 + hash2(i, k * side) * 0.06).getHex());
            }
          if (Math.abs(us[1] - foot) > 8) strip(us, [-BOTTOM, BOTTOM], bank, '#8d8b80');
          else strip(us, [-BOTTOM, BOTTOM], bank, colourAt(...place(us[0], 0), shade).getHex());
        }
        portalWall(portal, out);
        // Under the grass and tarmac beside the lap, where the squares of the ground mesh are missing.
        for (let v = -REACH; v < REACH; v += STEP) strip([portal, portal - out * 7], [v, v + STEP], (u, w) => track.heightAt(...place(u, w)) - 0.3, ASPHALT);
      }

      function portalWall(portal: number, out: number): void {
        const top = (v: number) => track.heightAt(...place(portal, v)) + 0.06;
        const roof = bottom + deep - SLAB;
        const wide = BOTTOM + deep / STEEP + 1;
        const wall = (v0: number, v1: number, foot: number) => {
          faces.quad(at(portal, v0, foot), at(portal, v1, foot), at(portal, v1, top(v1)), at(portal, v0, top(v0)), CONCRETE);
          strip([portal, portal - out * 0.9], [v0, v1], (_, v) => top(v), EDGE);
        };
        wall(-wide, -BOTTOM, bottom - 0.5);
        wall(BOTTOM, wide, bottom - 0.5);
        wall(-BOTTOM, BOTTOM, roof);
        // A ledge over the way in.
        faces.quad(at(portal + out * 0.15, -BOTTOM, roof), at(portal + out * 0.15, BOTTOM, roof), at(portal + out * 0.15, BOTTOM, roof + 0.35), at(portal + out * 0.15, -BOTTOM, roof + 0.35), EDGE);
      }

      // The tunnel, and the road all the way through.
      for (const v of [-BOTTOM, BOTTOM])
        faces.quad(at(tunnel[0], v, bottom - 0.5), at(tunnel[1], v, bottom - 0.5), at(tunnel[1], v, bottom + deep - SLAB), at(tunnel[0], v, bottom + deep - SLAB), INSIDE);
      strip(tunnel, [-BOTTOM, BOTTOM], () => bottom + deep - SLAB, INSIDE);
      strip(tunnel, [-BOTTOM, BOTTOM], () => bottom, INSIDE);
      for (let u = ramps[0] - 3; u < ramps[1] + 3; u += 3) {
        const us: [number, number] = [u, Math.min(ramps[1] + 3, u + 3)];
        const y = (w: number) => (w < ramps[0] || w > ramps[1] ? heightAt(...place(w, 0)) : floor(w));
        strip(us, [-ROAD, ROAD], (w) => y(w) + 0.14, ASPHALT);
        if (Math.round((u - ramps[0]) / 3) % 2) strip(us, [-0.07, 0.07], (w) => y(w) + 0.17, LINE);
      }

      const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, shadowSide: THREE.BackSide }));
      mesh.name = 'Underpass';
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    },
  };
}

/**
 * Building in RallyX Manager's low-poly style: flat faces with a colour each, all in one mesh, and a
 * frame to put a building in. Copied from RallyX (src/track/flatBuilder.ts and landmarks.ts).
 */
import * as THREE from 'three';

export type V3 = [x: number, y: number, z: number];

/** The same number in [0, 1) every time for a pair of whole numbers. */
export function hash2(a: number, b: number): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export class FlatBuilder {
  readonly positions: number[] = [];
  private readonly colours: number[] = [];
  private readonly c = new THREE.Color();

  /** Counter-clockwise seen from the side it faces. */
  tri(a: V3, b: V3, c: V3, colour: THREE.ColorRepresentation): void {
    this.c.set(colour);
    this.positions.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.colours.push(this.c.r, this.c.g, this.c.b);
  }

  quad(a: V3, b: V3, c: V3, d: V3, colour: THREE.ColorRepresentation): void {
    this.tri(a, b, c, colour);
    this.tri(a, c, d, colour);
  }

  /** An upright box from one point on the ground to another. */
  wall(from: V3, to: V3, height: number, thick: number, colour: THREE.ColorRepresentation): void {
    const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
    const l = Math.hypot(dx, dz) || 1;
    const [nx, nz] = [(-dz / l) * (thick / 2), (dx / l) * (thick / 2)];
    const at = ([x, y, z]: V3, side: number, up: number): V3 => [x + nx * side, y + up, z + nz * side];
    const [a, b, c, d] = [at(from, 1, 0), at(to, 1, 0), at(to, 1, height), at(from, 1, height)];
    const [e, f, g, h] = [at(from, -1, 0), at(to, -1, 0), at(to, -1, height), at(from, -1, height)];
    this.quad(a, b, c, d, colour);
    this.quad(f, e, h, g, colour);
    this.quad(d, c, g, h, colour);
    this.quad(e, a, d, h, colour);
    this.quad(b, f, g, c, colour);
  }

  /** A box turned by `yaw`, standing at height y. It has no underside. */
  box(
    [cx, y, cz]: V3,
    yaw: number,
    [w, h, d]: V3,
    colour: THREE.ColorRepresentation,
    top: THREE.ColorRepresentation = colour,
  ): void {
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    const p = (lx: number, ly: number, lz: number): V3 => [cx + lx * c + lz * s, y + ly, cz - lx * s + lz * c];
    const [hw, hd] = [w / 2, d / 2];
    const low = [p(-hw, 0, -hd), p(hw, 0, -hd), p(hw, 0, hd), p(-hw, 0, hd)] as const;
    const high = [p(-hw, h, -hd), p(hw, h, -hd), p(hw, h, hd), p(-hw, h, hd)] as const;
    this.quad(high[0], high[3], high[2], high[1], top);
    this.quad(low[3], low[2], high[2], high[3], colour);
    this.quad(low[1], low[0], high[0], high[1], colour);
    this.quad(low[0], low[3], high[3], high[0], colour);
    this.quad(low[2], low[1], high[1], high[2], colour);
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
}

/** Where a building stands: one end of its front, and the way the front runs. Its depth goes to the right of that. */
export interface Frame {
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
}

/** A place to build in: `u` is metres along the front, `v` metres back from it. */
export class Site {
  readonly yaw: number;

  constructor(
    readonly frame: Frame,
    readonly faces: FlatBuilder,
    /** Height of the ground at (x, z). */
    readonly heightAt: (x: number, z: number) => number,
  ) {
    this.yaw = Math.atan2(frame.dirX, frame.dirZ);
  }

  at(u: number, v: number): [x: number, z: number] {
    const { x, z, dirX, dirZ } = this.frame;
    return [x + dirX * u - dirZ * v, z + dirZ * u + dirX * v];
  }

  p(u: number, v: number, y: number): V3 {
    const [x, z] = this.at(u, v);
    return [x, y, z];
  }

  /** Height of the ground there. */
  g(u: number, v: number): number {
    return this.heightAt(...this.at(u, v));
  }

  /** The lowest and highest ground under a rectangle. */
  ground(u0: number, u1: number, v0: number, v1: number): { lo: number; hi: number } {
    const heights: number[] = [];
    const [nu, nv] = [Math.max(1, Math.ceil((u1 - u0) / 8)), Math.max(1, Math.ceil((v1 - v0) / 8))];
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) heights.push(this.g(u0 + ((u1 - u0) * i) / nu, v0 + ((v1 - v0) * j) / nv));
    return { lo: Math.min(...heights), hi: Math.max(...heights) };
  }

  /** A box centred on (u, v), `du` long and `dv` deep, its bottom at height y. */
  box(
    u: number,
    v: number,
    y: number,
    [du, dv, h]: V3,
    colour: THREE.ColorRepresentation,
    top?: THREE.ColorRepresentation,
  ): void {
    this.faces.box(this.p(u, v, y), this.yaw, [dv, h, du], colour, top);
  }

  /** A straight steel member between two points, each [u, v, y]. */
  beam(from: V3, to: V3, thick: number, colour: string): void {
    this.faces.wall(this.p(...from), this.p(...to), thick, thick, colour);
  }

  /** A four-sided roof over a rectangle. `ridge` is the length of the ridge; 0 makes a pyramid. */
  hipRoof(
    [u0, u1]: [number, number],
    [v0, v1]: [number, number],
    y: number,
    h: number,
    ridge: number,
    colour: string,
  ): void {
    const [um, vm] = [(u0 + u1) / 2, (v0 + v1) / 2];
    const [a, b] = [this.p(um - ridge / 2, vm, y + h), this.p(um + ridge / 2, vm, y + h)];
    const [c00, c10, c11, c01] = [this.p(u0, v0, y), this.p(u1, v0, y), this.p(u1, v1, y), this.p(u0, v1, y)];
    this.faces.quad(c10, c00, a, b, colour);
    this.faces.tri(c11, c10, b, colour);
    this.faces.quad(c01, c11, b, a, colour);
    this.faces.tri(c00, c01, a, colour);
  }
}

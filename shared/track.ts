/**
 * A circuit's centreline, for the stub sim and the first race view.
 * Track files follow the part of the engine's format that is needed so far (`paths.main`).
 * The engine's own track code replaces this file.
 */
import testCircuit from '../tracks/test-circuit.json';

export interface TrackDef {
  id: string;
  name: string;
  paths: {
    main: {
      closed: boolean;
      /** Road width, metres. */
      width: number;
      /** Control points [x, z] in metres. The start line is at the first one. */
      points: number[][];
    };
  };
}

const TRACKS: Record<string, TrackDef> = { [testCircuit.id]: testCircuit };
export const DEFAULT_TRACK = testCircuit.id;

export function trackDef(id: string): TrackDef {
  const def = TRACKS[id];
  if (!def) throw new Error(`Unknown track '${id}'.`);
  return def;
}

/** Metres between samples, roughly. */
const STEP = 2;

/**
 * The centreline as evenly spaced samples. Only + - * / and square roots go into it, so it is
 * the same to the last bit in Node and in every browser.
 */
export class Centreline {
  readonly count: number;
  readonly length: number;
  readonly spacing: number;
  readonly xs: Float64Array;
  readonly zs: Float64Array;
  /** Direction of travel, unit length. */
  readonly dxs: Float64Array;
  readonly dzs: Float64Array;
  /** 1 / corner radius. Positive turns left. */
  readonly curvature: Float64Array;

  constructor(points: readonly (readonly number[])[]) {
    const fine = curveThrough(points);
    const along = [0];
    for (let i = 1; i <= fine.length; i++) {
      const [ax, az] = fine[i - 1]!;
      const [bx, bz] = fine[i % fine.length]!;
      along.push(along[i - 1]! + Math.sqrt((bx - ax) ** 2 + (bz - az) ** 2));
    }
    this.length = along[fine.length]!;
    this.count = Math.round(this.length / STEP);
    this.spacing = this.length / this.count;
    this.xs = new Float64Array(this.count);
    this.zs = new Float64Array(this.count);
    this.dxs = new Float64Array(this.count);
    this.dzs = new Float64Array(this.count);
    this.curvature = new Float64Array(this.count);

    for (let i = 0, j = 0; i < this.count; i++) {
      const s = i * this.spacing;
      while (along[j + 1]! < s) j++;
      const k = (s - along[j]!) / (along[j + 1]! - along[j]!);
      const [ax, az] = fine[j]!;
      const [bx, bz] = fine[(j + 1) % fine.length]!;
      this.xs[i] = ax + (bx - ax) * k;
      this.zs[i] = az + (bz - az) * k;
    }
    for (let i = 0; i < this.count; i++) {
      const [a, b] = [this.wrap(i - 1), this.wrap(i + 1)];
      const dx = this.xs[b]! - this.xs[a]!;
      const dz = this.zs[b]! - this.zs[a]!;
      const d = Math.sqrt(dx * dx + dz * dz);
      this.dxs[i] = dx / d;
      this.dzs[i] = dz / d;
    }
    const REACH = 4;
    for (let i = 0; i < this.count; i++) {
      const [a, b] = [this.wrap(i - REACH), this.wrap(i + REACH)];
      const turn = this.dzs[a]! * this.dxs[b]! - this.dxs[a]! * this.dzs[b]!;
      this.curvature[i] = turn / (2 * REACH * this.spacing);
    }
  }

  private wrap(i: number): number {
    return ((i % this.count) + this.count) % this.count;
  }

  /** The value of one of the sample arrays at distance `s` along the lap. */
  at(values: Float64Array, s: number): number {
    const f = s / this.spacing;
    const i = Math.floor(f);
    const a = values[this.wrap(i)]!;
    return a + (values[this.wrap(i + 1)]! - a) * (f - i);
  }
}

/** Centripetal Catmull-Rom through a closed loop of points. */
function curveThrough(points: readonly (readonly number[])[]): [number, number][] {
  const n = points.length;
  const get = (i: number) => points[(i + n) % n] as readonly [number, number];
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const p = [get(i - 1), get(i), get(i + 1), get(i + 2)] as const;
    const gap = (a: readonly [number, number], b: readonly [number, number]) =>
      Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2);
    const t = [0, 0, 0, 0];
    for (let k = 1; k < 4; k++) t[k] = t[k - 1]! + Math.sqrt(gap(p[k - 1]!, p[k]!));
    const steps = Math.ceil(gap(p[1], p[2]));
    for (let j = 0; j < steps; j++) {
      const at = t[1]! + ((t[2]! - t[1]!) * j) / steps;
      const mix = (a: readonly number[], b: readonly number[], ta: number, tb: number): [number, number] => {
        const f = (at - ta) / (tb - ta);
        return [a[0]! + (b[0]! - a[0]!) * f, a[1]! + (b[1]! - a[1]!) * f];
      };
      const a1 = mix(p[0], p[1], t[0]!, t[1]!);
      const a2 = mix(p[1], p[2], t[1]!, t[2]!);
      const a3 = mix(p[2], p[3], t[2]!, t[3]!);
      out.push(mix(mix(a1, a2, t[0]!, t[2]!), mix(a2, a3, t[1]!, t[3]!), t[1]!, t[2]!));
    }
  }
  return out;
}

/** Where there is room for scenery: behind the barriers of every part of the lap, clear of all other roads and of what already stands there. */
import type { Barriers, Side, Track, TrackPath } from 'race-manager-3d-engine';
import type { Frame } from './build';

const CELL = 24;
/** Barriers stand no further from the middle of the road than this (m): VERGE_REACH in scenery.ts. */
const REACH = 24;
/** Room for the barrier itself. */
const BEHIND = 0.8;
/** The pit lane has walls of its own. */
const BESIDE_ROAD = 1.5;

interface Circle {
  x: number;
  z: number;
  r: number;
}

/** Things by map square. */
class Squares<T extends { x: number; z: number }> {
  private readonly cells = new Map<number, T[]>();
  private key = (column: number, row: number) => (column + 5000) * 10_000 + row + 5000;

  add(item: T): void {
    const key = this.key(Math.floor(item.x / CELL), Math.floor(item.z / CELL));
    const cell = this.cells.get(key);
    if (cell) cell.push(item);
    else this.cells.set(key, [item]);
  }

  /** Does any within reach (or a little further) pass the test? */
  some(x: number, z: number, reach: number, test: (item: T) => boolean): boolean {
    for (let column = Math.floor((x - reach) / CELL); column <= Math.floor((x + reach) / CELL); column++)
      for (let row = Math.floor((z - reach) / CELL); row <= Math.floor((z + reach) / CELL); row++)
        if (this.cells.get(this.key(column, row))?.some(test)) return true;
    return false;
  }
}

export class Room {
  private readonly lap = new Squares<{ x: number; z: number; tx: number; tz: number; left: number; right: number; half: number }>();
  private readonly roads = new Squares<{ x: number; z: number; half: number }>();
  private readonly taken = new Squares<Circle>();
  /** Half the way between two points of the lap, and a little more. */
  private readonly slice: number;
  private readonly widest: number;
  private biggest = 0;
  private readonly main: TrackPath;

  constructor(
    track: Track,
    private readonly barriers: Barriers,
    /** What else is in the way, such as a town: is there anything within `margin` metres of (x, z)? */
    private readonly closed: (x: number, z: number, margin: number) => boolean = () => false,
  ) {
    const { main } = track.paths;
    this.main = main;
    this.slice = main.length / main.count;
    this.widest = Math.max(REACH, ...barriers.left, ...barriers.right);
    for (let i = 0; i < main.count; i++)
      this.lap.add({
        x: main.xs[i]!,
        z: main.zs[i]!,
        tx: main.txs[i]!,
        tz: main.tzs[i]!,
        left: barriers.left[i]!,
        right: barriers.right[i]!,
        half: main.halves[i]!,
      });
    const others = [
      ...track.routes.filter((id) => id !== 'main').map((id) => track.paths[id]!),
      ...Object.values(track.otherRoads),
    ];
    for (const road of others)
      for (let i = 0; i < road.count; i++)
        this.roads.add({ x: road.xs[i]!, z: road.zs[i]!, half: road.halves[i]! });
  }

  /** Can something stand here, with `margin` metres to spare? */
  free(x: number, z: number, margin = 0): boolean {
    const behind = margin + BEHIND;
    if (
      this.lap.some(x, z, this.widest + behind, (p) => {
        const [dx, dz] = [x - p.x, z - p.z];
        if (Math.hypot(dx, dz) < p.half + behind) return true;
        if (Math.abs(dx * p.tx + dz * p.tz) > this.slice) return false;
        const lateral = dz * p.tx - dx * p.tz;
        return lateral > 0 ? lateral < p.right + behind : -lateral < p.left + behind;
      })
    )
      return false;
    if (this.roads.some(x, z, 20 + margin, (p) => Math.hypot(x - p.x, z - p.z) < p.half + BESIDE_ROAD + margin))
      return false;
    if (this.closed(x, z, margin)) return false;
    return !this.taken.some(x, z, this.biggest + margin, (c) => Math.hypot(x - c.x, z - c.z) < c.r + margin);
  }

  /** Is the lap itself, with its barriers, at least `margin` metres away? */
  clearOfLap(x: number, z: number, margin: number): boolean {
    return !this.lap.some(x, z, this.widest + margin, (p) => Math.hypot(x - p.x, z - p.z) < Math.max(p.left, p.right) + margin);
  }

  /** Metres to the edge of the nearest road, or Infinity if that is further than `reach`. */
  fromRoad(x: number, z: number, reach: number): number {
    let nearest = Infinity;
    const look = (p: { x: number; z: number; half: number }) => {
      nearest = Math.min(nearest, Math.hypot(x - p.x, z - p.z) - p.half);
      return false;
    };
    this.lap.some(x, z, reach + 12, look);
    this.roads.some(x, z, reach + 12, look);
    return nearest > reach ? Infinity : nearest;
  }

  take(x: number, z: number, r: number): void {
    this.taken.add({ x, z, r });
    this.biggest = Math.max(this.biggest, r);
  }

  /** Is all of this rectangle free? `u` runs along the front, `v` back from it. */
  fits({ x, z, dirX, dirZ }: Frame, length: number, depth: number, margin = 0.5): boolean {
    const [nu, nv] = [Math.ceil(length / 3), Math.max(1, Math.ceil(depth / 3))];
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        const [u, v] = [(length * i) / nu, (depth * j) / nv];
        if (!this.free(x + dirX * u - dirZ * v, z + dirZ * u + dirX * v, margin)) return false;
      }
    return true;
  }

  /** Keeps the rest away from a rectangle. */
  takeRect({ x, z, dirX, dirZ }: Frame, length: number, depth: number, margin = 2): void {
    const r = Math.min(length, depth) / 2 + margin;
    const step = Math.max(2, Math.min(length, depth) / 2);
    const [nu, nv] = [Math.max(1, Math.ceil(length / step)), Math.max(1, Math.ceil(depth / step))];
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        // Centres stay half the short side in, so that the circles stick out by the margin only.
        const inset = r - margin;
        const u = inset + ((length - 2 * inset) * i) / nu;
        const v = inset + ((depth - 2 * inset) * j) / nv;
        this.take(x + dirX * u - dirZ * v, z + dirZ * u + dirX * v, r);
      }
  }

  /**
   * A place facing the lap at `s`, as near as there is room for it, or null. It is taken from then on.
   * @param gap metres between the barrier and its front, at least
   * @param further how much more than that is all right
   */
  beside(s: number, side: Side, length: number, depth: number, gap: number, further = 14): Frame | null {
    const { main } = this;
    const at = side > 0 ? this.barriers.right : this.barriers.left;
    const mid = main.wrap(s);
    const [a, b] = [main.pointAt(main.wrap(s - length / 2)), main.pointAt(main.wrap(s + length / 2))];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    // Depth goes to the right of the front, so on the left of the road the front runs the other way.
    const [dirX, dirZ] = [((b[0] - a[0]) / l) * side, ((b[1] - a[1]) / l) * side];
    for (let more = 0; more <= further; more += 1.5) {
      const [cx, cz] = main.pointAt(mid, side * (at[main.indexAt(mid)]! + BEHIND + gap + more));
      const frame = { x: cx - (dirX * length) / 2, z: cz - (dirZ * length) / 2, dirX, dirZ };
      if (!this.fits(frame, length, depth)) continue;
      this.takeRect(frame, length, depth);
      return frame;
    }
    return null;
  }
}

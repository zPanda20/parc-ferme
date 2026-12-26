/**
 * Gravel traps. A circuit's file says where they are: `data.gravel`, from the map (docs/tracks.md). The engine knows
 * one kind of ground beside the road, grass, so gravel is grass that also holds a car back.
 */
import { TICK, type Car, type DriveTarget, type Race, type Side, type Track } from 'race-manager-3d-engine';

/** One trap: [distance along the lap, from, to] every few metres, the last two in metres from the road's edge. It may run over the start line. */
type Trap = [s: number, from: number, to: number][];

/** What gravel does on top of what grass does. */
export const GRAVEL = {
  /** It slows a car down by this much (m/s²), sliding or driving... */
  drag: 7,
  /** ...but not below this (m/s): it digs in, and crawls out. */
  crawl: 5,
  /** The fastest a driver goes through it (m/s). */
  speed: 11,
};

interface Beds {
  /** For every metre of the lap, where the gravel starts and ends. No gravel: both 0. */
  from: Float32Array;
  to: Float32Array;
}
const built = new WeakMap<Track, { left: Beds; right: Beds } | null>();

function bedsOf(track: Track) {
  let beds = built.get(track);
  if (beds === undefined) {
    const gravel = track.def.data?.gravel as { left: Trap[]; right: Trap[] } | undefined;
    const lap = Math.ceil(track.paths.main.length);
    const everyMetre = (traps: Trap[]): Beds => {
      const bed = { from: new Float32Array(lap), to: new Float32Array(lap) };
      for (const trap of traps)
        for (let i = 0; i + 1 < trap.length; i++) {
          const [[a, fromA, toA], [next, fromB, toB]] = [trap[i]!, trap[i + 1]!];
          const b = next < a ? next + lap : next;
          for (let s = a; s <= b; s++) {
            const t = (s - a) / (b - a);
            bed.from[s % lap] = fromA + (fromB - fromA) * t;
            bed.to[s % lap] = toA + (toB - toA) * t;
          }
        }
      return bed;
    };
    beds = gravel ? { left: everyMetre(gravel.left), right: everyMetre(gravel.right) } : null;
    built.set(track, beds);
  }
  return beds;
}

/** Where the gravel starts and ends beside the lap, in metres from the road's edge. Null where there is none. */
export function gravelBeside(track: Track, s: number, side: Side): [from: number, to: number] | null {
  const beds = bedsOf(track);
  if (!beds) return null;
  const { from, to } = side > 0 ? beds.right : beds.left;
  const i = Math.floor(track.paths.main.wrap(s)) % to.length;
  return to[i]! > 0 ? [from[i]!, to[i]!] : null;
}

/** Is the middle of the car in a gravel trap? */
export function inGravel(track: Track, car: Pick<Car, 'path' | 'off' | 's' | 'd'>): boolean {
  if (car.off <= 0 || car.path !== 'main') return false;
  const bed = gravelBeside(track, car.s, car.d >= 0 ? 1 : -1);
  const beside = Math.abs(car.d) - track.paths.main.halfAt(car.s);
  return bed !== null && beside >= bed[0] && beside <= bed[1];
}

/** Before every tick: gravel stops a car that spins into it much sooner than grass. */
export function dragSpins(race: Race, dt: number): void {
  for (const car of race.cars) {
    if (car.state !== 'spin' || !inGravel(race.track, car)) continue;
    const speed = Math.sqrt(car.vx * car.vx + car.vz * car.vz);
    if (speed <= GRAVEL.crawl) continue;
    const kept = Math.max(GRAVEL.crawl, speed - GRAVEL.drag * dt) / speed;
    car.vx *= kept;
    car.vz *= kept;
  }
}

/** A car that drives through it. */
export function driveInGravel(race: Race, car: Car, target: DriveTarget): void {
  if (car.state !== 'drive' || !inGravel(race.track, car)) return;
  target.v = Math.min(target.v, GRAVEL.speed);
  if (car.v > GRAVEL.crawl) car.v = Math.max(GRAVEL.crawl, car.v - GRAVEL.drag * TICK);
}

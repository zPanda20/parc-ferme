/**
 * What happens to cars that leave the road: the grass, how far away the barriers are, and how long a
 * spin costs. The race view draws the barriers from `roomBeside` too, so cars hit the ones people see.
 */
import type { RecoveryRules, RunoffRules, RunoffWidth, SurfaceDef, Track } from 'race-manager-3d-engine';

/** Metres from the road's edge to the barrier, where nothing below says otherwise. */
const ROOM = 15;

/** A stretch of the lap (metres from the start line; `from` may be past `to`, over the line) with a barrier this close. */
interface Wall {
  from: number;
  to: number;
  side: 'left' | 'right' | 'both';
  room: number;
}

/**
 * Circuits with walls close to the road. These are estimates, not measurements. Where two stretches
 * overlap, the nearer wall counts. The pit lane needs no entry: barriers always stop short of it.
 * `deep` is the opposite: corners with more room than the rest of the lap.
 */
const WALLS: Record<string, { room?: number; walls?: Wall[]; deep?: Wall[] }> = {
  // Public streets between barriers.
  norisring: { room: 2 },
  // City streets: the barriers stand right along the road.
  monaco: { room: 1.5 },
  // On an island, with walls most of the way round.
  montreal: {
    room: 5,
    walls: [
      // The Wall of Champions, outside the way out of the last chicane.
      { from: 4010, to: 4180, side: 'right', room: 1.2 },
    ],
  },
  // Around a lake, with guard rails close to the road except at the corners before and after the pits and at the chicanes.
  // Rails, and the deep run-off, are read by eye off satellite pictures.
  'enna-pergusa': {
    walls: [
      { from: 4640, to: 245, side: 'left', room: 2 },
      { from: 500, to: 620, side: 'left', room: 10 },
      { from: 620, to: 850, side: 'left', room: 7 },
      { from: 1000, to: 1985, side: 'left', room: 3 },
      { from: 1020, to: 1960, side: 'right', room: 5 },
      { from: 2135, to: 2205, side: 'right', room: 6 },
      { from: 2260, to: 4395, side: 'left', room: 3.5 },
      { from: 2325, to: 4365, side: 'right', room: 4.5 },
    ],
    deep: [
      { from: 925, to: 995, side: 'left', room: 20 },
      { from: 2045, to: 2235, side: 'left', room: 20 },
      { from: 2010, to: 2120, side: 'right', room: 18 },
      { from: 2235, to: 2305, side: 'right', room: 18 },
      { from: 4420, to: 4580, side: 'left', room: 20 },
    ],
  },
  // Public roads: concrete walls beside the road over the mountain, a little more room on the long straights.
  'mount-panorama': {
    walls: [
      { from: 330, to: 1200, side: 'both', room: 5 },
      { from: 1600, to: 2740, side: 'both', room: 2.5 },
      // The sand trap outside McPhillamy Park is on the right.
      { from: 2740, to: 2960, side: 'left', room: 2.5 },
      { from: 2960, to: 3780, side: 'both', room: 2.5 },
      { from: 3780, to: 4950, side: 'both', room: 5 },
    ],
  },
  // Public roads between barriers from Tertre Rouge to the Porsche curves, which have walls of their own.
  'le-mans': {
    walls: [
      { from: 2100, to: 11_400, side: 'both', room: 5 },
      { from: 11_400, to: 13_100, side: 'both', room: 7 },
    ],
  },
};

/** [distance, metres] pairs along one side of the lap. */
type Pairs = [s: number, metres: number][];
type Sides = { left: Float32Array; right: Float32Array } | null;

/** What a circuit's file says in `data[field]`, for every metre of the lap. Null where it says nothing. */
function sidesOf(built: WeakMap<Track, Sides>, track: Track, field: 'walls' | 'tarmac'): Sides {
  let sides = built.get(track);
  if (sides === undefined) {
    const given = track.def.data?.[field] as { left: Pairs; right: Pairs } | undefined;
    const everyMetre = (pairs: Pairs) => {
      if (pairs.length < 2) return new Float32Array(Math.ceil(track.paths.main.length) + 1);
      let i = 0;
      return Float32Array.from({ length: Math.ceil(track.paths.main.length) + 1 }, (_, s) => {
        while (i < pairs.length - 2 && pairs[i + 1]![0] < s) i++;
        const [[a, from], [b, to]] = [pairs[i]!, pairs[i + 1]!];
        return from + (to - from) * Math.min(1, Math.max(0, (s - a) / (b - a)));
      });
    };
    sides = given ? { left: everyMetre(given.left), right: everyMetre(given.right) } : null;
    built.set(track, sides);
  }
  return sides;
}

function metresAt(sides: Sides, s: number, side: number): number | null {
  if (!sides) return null;
  const at = side > 0 ? sides.right : sides.left;
  const i = Math.min(at.length - 2, Math.max(0, Math.floor(s)));
  return at[i]! + (at[i + 1]! - at[i]!) * Math.min(1, Math.max(0, s - i));
}

const streets = new WeakMap<Track, Sides>();
/** Street circuits have tarmac from wall to wall. Their files say how far the walls are: `data.walls`. Null at other circuits. */
const streetBeside = (track: Track, s: number, side: number) => metresAt(sidesOf(streets, track, 'walls'), s, side);

const paved = new WeakMap<Track, Sides>();
/** Tarmac run-off outside a corner: `data.tarmac`. Behind it is grass or gravel. */
const tarmacBeside = (track: Track, s: number, side: number) => metresAt(sidesOf(paved, track, 'tarmac'), s, side) ?? 0;

/** Is this a chicane marked out with kerbs on a wider street? */
export const inChicane = (track: Track, s: number): boolean =>
  ((track.def.data?.chicanes ?? []) as [number, number][]).some(([from, to]) => within(s, from, to));

/** The part of a lap that runs on an oval (docs/tracks.md): a wall right along the outside, perhaps a paved apron inside. */
interface Oval {
  outside: 'left' | 'right';
  apron: number;
  runs: [from: number, to: number][];
}
/** The laser survey shows the bank ending about this far past the edge of the road (m). */
const OVAL_WALL = 1;

/** Null where the lap isn't on an oval. */
function ovalAt(track: Track, s: number): Oval | null {
  const oval = track.def.data?.oval as Oval | undefined;
  return oval?.runs.some(([from, to]) => within(s, from, to)) ? oval : null;
}

const within = (s: number, from: number, to: number): boolean => (from <= to ? s >= from && s <= to : s >= from || s <= to);

export const roomBeside: RunoffWidth = (track, s, side) => {
  const street = streetBeside(track, s, side);
  if (street !== null) return street;
  const circuit = WALLS[track.def.id];
  const oval = ovalAt(track, s);
  let room = oval && (oval.outside === 'right') === side > 0 ? OVAL_WALL : (circuit?.room ?? ROOM);
  const here = (wall: Wall) => (wall.side === 'both' || (wall.side === 'right') === side > 0) && within(s, wall.from, wall.to);
  for (const wall of circuit?.deep ?? []) if (here(wall)) room = Math.max(room, wall.room);
  for (const wall of circuit?.walls ?? []) if (here(wall)) room = Math.min(room, wall.room);
  return room;
};

/** Metres of tarmac beside the road: an oval's apron, a street up to its walls, or run-off outside a corner. */
export const apronBeside: RunoffWidth = (track, s, side) => {
  const street = streetBeside(track, s, side);
  if (street !== null) return street;
  const oval = ovalAt(track, s);
  return oval && (oval.outside === 'right') !== side > 0 ? oval.apron : tarmacBeside(track, s, side);
};

/** Grass and dirt: little grip, and clouds of dust. */
export const grass: SurfaceDef = {
  grip: 0.6,
  brake: 6,
  accel: 0.45,
  loose: true,
  label: 'grass',
  dust: true,
  slide: 0.12,
  tightSlide: 1.5,
  mistakes: 1,
  spins: 1.3,
  outsideLoss: 1,
  insidePass: 0,
  spinDrag: 6,
};

export const runoff: RunoffRules = {
  surface: 'grass',
  width: roomBeside,
  paved: apronBeside,
  kerb: 0.6,
  speed: 35,
  mistakes: { share: 0.5, from: 1, to: 6 },
};

export const recovery: RecoveryRules = {
  pause: [1, 2.5],
  turnRate: 0.9,
  turnSpeed: 2.5,
  gap: 2.5,
  waitSpeed: 5,
  maxWait: 8,
  returnSpeed: 12,
};

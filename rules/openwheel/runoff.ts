/**
 * What happens to cars that leave the road: the grass, how far away the barriers are, and how long a
 * spin costs. The race view draws the barriers from `roomBeside` too, so cars hit the ones people see.
 */
import type { RecoveryRules, RunoffRules, RunoffWidth, SurfaceDef } from 'race-manager-3d-engine';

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
 */
const WALLS: Record<string, { room?: number; walls?: Wall[] }> = {
  // Public streets between barriers.
  norisring: { room: 2 },
  // On an island, with walls most of the way round.
  montreal: {
    room: 5,
    walls: [
      // The Wall of Champions, outside the way out of the last chicane.
      { from: 4010, to: 4180, side: 'right', room: 1.2 },
    ],
  },
  // The road course joins the banked oval, which has a wall along the outside.
  daytona: {
    walls: [
      { from: 2520, to: 3780, side: 'right', room: 1.5 },
      { from: 4080, to: 330, side: 'right', room: 1.5 },
    ],
  },
  // The main straight and the oval's first turn, driven the other way round.
  indianapolis: { walls: [{ from: 3300, to: 560, side: 'left', room: 2 }] },
  // Public roads between barriers from Tertre Rouge to the Porsche curves, which have walls of their own.
  'le-mans': {
    walls: [
      { from: 2100, to: 11_400, side: 'both', room: 5 },
      { from: 11_400, to: 13_100, side: 'both', room: 7 },
    ],
  },
};

const within = (s: number, from: number, to: number): boolean => (from <= to ? s >= from && s <= to : s >= from || s <= to);

export const roomBeside: RunoffWidth = (track, s, side) => {
  const circuit = WALLS[track.def.id];
  let room = circuit?.room ?? ROOM;
  for (const wall of circuit?.walls ?? [])
    if ((wall.side === 'both' || (wall.side === 'right') === side > 0) && within(s, wall.from, wall.to))
      room = Math.min(room, wall.room);
  return room;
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

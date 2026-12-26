/** Paint on the tarmac beside the corners of a street circuit: bands between two distances from the road, and words. */
import { barriersOf, roadLift, type Side, type Track } from 'race-manager-3d-engine';
import { apronBeside, runoff } from '../../../../rules/openwheel/runoff';
import type { FlatBuilder, V3 } from './build';
import { strokes } from './burke';

export interface RunOffPaint {
  /** Metres of tarmac between the edge of the road and the barrier. */
  depth: (s: number, side: Side) => number;
  /** Between two distances from the edge of the road, wherever there is that much tarmac and no pit lane. `colour` can change along the lap. */
  band: (from: number, to: number, side: Side, inner: number, outer: (s: number) => number, colour: string | ((s: number) => string)) => void;
  /** A word to be read from the road, its foot `up` metres from the edge. */
  word: (text: string, s: number, side: Side, up: number, high: number, colour: string) => void;
  /** Where a corner is, by its number. */
  where: (turn: number) => number;
  /** The outside of a corner. */
  outside: (s: number) => Side;
}

/** A line painted between two places that `at` finds. */
export function stroke(faces: FlatBuilder, [a0, b0]: readonly [number, number], [a1, b1]: readonly [number, number], half: number, at: (a: number, b: number) => V3, colour: string): void {
  const l = Math.hypot(a1 - a0, b1 - b0) || 1;
  const [na, nb] = [(-(b1 - b0) / l) * half, ((a1 - a0) / l) * half];
  faces.quad(at(a0 + na, b0 + nb), at(a1 + na, b1 + nb), at(a1 - na, b1 - nb), at(a0 - na, b0 - nb), colour);
}

export function runOffPaint(track: Track, paint: FlatBuilder, words: FlatBuilder): RunOffPaint {
  const { main } = track.paths;
  const barriers = barriersOf(track, runoff.width);
  const pit = track.paths.pit!;
  const lift = roadLift('main') + 0.015;
  const at = (s: number, lateral: number, up = 0): V3 => {
    const along = main.wrap(s);
    const [x, z] = main.pointAt(along, lateral);
    return [x, track.heightOn('main', along, x, z) + lift + up, z];
  };
  const turns = (track.def.data as { turns: { number: number; s: number }[] }).turns;
  return {
    depth: (s, side) => {
      const along = main.wrap(s);
      return Math.min(apronBeside(track, along, side), (side > 0 ? barriers.right : barriers.left)[main.indexAt(along)]! - main.halfAt(along));
    },
    band: (from, to, side, inner, outer, colour) => {
      for (let s = from; s < to; s += 3) {
        const [a, b] = [outer(s), outer(s + 3)];
        if (Math.min(a, b) <= inner + 0.2) continue;
        const [h0, h1] = [main.halfAt(main.wrap(s)), main.halfAt(main.wrap(s + 3))];
        const corners = [at(s, side * (h0 + inner)), at(s + 3, side * (h1 + inner)), at(s + 3, side * (h1 + b)), at(s, side * (h0 + a))] as const;
        if (corners.some(([x, , z]) => pit.project(x, z).dist < pit.width / 2 + 0.6)) continue;
        paint.quad(...corners, typeof colour === 'string' ? colour : colour(s));
      }
    },
    word: (text, s, side, up, high, colour) => {
      const half = main.halfAt(main.wrap(s));
      // Read from the road, looking out: to the right is the way the lap goes on the left of the road, and back on its right.
      strokes(text, high, (a, b) => stroke(words, a, b, 0.096 * high, (right, over) => at(s - side * right, side * (half + up + over), 0.02), colour));
    },
    where: (n) => turns.find(({ number }) => number === n)!.s,
    outside: (s) => {
      let bend = 0;
      for (let d = -20; d <= 20; d += 4) bend += main.ks[main.indexAt(main.wrap(s + d))]!;
      return bend > 0 ? -1 : 1;
    },
  };
}

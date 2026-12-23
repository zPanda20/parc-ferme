/** A race plan a player makes before the start: the tyres to start on, and the stops. */
import { LAPS_WITHOUT_STOP, type DryCompound } from './race';
import { hasPitLane, trackDef } from './track';

/** Come in at the end of `lap` for `tyre`. */
export interface PlannedStop {
  lap: number;
  tyre: DryCompound;
}

export interface Strategy {
  start: DryCompound;
  /** In the order they are made. */
  stops: PlannedStop[];
}

export const MAX_STOPS = 5;

/** 'laps': the stops are not in order, or not all between the first lap and the last. */
export type StrategyProblem = 'no-pit-lane' | 'laps' | 'stop-required' | 'too-many-stops';

/** Why a car can't race to this plan, or null if it can. */
export function strategyProblem({ stops }: Strategy, trackId: string, laps: number): StrategyProblem | null {
  if (!hasPitLane(trackDef(trackId))) return stops.length > 0 ? 'no-pit-lane' : null;
  if (stops.length > MAX_STOPS) return 'too-many-stops';
  if (stops.some(({ lap }, i) => lap <= (stops[i - 1]?.lap ?? 0) || lap >= laps)) return 'laps';
  return laps > LAPS_WITHOUT_STOP && stops.length === 0 ? 'stop-required' : null;
}

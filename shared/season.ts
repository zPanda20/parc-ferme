/** A season: races over several circuits, and the points they give. Used by the server, shown by the client. */
import type { CarType } from './carSetup';
import type { CarResult, RaceEntry } from './race';

export const SEASON_RACES = { min: 2, max: 24, default: 8 } as const;

/** The championships that visit every speedway once: in the open-wheel cars, or in stock cars. */
export const CHAMPIONSHIPS = ['speedways', 'stock'] as const;
export type Championship = (typeof CHAMPIONSHIPS)[number];

/** How many races on circuits drawn from all of them, or one of the championships. */
export type SeasonRaces = number | Championship;

/** What a speedway championship suggests: more laps than a tank of fuel lasts (config/ovals.ts), so everyone has to stop. */
export const SPEEDWAY_LAPS = 15;

/** For the first ten home. A car that is out scores nothing, whatever its place. */
export const POINTS: readonly number[] = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

export interface Standing {
  /** Driver or team. */
  id: string;
  name: string;
  /** A driver's team, or the team itself. */
  teamId: string;
  points: number;
  wins: number;
}

export interface Round {
  trackId: string;
  /** The winning driver's name, once it has been raced. */
  winner: string | null;
}

export interface SeasonState {
  /** A championship on the speedways. */
  speedways: boolean;
  /** What every race is in. Stock cars: the Stock Car championship. */
  cars: CarType;
  laps: number;
  rounds: Round[];
  /** How many have been raced, so also the index of the next one. */
  raced: number;
  /** All raced, or ended early by the host. The standings are final. */
  over: boolean;
  /** Leader first. */
  drivers: Standing[];
  teams: Standing[];
}

export interface SeasonRace {
  entries: readonly RaceEntry[];
  results: readonly CarResult[];
}

const scored = (r: CarResult) => r.totalTime !== null;

export function winnerOf({ entries, results }: SeasonRace): string {
  return entries[results[0]!.car]!.name;
}

/**
 * Everyone in `field`, by points. Equal points: more wins first, then more second places and so on,
 * then the order of `field`. `keyOf` says whose points a car's are.
 */
export function standings(
  field: readonly { id: string; name: string; teamId: string }[],
  races: readonly SeasonRace[],
  keyOf: (entry: RaceEntry) => string,
): Standing[] {
  const rows = field.map((f) => ({ ...f, points: 0, places: [] as number[] }));
  const byId = new Map(rows.map((r) => [r.id, r]));
  for (const { entries, results } of races)
    for (const result of results.filter(scored)) {
      const row = byId.get(keyOf(entries[result.car]!));
      if (!row) continue;
      row.points += POINTS[result.position - 1] ?? 0;
      row.places[result.position - 1] = (row.places[result.position - 1] ?? 0) + 1;
    }
  const countBack = (a: number[], b: number[]) => {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const difference = (b[i] ?? 0) - (a[i] ?? 0);
      if (difference !== 0) return difference;
    }
    return 0;
  };
  return rows
    .sort((a, b) => b.points - a.points || countBack(a.places, b.places))
    .map(({ id, name, teamId, points, places }) => ({ id, name, teamId, points, wins: places[0] ?? 0 }));
}

/** Races and their command logs in the database: everything needed to run one again. */
import type { CarResult, RaceCommand, RaceSetup } from '../../../shared/race';
import type { SeasonRace } from '../../../shared/season';
import type { RaceRecord } from '../race/replay';
import type { Database } from './database';

export class RaceStore {
  constructor(private readonly db: Database) {}

  /** Races that were on when the server last stopped can't go on. */
  abandonUnfinished(): void {
    this.db.run(`UPDATE races SET status = 'abandoned' WHERE status = 'running'`);
    this.db.run(`UPDATE rooms SET phase = 'lobby' WHERE phase <> 'lobby'`);
  }

  /** `round` is its index in the season's calendar, or null for a race that doesn't count. */
  begin(raceId: string, seasonId: number, simId: string, setup: RaceSetup, round: number | null = null): void {
    this.db.run(
      `INSERT INTO races (id, season_id, sim, setup, round, status, started_at) VALUES (?, ?, ?, ?, ?, 'running', ?)`,
      raceId,
      seasonId,
      simId,
      JSON.stringify(setup),
      round,
      Date.now(),
    );
  }

  log(raceId: string, playerId: string, { tick, car, ...body }: RaceCommand): void {
    this.db.run(
      'INSERT INTO race_commands (race_id, tick, car, command, player_id) VALUES (?, ?, ?, ?, ?)',
      raceId,
      tick,
      car,
      JSON.stringify(body),
      playerId,
    );
  }

  finish(raceId: string, lastTick: number, results: CarResult[]): void {
    this.db.run(
      `UPDATE races SET status = 'finished', last_tick = ?, results = ? WHERE id = ?`,
      lastTick,
      JSON.stringify(results),
      raceId,
    );
  }

  /** The rounds of a season that have been raced, in order. */
  rounds(seasonId: number): SeasonRace[] {
    return this.db
      .all<{ setup: string; results: string }>(
        `SELECT setup, results FROM races WHERE season_id = ? AND round IS NOT NULL AND status = 'finished' ORDER BY round`,
        seasonId,
      )
      .map(({ setup, results }) => ({
        entries: (JSON.parse(setup) as RaceSetup).entries,
        results: JSON.parse(results) as CarResult[],
      }));
  }

  abandon(raceId: string, lastTick: number): void {
    this.db.run(`UPDATE races SET status = 'abandoned', last_tick = ? WHERE id = ?`, lastTick, raceId);
  }

  /** What a replay needs, with the results if the race finished. */
  load(raceId: string): (RaceRecord & { results: CarResult[] | null }) | null {
    const race = this.db.get<{ sim: string; setup: string; last_tick: number | null; results: string | null }>(
      'SELECT sim, setup, last_tick, results FROM races WHERE id = ?',
      raceId,
    );
    if (!race) return null;
    const commands = this.db.all<{ tick: number; car: number; command: string }>(
      'SELECT tick, car, command FROM race_commands WHERE race_id = ? ORDER BY id',
      raceId,
    );
    return {
      simId: race.sim,
      setup: JSON.parse(race.setup) as RaceSetup,
      commands: commands.map((c) => ({ ...JSON.parse(c.command), tick: c.tick, car: c.car }) as RaceCommand),
      lastTick: race.last_tick ?? 0,
      results: race.results ? (JSON.parse(race.results) as CarResult[]) : null,
    };
  }
}

/** Rooms, players, seats and season data in the database. All SQL about them is here. */
import teamsFile from '../../../data/teams.json';
import { mixedSetups, type CarSetup, type CarType } from '../../../shared/carSetup';
import { averageSkills, paceOf, type Skills, type Trait } from '../../../shared/drivers';
import type { DriverInfo, RoomPhase, TeamInfo } from '../../../shared/protocol';
import type { Role } from '../../../shared/roles';
import type { Database } from './database';

export interface RoomRow {
  id: number;
  code: string;
  phase: RoomPhase;
}

export interface PlayerRow {
  id: string;
  name: string;
  tokenHash: string;
  seatId: string | null;
}

export interface TeamRow extends CarSetup {
  id: string;
  name: string;
  short: string;
  colour1: string;
  colour2: string;
  /** 1 if it is one of the teams that race. */
  racing: 0 | 1;
}

export interface DriverRow {
  /** Their own, for good: it never has a team in it. */
  id: string;
  teamId: string;
  /** Which of the team's cars they drive, from 1. */
  seat: number;
  name: string;
  code: string;
  number: number;
  skills: Skills;
  traits: Trait[];
}

/** As stored. Drivers from before there were skills have none. */
type StoredDriver = Omit<DriverRow, 'skills' | 'traits'> & { pace: number; consistency: number; skills: string | null; traits: string | null };

const driverRow = ({ pace, consistency, skills, traits, ...driver }: StoredDriver): DriverRow => ({
  ...driver,
  skills: skills ? (JSON.parse(skills) as Skills) : averageSkills(pace / 5, consistency / 5),
  traits: traits ? (JSON.parse(traits) as Trait[]) : [],
});

/** What the host chose for a season. */
export interface SeasonPlan {
  laps: number;
  /** A championship on the speedways. Missing in seasons from before there were any. */
  speedways?: boolean;
  /** Left out: open-wheel. */
  cars?: CarType;
  /** A circuit for each round. */
  tracks: string[];
}

export interface SeasonData {
  id: number;
  number: number;
  /** null: no season as such, only separate races. */
  plan: SeasonPlan | null;
  over: boolean;
  teams: TeamRow[];
  drivers: DriverRow[];
}

/** The season with only the teams that race, and their drivers. */
export function racingField(season: SeasonData): SeasonData {
  const teams = season.teams.filter((t) => t.racing);
  const ids = new Set(teams.map((t) => t.id));
  return { ...season, teams, drivers: season.drivers.filter((d) => ids.has(d.teamId)) };
}

export const teamInfo = (t: TeamRow): TeamInfo => ({ id: t.id, name: t.name, short: t.short, colours: [t.colour1, t.colour2], chassis: t.chassis, engine: t.engine });

export const driverInfo = ({ id, teamId, name, number, skills, traits }: DriverRow): DriverInfo => ({ id, teamId, name, number, skills, traits });

/** Gives these teams a random mix of cars, evenly among those that race and among the others. */
export function mixCars<T extends Pick<TeamRow, 'racing'>>(teams: readonly T[], random: () => number): (T & CarSetup)[] {
  const racing = mixedSetups(teams.filter((t) => t.racing).length, random);
  const others = mixedSetups(teams.length - racing.length, random);
  return teams.map((t) => ({ ...t, ...(t.racing ? racing : others).pop()! }));
}

export class RoomStore {
  constructor(private readonly db: Database) {}

  /** A new room with its first season, or null if the code is taken. */
  createRoom(code: string): RoomRow | null {
    return this.db.transaction(() => {
      if (this.findRoom(code)) return null;
      const now = Date.now();
      const { insertId: id } = this.db.run(
        `INSERT INTO rooms (code, phase, created_at) VALUES (?, 'lobby', ?)`,
        code,
        now,
      );
      this.createSeason(id, 1, now);
      return { id, code, phase: 'lobby' };
    });
  }

  private createSeason(roomId: number, number: number, now: number): void {
    const { insertId: season } = this.db.run(
      'INSERT INTO seasons (room_id, number, started_at) VALUES (?, ?, ?)',
      roomId,
      number,
      now,
    );
    const teams = teamsFile.teams.map((t) => ({ ...t, racing: teamsFile.startingTeams.includes(t.id) ? (1 as const) : (0 as const) }));
    mixCars(teams, Math.random).forEach((t, i) =>
      this.db.run(
        'INSERT INTO teams (season_id, id, position, name, short, colour_1, colour_2, racing, chassis, engine) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ...[season, t.id, i, t.name, t.short, t.colours[0]!, t.colours[1]!, t.racing, t.chassis, t.engine],
      ),
    );
    teamsFile.drivers.forEach((d, i) =>
      this.db.run(
        `INSERT INTO drivers (season_id, id, team_id, seat, position, name, code, number, pace, consistency, skills, traits)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ...[season, d.id, d.team, d.seat, i, d.name, d.code, d.number, Math.round(paceOf(d.skills) * 5), d.skills.consistency * 5, JSON.stringify(d.skills), JSON.stringify(d.traits)],
      ),
    );
  }

  findRoom(code: string): RoomRow | undefined {
    return this.db.get<RoomRow>('SELECT id, code, phase FROM rooms WHERE code = ?', code);
  }

  setPhase(roomId: number, phase: RoomPhase): void {
    this.db.run('UPDATE rooms SET phase = ? WHERE id = ?', phase, roomId);
  }

  currentSeason(roomId: number): SeasonData {
    const season = this.db.get<{ id: number; number: number; plan: string | null; ended_at: number | null }>(
      'SELECT id, number, plan, ended_at FROM seasons WHERE room_id = ? ORDER BY number DESC LIMIT 1',
      roomId,
    );
    if (!season) throw new Error(`Room ${roomId} has no season.`);
    return {
      id: season.id,
      number: season.number,
      plan: season.plan === null ? null : (JSON.parse(season.plan) as SeasonPlan),
      over: season.ended_at !== null,
      teams: this.db.all<TeamRow>(
        `SELECT id, name, short, colour_1 AS colour1, colour_2 AS colour2, racing, chassis, engine
         FROM teams WHERE season_id = ? ORDER BY position`,
        season.id,
      ),
      drivers: this.db
        .all<StoredDriver>(
          `SELECT id, team_id AS teamId, seat, name, code, number, pace, consistency, skills, traits
           FROM drivers WHERE season_id = ? ORDER BY position`,
          season.id,
        )
        .map(driverRow),
    };
  }

  /**
   * Starts a season with the teams and drivers as they are now. The one before stays in the database.
   * `players`: the teams with a player as principal keep their cars, and the others get a new mix.
   */
  beginSeason(roomId: number, plan: SeasonPlan, players: ReadonlySet<string> = new Set()): void {
    const { id: old, number } = this.currentSeason(roomId);
    this.db.transaction(() => {
      const { insertId: id } = this.db.run(
        'INSERT INTO seasons (room_id, number, started_at, plan) VALUES (?, ?, ?, ?)',
        ...[roomId, number + 1, Date.now(), JSON.stringify(plan)],
      );
      for (const [table, columns] of [
        ['teams', 'id, position, name, short, colour_1, colour_2, racing, chassis, engine'],
        ['drivers', 'id, team_id, seat, position, name, code, number, pace, consistency, skills, traits'],
      ])
        this.db.run(`INSERT INTO ${table} (season_id, ${columns}) SELECT ?, ${columns} FROM ${table} WHERE season_id = ?`, id, old);
      const { teams } = this.currentSeason(roomId);
      for (const t of mixCars(teams.filter((t) => !players.has(t.id)), Math.random)) this.setCar(id, t.id, t);
    });
  }

  /** The chassis and engine of a team's cars. */
  setCar(seasonId: number, teamId: string, { chassis, engine }: CarSetup): void {
    this.db.run('UPDATE teams SET chassis = ?, engine = ? WHERE season_id = ? AND id = ?', chassis, engine, seasonId, teamId);
  }

  setPlan(seasonId: number, plan: SeasonPlan): void {
    this.db.run('UPDATE seasons SET plan = ? WHERE id = ?', JSON.stringify(plan), seasonId);
  }

  endSeason(seasonId: number): void {
    this.db.run('UPDATE seasons SET ended_at = ? WHERE id = ?', Date.now(), seasonId);
  }

  setRacing(seasonId: number, teamIds: readonly string[]): void {
    this.db.transaction(() => {
      this.db.run('UPDATE teams SET racing = 0 WHERE season_id = ?', seasonId);
      for (const id of teamIds) this.db.run('UPDATE teams SET racing = 1 WHERE season_id = ? AND id = ?', seasonId, id);
    });
  }

  /** In the order they joined. */
  players(roomId: number): PlayerRow[] {
    return this.db.all<PlayerRow>(
      `SELECT p.id, p.name, p.token_hash AS tokenHash, r.seat_id AS seatId
       FROM players p LEFT JOIN roles r ON r.player_id = p.id
       WHERE p.room_id = ? ORDER BY p.joined_at, p.rowid`,
      roomId,
    );
  }

  addPlayer(roomId: number, player: PlayerRow): void {
    this.db.run(
      'INSERT INTO players (id, room_id, name, token_hash, joined_at) VALUES (?, ?, ?, ?, ?)',
      player.id,
      roomId,
      player.name,
      player.tokenHash,
      Date.now(),
    );
  }

  /** Also empties their seat. */
  removePlayer(playerId: string): void {
    this.db.run('DELETE FROM players WHERE id = ?', playerId);
  }

  setSeat(roomId: number, playerId: string, seat: { id: string; role: Role } | null): void {
    this.db.transaction(() => {
      this.db.run('DELETE FROM roles WHERE player_id = ?', playerId);
      if (seat)
        this.db.run(
          'INSERT INTO roles (room_id, seat_id, role, player_id) VALUES (?, ?, ?, ?)',
          roomId,
          seat.id,
          seat.role,
          playerId,
        );
    });
  }
}

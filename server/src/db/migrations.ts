/**
 * The database schema, as a list of steps. Append only: never edit a step that is on main,
 * because databases that already ran it won't run it again.
 */
export const MIGRATIONS: readonly string[] = [
  // 1: rooms, players, seats, and the season world each room plays in.
  `
  CREATE TABLE rooms (
    id INTEGER PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    phase TEXT NOT NULL CHECK (phase IN ('lobby', 'racing', 'results')),
    created_at INTEGER NOT NULL
  ) STRICT;

  CREATE TABLE players (
    id TEXT PRIMARY KEY,
    room_id INTEGER NOT NULL REFERENCES rooms (id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    joined_at INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX players_by_room ON players (room_id);

  -- Which player holds which seat. A seat without a row is AI.
  CREATE TABLE roles (
    room_id INTEGER NOT NULL REFERENCES rooms (id) ON DELETE CASCADE,
    seat_id TEXT NOT NULL,
    role TEXT NOT NULL,
    player_id TEXT NOT NULL UNIQUE REFERENCES players (id) ON DELETE CASCADE,
    PRIMARY KEY (room_id, seat_id)
  ) STRICT;

  CREATE TABLE seasons (
    id INTEGER PRIMARY KEY,
    room_id INTEGER NOT NULL REFERENCES rooms (id) ON DELETE CASCADE,
    number INTEGER NOT NULL,
    started_at INTEGER NOT NULL,
    UNIQUE (room_id, number)
  ) STRICT;

  -- Teams and drivers are copied into each season, so they can change as it is played.
  CREATE TABLE teams (
    season_id INTEGER NOT NULL REFERENCES seasons (id) ON DELETE CASCADE,
    id TEXT NOT NULL,
    position INTEGER NOT NULL,
    name TEXT NOT NULL,
    short TEXT NOT NULL,
    colour_1 TEXT NOT NULL,
    colour_2 TEXT NOT NULL,
    PRIMARY KEY (season_id, id)
  ) STRICT;

  CREATE TABLE drivers (
    season_id INTEGER NOT NULL,
    id TEXT NOT NULL,
    team_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    name TEXT NOT NULL,
    code TEXT NOT NULL,
    number INTEGER NOT NULL,
    pace INTEGER NOT NULL,
    consistency INTEGER NOT NULL,
    PRIMARY KEY (season_id, id),
    FOREIGN KEY (season_id, team_id) REFERENCES teams (season_id, id) ON DELETE CASCADE
  ) STRICT;
  `,
];

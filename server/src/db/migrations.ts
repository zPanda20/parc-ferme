import driverIds from '../../../data/driverIds.json';

/** Old and new driver ids as rows for step 6, so nothing in that file may change or go. */
const DRIVER_IDS = Object.entries(driverIds).map(([old, id]) => `('${old}', '${id}')`).join(', ');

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

  // 2: races and their command logs.
  `
  CREATE TABLE races (
    id TEXT PRIMARY KEY,
    season_id INTEGER NOT NULL REFERENCES seasons (id) ON DELETE CASCADE,
    -- RaceSim.id, RaceSetup and CarResult[] (shared/), the last two as JSON.
    sim TEXT NOT NULL,
    setup TEXT NOT NULL,
    results TEXT,
    status TEXT NOT NULL CHECK (status IN ('running', 'finished', 'abandoned')),
    last_tick INTEGER,
    started_at INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX races_by_season ON races (season_id);

  -- In the order they were given. player_id has no foreign key: the log outlives the player.
  CREATE TABLE race_commands (
    id INTEGER PRIMARY KEY,
    race_id TEXT NOT NULL REFERENCES races (id) ON DELETE CASCADE,
    tick INTEGER NOT NULL,
    car INTEGER NOT NULL,
    command TEXT NOT NULL,
    player_id TEXT NOT NULL
  ) STRICT;
  CREATE INDEX race_commands_by_race ON race_commands (race_id);
  `,

  // 3: a season has more teams than race at once. In rooms from before, they all do.
  `
  ALTER TABLE teams ADD COLUMN racing INTEGER NOT NULL DEFAULT 1 CHECK (racing IN (0, 1));
  `,

  // 4: seasons with a calendar (JSON: SeasonPlan), and which round a race was. Without: just races.
  `
  ALTER TABLE seasons ADD COLUMN plan TEXT;
  ALTER TABLE seasons ADD COLUMN ended_at INTEGER;
  ALTER TABLE races ADD COLUMN round INTEGER;
  `,

  // 5: drivers' skills (JSON: Skills) and traits (JSON: Trait[]), in place of pace and consistency,
  // which stay because rooms from before have nothing else.
  `
  ALTER TABLE drivers ADD COLUMN skills TEXT;
  ALTER TABLE drivers ADD COLUMN traits TEXT;
  `,

  // 6: driver ids without a team in them, also in the seats people hold and in stored races, and
  // which of the team's cars a driver has. Until now a team's drivers were in the order of its cars.
  // json() goes around the subquery: inside it, some versions of SQLite give back a string, not a list.
  `
  CREATE TEMP TABLE new_ids (old TEXT PRIMARY KEY, id TEXT NOT NULL);
  INSERT INTO new_ids VALUES ${DRIVER_IDS};

  ALTER TABLE drivers ADD COLUMN seat INTEGER NOT NULL DEFAULT 1;
  UPDATE drivers SET seat = (
    SELECT count(*) FROM drivers d
    WHERE d.season_id = drivers.season_id AND d.team_id = drivers.team_id AND d.position <= drivers.position
  );
  UPDATE drivers SET id = n.id FROM new_ids n WHERE n.old = drivers.id;
  UPDATE roles SET seat_id = 'driver:' || n.id FROM new_ids n WHERE seat_id = 'driver:' || n.old;
  UPDATE races SET setup = json_set(setup, '$.entries', json((
    SELECT '[' || coalesce(group_concat(
      json_set(e.value, '$.driverId', coalesce(n.id, e.value ->> 'driverId'), '$.seat', coalesce(d.seat, 1)), ',' ORDER BY e.key
    ), '') || ']'
    FROM json_each(races.setup, '$.entries') e
    LEFT JOIN new_ids n ON n.old = e.value ->> 'driverId'
    LEFT JOIN drivers d ON d.season_id = races.season_id AND d.id = coalesce(n.id, e.value ->> 'driverId')
  )));
  DROP TABLE new_ids;
  `,

  // 7: each team's chassis and engine. Teams from before get a random one.
  `
  ALTER TABLE teams ADD COLUMN chassis TEXT NOT NULL DEFAULT 'high-downforce' CHECK (chassis IN ('high-downforce', 'low-downforce'));
  ALTER TABLE teams ADD COLUMN engine TEXT NOT NULL DEFAULT 'v12' CHECK (engine IN ('v10', 'v12'));
  UPDATE teams SET
    chassis = CASE WHEN random() < 0 THEN 'high-downforce' ELSE 'low-downforce' END,
    engine = CASE WHEN random() < 0 THEN 'v10' ELSE 'v12' END;
  `,
];

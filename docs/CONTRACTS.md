# Contracts between lanes

The hand-off points between lanes. Code against these, not against another lane's internals. The types live in `shared/`; this document says how they behave. To change one, write a request (`docs/requests/README.md`).

## 1. The connection

One WebSocket at `/ws`, JSON both ways (`shared/protocol.ts`).

- The server speaks first: `hello` with its `PROTOCOL_VERSION`. If the client's version differs, the client asks for a page reload.
- The server checks every message (`shared/parse.ts`) and answers a bad one with `error: bad-message`. A new client message needs a parser case and a test.
- Clients ignore message types and event types they don't know.
- **The server is in charge.** A client only asks. Nothing changes on screen until the server's answer says so.

## 2. Rooms

`lobby` → `racing` → `results` → `lobby`

| Step | Client sends | Server sends |
|---|---|---|
| Create a room | `createRoom` | `joined`, `room` |
| Join with a code | `joinRoom` | `joined`, `room` (to everyone), and the race if one is on |
| Come back | `rejoin` with the token | same as joining, in the same seat |
| Pick a role | `pickSeat` | `room` |
| Choose the teams that race (host) | `pickTeams` | `room` |
| Start (host) | `startRace` | `raceStart`, `room`, then `snapshot` and `events` |
| The race finishes | | `raceEnd`, `room` (phase `results`) |
| Back to the lobby (host) | `backToLobby` | `room` |
| Leave for good | `leaveRoom` | `left`; `room` to the others |
| Remove someone (host) | `removePlayer` | `left` to them; `room` to the others |

- **Codes** are four characters, without the ones that sound or look alike.
- **Tokens.** `joined` carries a secret token for this place in this room. The server keeps only a hash of it. The client stores it and uses it to rejoin. One token may have several connections open at once.
- **Disconnecting keeps the seat.** The player shows as `connected: false`, the AI covers for them, and nothing waits for them.
- **The host** is the player who joined earliest of those connected. That is the room's creator whenever they are there, and someone else covers when they are not.
- **Names** are unique within a room.
- **Seats** (`shared/roles.ts`): one principal per team, one driver per car, and a few each for sponsors, gamblers, the governing body and WAGs. An empty seat is AI. A player without a seat is a spectator, and there can be any number of them.
- **Teams.** A season has more teams than race: `room.roster` has all of them, `room.teams` the `TEAMS_IN_RACE` (12) that race. Only those have seats. The host changes them in the lobby, always all twelve at once. Whoever sat at a team that drops out becomes a spectator. A new room starts with `startingTeams` from `data/teams.json`.
- Seats can be changed in the lobby and on the results screen, not during a race.

## 3. The race

`shared/race.ts` has the formats and `shared/liveRace.ts` the simulation interface.

- **Ticks.** The simulation runs at `TICK_RATE` (60) ticks a second. Every command, event and snapshot carries a whole-number tick. Seconds are for display only.
- **`RaceSetup`** is all a simulation needs to start. A car is always referred to by its index in `entries`.
- **Deterministic.** The same sim, the same setup and the same command log give exactly the same race. Simulation code uses the seeded random generator only, never `Math.random` or the clock.

### Commands

1. The client sends `command` with its own `ref` number, the car and a `CommandBody`.
2. The server checks that this player may command that car:
   - a driver may command their own car
   - a principal may command either of the team's cars while no connected player is driving it
3. The server stamps the command with the next tick and logs it. It answers `commandResult` with that tick, or with a `reason`.
4. The simulation applies it at the start of the step that produces that tick, in log order.
5. Everyone gets a `command` event with that tick (the race loop sends it, not the simulation), and `F.mode` changes in the first snapshot from that tick on.

Because clients show the race about 1.5 s behind, a player sees their command take effect about 1.5 s after sending it. Show it as pending until then.

Adding a command: a case in `CommandBody` (`shared/race.ts`), one in `parseCommand` (`shared/parse.ts`), and the simulation's response to it.

### Snapshots

- Every `SNAPSHOT_TICKS` (4) ticks, so 15 a second.
- `cars` holds `FRAME_STRIDE` whole numbers per car, in the order of `F`. Always read it with `decodeFrame`.
- Each one is complete. A client can start from any snapshot.
- Joining during a race gives you `raceStart` and then the last couple of seconds of snapshots and events, so the picture starts at once.

### Events

- `{ tick, type, cars, value?, note? }`, sent as they happen.
- Show an event when playback reaches its tick, not when it arrives. The gap is what lets the director cut to a moment before it happens.

### Playback in the client

`client/src/race/playback.ts` does this for the race view, and other screens should show race information at `Playback.tick` too, not as it arrives. It plays 1.5 s behind the newest snapshot, eases by up to 8% to stay there, jumps if it is more than a second off, and never goes backwards. After a reconnect the server repeats the last few seconds, and playback ignores what it already has.

## 4. The database

SQLite, through `server/src/db/database.ts`, the only file that knows that. Everything else uses the store classes next to it (`roomStore.ts`).

- `rooms`, `players`, `roles` (who holds which seat), `seasons`, `teams`, `drivers`, `races`, `race_commands`.
- A race's row and its `race_commands` are all a replay needs: `RaceStore.load()`, then `replay()` (`server/src/race/replay.ts`).
- A race that was on when the server stopped is marked `abandoned`, and its room goes back to the lobby.
- Every room has its own season, with its own copy of the teams and drivers from `data/teams.json`, so a room's world can change as it plays.
- The schema only changes by adding a step to `migrations.ts`. The server brings its database up to date when it starts.

## 5. The simulation

`RaceSim.create(setup)` gives a `LiveRace`; the race loop calls `step(commands)` once per tick. The race loop is the only caller and knows nothing about how the sim works.

- For now it is a small stub. `race-manager-3d-engine` replaces it at v0.1.0, wrapped in the same interface.
- `RaceSim.id` is stored with every race, because a replay needs the sim that ran it.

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
| Pick the track, and what they race with (host) | `pickTrack`, with `cars` or without | `room` with `trackReady: false`, and again when it is ready |
| Set how long the next race is (host) | `pickLaps` | `room` |
| Plan a car's race | `setStrategy` | `strategies`, to that car's team only |
| Choose the team's chassis and engine (principal) | `pickCar` | `room` |
| Choose the weather (host, in a season too) | `pickWeather` | `room` with the forecast for the next race |
| Choose the teams that race (host) | `pickTeams` | `room` |
| Start a season (host) | `startSeason` | `room`, and again when the first circuit is ready |
| Stop the season early (host) | `endSeason` | `room` |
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
- **Cars.** Each team has a `chassis` and an `engine` (`shared/carSetup.ts`) for both its cars, in `TeamInfo` and in every `RaceEntry`, and everybody may see them. Only the team's principal can change them, between races. In a season they are locked from its first race until it is over (`room.carsLocked`). Teams without a player as principal get a random mix, drawn when the room is made and again for every season.
- **Stock cars.** `room.cars` is what everyone races with: `open-wheel`, or on an oval `stock` (`CAR_TYPES`, `mayRace` in `shared/track.ts`). `pickTrack` changes it, and stock cars anywhere else are refused with `ovals-only`. A track that isn't an oval brings the open-wheel cars back. In a season its plan says (`season.cars`). Stock cars are all the same, so a team's chassis and engine don't count, and `raceStart` leaves them out.
- **Drivers.** `room.drivers` has the drivers of those teams with their skills and traits (`shared/drivers.ts`), which everybody may see. A `RaceEntry` has them too. A driver's id never has a team in it. `RaceEntry.seat` says which of the team's cars it is, from 1, and the car's livery goes with that, not with the driver.
- **A season** (`room.season`, `shared/season.ts`) is a calendar of circuits the server draws, raced in order with the same teams. While it is on, the room moves to the next circuit by itself, `startRace` starts that round with the season's laps, and `pickTrack` and `pickTeams` are refused with `season-on`. A round counts once its race has finished: one that is stopped or breaks is raced again. A circuit that can't be prepared is replaced by the test circuit. The last season's standings stay until another starts. With `races: 'speedways'` it is a **speedway championship**: every circuit in `SPEEDWAYS` (`shared/track.ts`) once, in an order the server draws, ending at `SPEEDWAY_FINALE`. A new oval whose id ends in `-oval` joins by itself. With `races: 'stock'` it is the **Stock Car championship**: the same circuits in stock cars. There a circuit that can't be prepared is left out of the calendar, because stock cars can't race on the test circuit.
- **Strategies** (`shared/strategy.ts`): the starting tyres and the stops, for the next race. Whoever may command a car may plan its race. A plan must fit the track and the laps (`strategyProblem`), and is dropped when it no longer does or nobody at the team is a player. **Plans are secret:** they go out in `strategies`, a driver's own to them and both cars' to the principal, and `raceStart` comes without them. The tyres and the next stop of every car can be seen in the race, as before.
- `raceStart.round` is the race's index in the calendar, or null for a race outside a season.
- Seats can be changed in the lobby and on the results screen, not during a race.

## 3. The race

`shared/race.ts` has the formats and `shared/liveRace.ts` the simulation interface. Frames, events and results are the formats of `race-manager-3d-engine`: its `docs/API.md` (in `node_modules/race-manager-3d-engine/`) describes them.

- **Ticks.** The simulation runs at `TICK_RATE` (60) ticks a second. Every command, event and snapshot carries a whole-number tick. Seconds are for display only.
- **`RaceSetup`** is all a simulation needs to start. Its `cars` picks the rules (`rulesFor` in `rules/index.ts`); left out, they are the open-wheel ones. A car is always referred to by its index in `entries`.
- **Deterministic.** The same sim, the same setup and the same command log give exactly the same race. Simulation code uses the seeded random generator only, never `Math.random` or the clock.

### Commands

1. The client sends `command` with its own `ref` number, the car and a `CommandBody`.
2. The server checks that this player may command that car:
   - a driver may command their own car
   - a principal may command either of the team's cars while no connected player is driving it
3. The server stamps the command with the next tick and logs it in the database at once. (The engine's own race record leaves out commands that are still waiting, so we don't use it.) It answers `commandResult` with that tick, or with a `reason`.
4. The simulation applies it at the start of the step that produces that tick, in log order.
5. Everyone gets a `command` event with that tick (the race loop sends it, not the simulation), and the `mode` channel changes in the first snapshot from that tick on.

Because clients show the race about 1.5 s behind, a player sees their command take effect about 1.5 s after sending it. Show it as pending until then.

| Command | Value | What it does |
|---|---|---|
| `mode` | `push`, `balanced`, `save` | Pace against tyre wear |
| `pit` | `soft`, `medium`, `hard`, `intermediate`, `wet` | Come in at the end of this lap for these tyres (the next lap, if it is too late to brake) |
| `pit` | `stay` | Call off the next stop. The crew asks again three laps later |
| `strategy` | the stops still to make, or null | Changes the rest of a car's plan, or leaves it to the crew. There is no `command` event for it: only the team hears, in `strategies` |
| `dive` | `next` | Dive up the inside of the car ahead at the next chance. The order holds for 45 s |
| `dive` | `cancel` | Call that off, unless the dive has begun |

Adding a command: a case in `CommandBody` (`shared/race.ts`), one in `parseCommand` (`shared/parse.ts`), and the `command` hook in `rules/openwheel/`.

### Snapshots

- Every `SNAPSHOT_TICKS` (4) ticks, so 15 a second.
- `cars` holds `info.stride` whole numbers per car: the engine's values in the order of `F`, then the channels our rules add (`info.channels`). Always read it with `decodeFrame`.
- Our channels, read with the engine's `sampleChannel`: `mode`, `damage` (`decodeDamage`), `tyre` (an index into `COMPOUNDS`), `wear` (0 new, 1 worn out, and on from there), `stops`, `plan` (the next stop: `decodePlan`), `later` (how many stops a player has planned after that; -1 when the crew decides), and `dive` (an index into `DIVE_STATES`).
- Each one is complete. A client can start from any snapshot.
- `raceStart` carries `info` (what a client needs to read the snapshots) and `past` (every event so far, and the times the gaps are measured with). Joining during a race gives you that and then the last few seconds of snapshots, so the picture starts at once with the right gaps. Some events come twice then: ignore ticks you already have.

### Events

- `{ t, tick, type, cars, value?, note? }`, sent as they happen. `tick` is when the race knew; `t` is when it happened, in seconds. A pass only counts once it has held, so its `t` is a few seconds before its `tick`.
- Pit stops: `pit-in` (value: the lap), `pit-stop` (value: how long it takes in seconds, note: the new tyres), `pit-out` (value: the place).
- Show an event when playback reaches its tick, not when it arrives. The gap is what lets the director cut to a moment before it happens.

### Weather

`shared/weather.ts`. The server draws the weather of the next race while people are in the lobby, and `room.weather.forecast` says what to expect: `{ lap, rain, water }` for each lap, 0 to 1. During a race a `weather` event (no cars) has a `WeatherReport` as JSON in its `note`: the rain and the water on the road now, and the forecast for this lap and the rest. One comes at the start and then every 3 seconds if anything changed. `RaceSetup.weather`, the plan itself, never leaves the server: `publicSetup` takes it out.

### Damage

`shared/damage.ts` has the parts of a car that can break: the front wing's two halves, the rear wing, and the suspension and tyre at each corner. Left and right are the car's own.

| Level | Wing | Suspension | Tyre |
|---|---|---|---|
| 0 | fine | fine | fine |
| 1 | bent | bent | slow puncture, flat within 20 to 80 s |
| 2 | gone | broken: the car limps to its garage and retires there | flat |

- **On screen:** every frame has the `damage` channel. Read it with `decodeDamage(sampleChannel(view, t, car, DAMAGE_CHANNEL))`.
- **As it happens:** a `damage` event, `cars: [car, who did it?]`, `value` the level and `note` the part. A flat tyre is also the engine's `failure` event with note `puncture`.
- **A `contact` event's `value`** is how fast the cars came together, in m/s, before the blow. Its `note` is where the second car was hit: `rear`, `front` or `side`.
- **In the rules** it is `car.ext.damage`, and only `rules/openwheel/damage.ts` changes it: `breakPart`, `repair`. `repairSeconds` and `damagePace` are there for pit stops. `takeHit` in `contact.ts` turns a blow at any place on a car into damage, from another car or a barrier. A barrier gives way, so it counts as a car hit at half the speed.

### Playback in the client

`client/src/race/playback.ts` does this for the race view, and other screens should show race information at `Playback.time` too, not as it arrives. Read the race from `Playback.buffer` with the engine's `sampleCar`, `sampleChannel` and `standingsAt`. It plays 1.5 s behind the newest snapshot, eases by up to 8% to stay there, jumps if it is more than a second off, and never goes backwards. After a reconnect the server repeats the last few seconds, and playback ignores what it already has. Give `advance` the time that `requestAnimationFrame` passes on, not `performance.now()`, or the cars shake against the camera. Between snapshots it puts cars on a curve.

## 4. The database

SQLite, through `server/src/db/database.ts`, the only file that knows that. Everything else uses the store classes next to it (`roomStore.ts`).

- `rooms`, `players`, `roles` (who holds which seat), `seasons`, `teams`, `drivers`, `races`, `race_commands`.
- A race's row and its `race_commands` are all a replay needs: `RaceStore.load()`, then `replay()` (`server/src/race/replay.ts`).
- A race that was on when the server stopped is marked `abandoned`, and its room goes back to the lobby.
- `seasons.plan` is a season's calendar, and `races.round` says which race was which round. The standings are worked out from the finished rounds, not stored. A room's first row in `seasons` has no plan: it holds the teams for separate races.
- Every room has its own season, with its own copy of the teams and drivers from `data/teams.json`, so a room's world can change as it plays.
- `drivers.skills` and `drivers.traits` are JSON (`shared/drivers.ts`). Drivers in rooms from before there were any get skills from their old `pace` and `consistency`; read them through `RoomStore`.
- `drivers.seat` is which of the team's cars a driver has. Driver ids had their team in them until step 6, which replaced them everywhere with the ones in `data/driverIds.json`. That file must never lose or change a line.
- The schema only changes by adding a step to `migrations.ts`. The server brings its database up to date when it starts.

## 5. The simulation

`RaceSim.create(setup)` gives a `LiveRace`; the race loop calls `step(commands)` once per tick. In a live race the race loop is the only caller, and it knows nothing about how the sim works.

- **Every race has a thread of its own** (`server/src/race/raceThread.ts`), so nothing that goes wrong in one can hold up another room. A race that breaks, or says nothing for 10 seconds, is stopped and its room goes back to the lobby. Anything else that runs a race on the server, such as a replay for the stewards, belongs in a thread too.
- It is `race-manager-3d-engine`, pinned to a tag in `package.json`, wrapped in `server/src/sim/engine.ts`. Our own rules plug into it from `rules/openwheel/`, and for stock cars from `rules/stock/`, which builds on the first. The rules emit `lean` and `slide` events there that no screen shows yet.
- `RaceSim.id` is stored with every race, because a replay needs the sim that ran it. It holds the engine's version and both rules' versions: raise the rules' `version` whenever the same race would come out differently. Changing a track file changes its races too, so give a changed circuit a new id once stored races matter.
- `prepare(trackId, cars)` works out the racing lines. That takes from 3 s (test circuit) to a minute or more (Le Mans), so it runs in a process of its own and the result is kept in `var/lines/` (`server/src/sim/lines.ts`). The file's name depends on the track, the cars, the engine's version and the rules' version, so a change to any of them is worked out again. The server prepares the default track before it opens and the others when a host picks them. `npm run tracks` prepares them all beforehand.

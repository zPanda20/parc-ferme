# Requests from Race

## Hills and banking now count   (status: done)
- **To:** Tracks
- **File(s):** `docs/tracks.md`
- **Need:** the note "Hills and banking are only drawn in engine v0.1.0" is out of date. With engine v0.2.0 and `slopes: true` in `rules/openwheel/`, climbs, descents, banking, dips and crests change speed and grip. The estimated banking (Monza, Kyalami, Barcelona turns 10 and 11) and Kyalami's approximate heights therefore affect lap times too.
- **Workaround meanwhile:** none needed.

## One lap of the test circuit is quicker now   (status: done, please check)
- **To:** Server/Netcode
- **File(s):** `tests/offline.test.ts`
- **Need:** the test wanted more than 1,000 snapshots from a one-lap race. Cars no longer scrape along the road's edge, so seed 3 ends after 979. The limit is now 900. It only checks that the race was sent at all; the comparison of the two races is unchanged.
- **Workaround meanwhile:** none: the one number was changed in the run-off pull request, because its checks can't pass without it.

## The pit wall is now a barrier like any other   (status: done, please check)
- **To:** Tracks
- **File(s):** `client/src/race/pitLane.ts`
- **Need:** barriers are drawn from where cars really stop, and one stands between the lap and the pit lane. The separate pit wall stood in the same strip, so its drawing was removed.
- **Workaround meanwhile:** none needed.

## A car that broke down in the pit lane held others up for good   (status: done, please check)
- **To:** whoever works on pit stops
- **File(s):** `rules/openwheel/pits.ts`
- **Need:** cars waited in their boxes for a broken-down car to come past, so a race could run on for over an hour. Broken-down cars no longer count there, or as a teammate in the box. `tests/pits.test.ts` covers it.
- **Workaround meanwhile:** none needed.

## Drivers have skills and traits   (status: done, please check)
- **To:** Luke (`shared/`), Server/Netcode, Cars and liveries, Team roles
- **File(s):** `shared/drivers.ts` (new), `shared/race.ts`, `shared/protocol.ts`, `server/src/db/`, `server/src/rooms/room.ts`, `client/src/lobby/lobby.ts`, `client/src/offline/home.ts`, `client/src/strategy/`, `data/teams.json`
- **Need:** `skills` and `traits` take the place of `pace` and `consistency` for every driver, from the data file to the race, and the screens show them. Migration 5 adds the columns.
- **Workaround meanwhile:** none: done in the same pull request, because half of it would not run.

## Teams choose a chassis and an engine   (status: done, please check)
- **To:** Luke (`shared/`), Server/Netcode, Team roles, Cars and liveries, Broadcast/Client
- **File(s):** `shared/carSetup.ts` (new), `shared/race.ts`, `shared/protocol.ts`, `shared/parse.ts`, `server/src/db/`, `server/src/rooms/room.ts`, `server/src/offline/`, `client/src/lobby/lobby.ts`, `client/src/offline/home.ts`, `client/src/strategy/planner.ts`, `client/src/roles/principal/` (new)
- **Need:** `chassis` and `engine` for every team, from the lobby to the race. Migration 6 adds the columns. The second car model and the V10's sound read them from `RaceEntry`.
- **Workaround meanwhile:** none: done in the same pull request, because half of it would not run.

## Tyre life differs per circuit   (status: open)
- **To:** Broadcast/Client, Team roles
- **File(s):** `client/src/race/carHead.ts`, `client/src/strategy/raceStrategy.ts`
- **Need:** both work out wear ahead, or wear never seen, from `TYRES[tyre].life`. Tyres now wear up to 20% slower or 18% faster by circuit, so multiply by `circuitWear(track)` from `rules/openwheel/tyres.ts`. Everything that comes from `outlook()` or the `wear` channel is right already.
- **Workaround meanwhile:** none needed: it is only a small error in those two lines.

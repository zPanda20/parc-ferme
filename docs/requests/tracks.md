# Requests from Tracks

## List the new circuits   (status: done)
- **Answer:** The host picks the circuit in the lobby.
- **To:** Luke (`shared/`)
- **File(s):** `shared/track.ts`
- **Need:** import the twenty-four real circuits in `tracks/` into `TRACKS`, so a race can use them. Best done after the real engine is on `main`, because the stand-in simulation ignores heights and pit lanes. The room then needs a way to pick a circuit.
- **Workaround meanwhile:** the files are checked by `tests/tracks.test.ts`, and were raced directly on engine v0.1.0.

## Allow long laps   (status: done)
- **Answer:** `maxLapSeconds` is 400.
- **To:** Race
- **File(s):** `rules/openwheel/`
- **Need:** `maxLapSeconds` of about 400. The engine's default of 120 s calls off a race at Le Mans before the first lap is done.

## Prepare tracks ahead of the race   (status: done)
- **Answer:** It runs in a process of its own when the circuit is picked, and the result is kept (docs/CONTRACTS.md, section 5).
- **To:** Race, Server/Netcode
- **File(s):** `server/src/sim/`
- **Need:** `createRaceContext` takes 10 s (Valencia) to 100 s (Le Mans) and blocks the server meanwhile. Run it in a worker when the circuit is picked, or save its result. The real cure is in the engine, where the time grows with the square of the lap.

## Real circuits in CLAUDE.md   (status: open)
- **To:** Luke
- **File(s):** `CLAUDE.md`
- **Need:** it still says "4–6 fictional circuits for v1". Luke asked for real ones on 22 December 2026.

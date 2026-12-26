# Parc Fermé

A multiplayer motorsport game for friends' game nights. Read `CLAUDE.md` for the game, `docs/OWNERSHIP.md` for who may edit what, and `docs/CONTRACTS.md` for how the parts talk to each other.

## Run it

Needs Node 22.13 or newer.

```sh
npm install
npm run dev        # game server on :8787 and the client on http://localhost:5173
```

Or the way it runs when hosted, with one server for everything:

```sh
npm run build
npm start          # http://localhost:8787
```

To watch a race with nobody else there, use **Watch on your own** on the first screen: pick a circuit for one race, or a number of races for a season with standings. A season can also be a speedway championship: every oval once, ending at Indianapolis. The Stock Car championship is the same in stock cars. The AI drives every car.

| Command | What it does |
|---|---|
| `npm run typecheck` | Types, separately for `shared/`, `server/` and `client/` |
| `npm test` | All tests |
| `npm run tracks` | Prepares every circuit, so nobody waits in the lobby the first time one is picked. Takes a few minutes, once |
| `npm run cameras` | Places the TV cameras again, after a change to a circuit's shape or the scenery. `-- spa` does one |
| `npm run sound -- <folder>` | Writes the engines as WAV files to listen to. See `docs/sound.md` |
| `npm run build` | The client, into `dist/client` |
| `npm run build:pages` | The offline game instead, for GitHub Pages: no server needed. See `docs/offline.md`. The first time takes a few minutes |

`PORT` sets the server's port and `DB_PATH` its database file (default `var/parc-ferme.sqlite`). Delete that file to start afresh. `LINES_DIR` is where prepared circuits are kept (default `var/lines`). `RACE_SPEED=10` runs races ten times as fast, for development.

The race itself is simulated by [race-manager-3d-engine](https://github.com/zPanda20/race-manager-3d-engine), pinned to a tag in `package.json`. To update it, change the tag there and run `npm install`.

## Folders

| Folder | What's in it |
|---|---|
| `client/` | The browser game (Vite, three.js) |
| `server/` | The game server (Node, WebSockets): rooms, the database, the live race loop |
| `shared/` | Types and rules both sides use: the protocol, the race format, the simulation interface. No browser or Node code |
| `rules/` | Our own racing rules, plugged into the engine's simulation |
| `data/`, `tracks/` | Teams, drivers and circuits |
| `tests/` | Tests, one file per subject |

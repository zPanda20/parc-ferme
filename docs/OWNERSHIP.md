# Lanes and ownership

Several Claude Code sessions build this game at the same time. Each session is a **lane**, and each lane owns certain files. **Only edit files your lane owns.** If you need a change in another lane's file, write a request in `docs/requests/<your-lane>.md` (see that folder's README) and carry on with a stub or workaround.

Folders marked *(new)* don't exist yet. The lane creates them.

| Lane | Owns |
|---|---|
| **Foundations** | Everything below until milestone 1 is done, then nothing: its files go to the lanes in this table |
| **Engine** | The `race-manager-3d-engine` repo. Nothing here |
| **Server/Netcode** | `server/` except the folders named below, `client/src/net/`, `client/src/lobby/`, `client/src/main.ts`, `client/index.html`, `scripts/dev.ts` |
| **Race** | `server/src/sim/`, `rules/openwheel/`, `config/drama.json` *(new)*, `scripts/drama.ts` *(new)*, `docs/race.md` *(new)* |
| **Broadcast/Client** | `client/src/race/`, `docs/broadcast.md` |
| **Team roles** | `client/src/strategy/`, `client/src/roles/principal/`, `client/src/roles/driver/`, `server/src/roles/principal/`, `server/src/roles/driver/` *(all new)* |
| **Paddock roles** | `client/src/roles/` and `server/src/roles/` for `sponsor`, `gambler`, `governing`, `wag` and `spectator` *(all new)* |
| **Cars and liveries** | `assets/cars/`, `liveries/` *(new)*, `data/teams.json` |
| **Tracks** | `tracks/`, `docs/tracks.md` *(new)* |
| **Luke** | `CLAUDE.md`, `docs/OWNERSHIP.md`, `docs/CONTRACTS.md`, `shared/`, merging PRs |

## Shared files

- **`shared/`** is the agreed hand-off between lanes, explained in `docs/CONTRACTS.md`. Never change it on your own: write a request. The change goes in as its own small PR, with the document updated in the same PR.
- **Database migrations** (`server/src/db/migrations.ts`) are append-only. A lane that needs a table asks Server/Netcode for it. Never edit a migration that is on `main`.
- **`package.json` / `package-lock.json`**: add a dependency only if you really need it, and say so in the PR. If two PRs change them, the second one updates from `main` and reruns `npm install`.
- **`tests/`**: each lane adds its own files, named after the subject. Don't edit another lane's tests to make your change pass.
- **CSS**: each lane has its own file, imported by its own code. `client/src/style.css` holds the colours and basics, and Server/Netcode owns it.

## Git workflow (every lane)

1. Each session works in **its own copy of the repo**. Never two sessions in one folder.
2. Branch from the latest `main`: `lane/<lane>-<topic>`, e.g. `lane/race-tyres`.
3. Keep PRs small: one feature, mergeable in a day or less.
4. Before opening a PR, update from `main`, then run `npm run typecheck`, `npm test` and `npm run build`. All must pass. CI runs the same.
5. Open the PR into `main` with a short description: what changed, how to see it, and any requests made. Add screenshots of anything visual.
6. Luke merges PRs one at a time. When `main` moves, update your branch before you continue.

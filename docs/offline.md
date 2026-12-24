# The offline game

For trying the game with no server: watch a race, or drive one car against the AI. It is on GitHub Pages, updated by every push to `main` (`.github/workflows/pages.yml`).

![The first screen](screenshots/offline-home.jpg)
![Driving](screenshots/offline-drive.jpg)

- **Open it:** `npm run build:pages` makes it in `dist/client`, for any folder of any website. In development, or on a server, add `?offline=1` to the address.
- **How it works:** `client/src/start.ts` chooses between `main.ts` (online) and `offline/main.ts`. Offline, `offline/localConnection.ts` stands in for the WebSocket. It starts a Web Worker (`server/src/offline/`) that sends the server's own messages (`shared/protocol.ts`), so the race view is the same one.
- **The same race:** the worker runs `hostRace` with `engineSim`, as a race's thread on the server does. The same seed and commands give the same race, and `tests/offline.test.ts` checks it.
- **Racing lines** take from seconds to a minute to work out, so `build:pages` prepares every circuit and the browser downloads the one it needs (about 1 MB). With `?offline=1` on another build they are worked out in the browser, which makes the start slow on long circuits.
- **The player's team** gets the chassis and engine picked on the first screen, and the others a random mix.
- **Left out:** rooms, the other roles, seasons and anything saved.

# Parc Fermé — Multiplayer Motorsport Game (working title; or "Grid & Greed")

Read this first. It records the decisions already made. Ask Luke before changing anything marked **Decided**.

> **Parallel work:** like Luke's RallyX Manager, this is built by several Claude Code sessions at once, each in its own **lane**. Once `docs/OWNERSHIP.md` and `docs/CONTRACTS.md` exist, read them before doing anything. Never edit another lane's files: write a request in `docs/requests/<lane>.md` instead.

## The game in one paragraph

A real-time multiplayer motorsport game for friends' game nights. Everyone plays a **role** in one open-wheel racing world:
- team principals
- drivers
- sponsors
- gamblers
- the governing body
- WAGs
- spectators

Race weekends play **live** on game nights, shown as a TV-style broadcast. Between nights, the off-track roles keep playing **asynchronously**, with push notifications. Drivers don't steer. They race through **modes, pre-set instincts, timed prompts and team radio**. Seasons persist from night to night. The feel is Ultimate Racing 2D 2 (the racing) crossed with Team Principal: A Racing Manager (the management), but multiplayer, with lots of roles interacting.

## Decided

| Topic | Decision |
|---|---|
| Players | **Multiplayer, live nights plus async in between.** A room of friends (aim: 4–12 humans). Any seat a human doesn't fill is run by AI. |
| Roles in v1 | **All roles, light versions:** principals, drivers, sponsors, gamblers, governing body, WAGs, spectators. |
| Series | **One open-wheel series** in v1. Fictional teams, drivers and sponsors. |
| Driving | Drivers don't steer. They use **modes** (push / balanced / save, attack / defend), **instincts** (an autopilot profile set before the race), **timed prompts** during the race (e.g. "gap to car ahead 0.4 s: go for it?") and **radio** with their principal. A missed prompt falls back to the driver's instincts and the AI. |
| Engine | **A shared engine package** that Parc Fermé and RallyX Manager both use (see Architecture). |
| Race view | **Lightweight 3D, broadcast style:** mostly high-angle or top-down, plus a few TV camera angles and an AI director. An onboard camera may come later. Never a car interior. |
| Cars | **Luke's own low-poly open-wheel 3D models**, flat-shaded, game-ready (see Cars). Liveries are images projected onto the car. Race numbers are added at runtime. |
| Notifications | Browser push in three tiers. **Urgent:** only during live sessions. **Soon** and **async:** between nights. |
| UI styles | 3–4 UI looks at release. Each role starts with its own look, and the looks can be unlocked for use in other roles. |
| WAG role | A **paddock dating sim**: dates with AI characters (human players only if they opt in), scored on fame, fortune and power. |
| Platform | **Laptop browser first.** Phones should work for the off-track roles. |

## Architecture (Decided direction)

### Shared engine: `race-manager-3d-engine` (its own repo, used as a package)
- Lives in a separate repo, **`zPanda20/race-manager-3d-engine`**. It's built by extracting and generalising the proven parts of **RallyX Manager** (`zPanda20/RallyX-manager`):
  - the deterministic sim core
  - the track format and centreline maths
  - the timeline and playback reader
  - the camera rig and AI director
  - the livery projection shader and runtime number plates
  - effects
  - the car loader (node-name conventions)
- **Copy, don't move.** RallyX keeps running on its own code until its current lanes settle. Then it switches to the engine in a planned PR.
- Each game installs it as a Git dependency pinned to a tag (`"race-manager-3d-engine": "github:zPanda20/race-manager-3d-engine#v0.x.y"`). Changes go into the engine repo with a version bump, then each game updates its tag on purpose.
- **Game-specific rules are plug-ins, not engine code:**
  - RallyX's joker lap, mixed surfaces and jumps
  - Parc Fermé's pit stops, tyre compounds and wear, fuel/energy, safety car, open-wheel contact
- **Must support live input.** The engine has to be able to simulate **step by step** with commands arriving during the race: `step(state, commands, dt)`. It must still be deterministic: the same seed plus the same **command log** gives the same race. RallyX's "simulate everything, then play it back" becomes one way of using the engine (no commands).

### Parc Fermé game repo: `zPanda20/parc-ferme`
- **Stack:** Vite, TypeScript, three.js (client); Node and TypeScript with WebSockets (server); `race-manager-3d-engine` shared by both.
- **The server is in charge.** It runs the race sim live at a fixed tick and applies the players' commands at exact ticks. It streams compact state snapshots and events to clients. It records the command log, so any race can be replayed exactly.
- **Clients render a little behind live** (a buffer of about 1–2 s). They smooth between snapshots. The director can look ahead within that buffer to cut to a moment just before it happens.
- **Persistence:** one database (SQLite to start; Postgres later if needed). It holds rooms, seasons, teams, drivers, contracts, money, bets, penalties and WAG relationships.
- **Accounts:** simple at first. A room code plus a display name, with a device token to rejoin. No passwords in v1.
- **Hosting:** one small Node server, e.g. on Render like Luke's Driver Draft game. Static client files can be served by the same server or by GitHub Pages.
- **Async jobs:** a scheduler on the server for between-night events: sponsor offers expiring, bets settling, steward hearings, WAG dates, contract windows. It sends the push notifications.

## Race weekend (v1 shape)

- **Practice:** short, optional, and can be simulated quickly. Its only purpose is to set up the car and test instincts.
- **Qualifying:** live. A short single-lap shoot-out where drivers make call-outs.
- **Race:** live, about 15–25 minutes real time.
  - pit stops and tyre strategy
  - weather changes
  - safety car
  - timed prompts and radio between driver and principal
- **After the race:**
  - stewards' decisions (the governing body)
  - bets settle
  - sponsor bonuses
  - paddock news feed
  - WAG fame changes

## Roles (v1 = light versions of all of them)

| Role | Live (race night) | Async (between nights) |
|---|---|---|
| **Team principal** | Strategy calls (pit timing, tyre choice, team orders), radio with drivers | Driver contracts, sponsor deals, car setup and upgrades (light), budget |
| **Driver** | Modes, prompts, radio replies, instincts set before the race | Training focus, media/PR choices, contract talks, rivalries |
| **Sponsor** | Watches their brand's exposure live (time on screen, results) | Offers deals to teams and drivers, buys livery space, bonus clauses |
| **Gambler** | Live odds and in-race bets (a few markets) | Pre-race markets, bankroll, leaderboard |
| **Governing body** | Flags incidents for review, calls the safety car, live penalties | Steward hearings, rule tweaks between events (within limits), fines |
| **WAG** | Paddock moments during the weekend | Paddock dating sim with AI characters (humans only if opted in); fame, fortune and power score |
| **Spectator** | Watches the broadcast, reacts, makes predictions | Follows the news feed and standings |

- Every role must be playable alone with AI filling the rest. A lone tester should still be able to play a full weekend.

## Cars (Decided approach)

- **One shared chassis** (same size, same hitbox, fair racing), with different bodywork per team as the budget allows.
- **The "Made for games" checklist** (the same as Luke's other car projects):
  - nodes `Body`, `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR` (spin on X)
  - metres, +Y up, front faces +Z, origin on the ground under the car's centre
  - plain-named recolourable materials
  - about 2,500–3,500 triangles, flat-shaded, no textures, no UVs
  - a far-distance version of about 700 triangles
- **Liveries:** image projection from a template PNG, using the same system as RallyX (it will live in `race-manager-3d-engine`). Numbers are added at runtime. Sponsors can buy space on liveries.
- **How the models get made:** a spec-driven generator, like Luke's `zPanda20/Low-Poly-Car-Gen`, with open-wheel parts. Or Luke supplies models that meet the checklist. This is a lane of its own.

## Tracks

- Circuits, defined as data in the engine's track format. Open-wheel tracks are longer than rallycross ones (about 3–5 km).
- They need pit lanes, pit boxes and safety-car lines.
- 4–6 fictional circuits for v1.

## Entertainment and fairness

- `npm run drama`, as in RallyX, measures races to tune toward targets:
  - overtakes
  - lead changes
  - strategy swings (undercut/overcut)
  - safety-car impact
  - finishing gaps
- **Fairness:**
  - Human calls must matter, but a disconnected or AFK player falls back to AI. The game never stalls waiting for someone.
  - Gamblers and the governing body can't see hidden information they shouldn't.
  - Any steward decision can be reviewed in the replay.

## Build order (milestones)

0. **Engine extraction** (in the `race-manager-3d-engine` repo):
   - Pull the generic parts out of RallyX.
   - Add step-by-step live simulation with a command log.
   - Write the plug-in interface for game rules.
   - Publish `v0.1.0`.
1. **Foundations** (in `parc-ferme`):
   - client and server skeleton
   - rooms, joining and rejoining
   - the database
   - a single AI-only race on one test circuit, simulated live on the server and watched in the browser through the engine's broadcast
2. **Open-wheel racing:**
   - rules plug-in: pits, tyres, fuel/energy, safety car, contact
   - qualifying and race
   - the drama harness
3. **Principals and drivers live:** modes, instincts, timed prompts, radio, strategy calls, team orders.
4. **Money roles:** sponsors and gamblers, live and async.
5. **Governing body:** incidents, reviews with replay, penalties, the safety car, rule tweaks.
6. **WAGs and spectators:** the paddock dating sim, fame, fortune and power, the news feed, predictions.
7. **Seasons and async:** persistent seasons, the between-nights scheduler, push notifications, contracts.
8. **Look and feel:** the 3–4 UI styles, cars from the car lane, liveries, 4–6 circuits, sound.

**Lanes once milestone 1 is done** (subject to change):
- **Engine** (the `race-manager-3d-engine` repo)
- **Server/Netcode**
- **Race** (the open-wheel rules plug-in and the drama harness)
- **Broadcast/Client** (the race view)
- **Team roles** (principal and driver)
- **Paddock roles** (sponsor, gambler, governing body, WAG, spectator)
- **Cars and liveries**
- **Tracks**

## Open questions (for Luke)

- Final name: Parc Fermé or Grid & Greed.
- The series name, team count (e.g. 10–12 teams of 2) and driver names.
- Race length on game nights, and how many race weekends make a season.
- The 3–4 UI style directions.
- How much real money-style economy (budgets, upgrades) belongs in v1.

# The race view

`client/src/race/` shows a live race about 1.5 s behind the server. The picture comes from `race-manager-3d-engine` (`/director` and `/render` in its `docs/API.md`). What is ours:

| File | What it does |
|---|---|
| `playback.ts` | Fills the engine's `TimelineBuffer` and decides what moment to show |
| `raceView.ts` | The screen: the picture and everything around it |
| `broadcast.ts` | Puts the engine's stage, cars, effects, cameras and director together |
| `directorConfig.ts` | How our TV director differs from the engine's |
| `cars.ts` | Loads the car once and dresses one per driver (`liveries/`) |
| `scenery.ts` | Kerbs, verges, the chequered line and trees |

## Cameras

- **TV** is the director. It favours the player's own cars a little. Click a driver in the tower and it stays with that car, still choosing the cameras. Click again, or "Following…", to let go.
- **Chase**, **Helicopter** and **Above** stay with the picked car, or else the player's own car, or else the leader.
- **Whole circuit** draws the cars six times their size.

`directorConfig.ts` leans towards the helicopter and the view from straight above, and leaves out the roof camera. To add a camera on the car, name it in `mounted` there and in `RigOptions.mounts` in `broadcast.ts`.

Fixed cameras are placed by the engine from the track's shape. A track file can place its own in `cameras`. Anything tall that is added to the scenery has to go into `Scenery.solids`, or a camera may end up behind it.

## Slow laptops

The engine's `AdaptiveResolution` lowers the resolution when pictures take longer than 20 ms on average. The text around the picture stays sharp.

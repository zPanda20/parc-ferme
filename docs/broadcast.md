# The race view

`client/src/race/` shows a live race about 1.5 s behind the server. The picture comes from `race-manager-3d-engine` (`/director` and `/render` in its `docs/API.md`). What is ours:

| File | What it does |
|---|---|
| `playback.ts` | Fills the engine's `TimelineBuffer` and decides what moment to show |
| `raceView.ts` | The screen: the picture and everything around it |
| `broadcast.ts` | Puts the engine's stage, cars, effects, cameras and director together |
| `directorConfig.ts` | How our TV director differs from the engine's |
| `cars.ts` | Loads the car once and dresses one per driver (`liveries/`) |
| `damageText.ts` | What is broken on a car, in words, for the tower and the news |
| `world.ts` | The track, its scenery and its cameras. Built while people are in the lobby |
| `ground.ts` | The ground, fine along the road so that hills stay under it |
| `scenery.ts` | Kerbs, verges, the chequered line and trees |

## Cameras

- **TV** is the director. It favours the player's own cars a little. Click a driver in the tower and it stays with that car, still choosing the cameras. Click again, or "Following…", to let go.
- **Chase**, **Helicopter** and **Above** stay with the picked car, or else the player's own car, or else the leader.
- **Whole circuit** draws the cars and the road bigger, by how long the circuit is.

`directorConfig.ts` leans towards the helicopter and the view from straight above, and leaves out the roof camera. `FRONT_BONUS` there is how much more a fight near the front counts than an equal one further back. To add a camera on the car, name it in `mounted` there and in `RigOptions.mounts` in `broadcast.ts`.

Fixed cameras are placed by the engine from the track's shape. On a long track that takes half a minute, so `npm run cameras` does it beforehand and writes `tracks/cameras/<id>.json`. Run it after changing a track or the scenery. Anything tall that is added to the scenery has to go into `Scenery.solids`, or a camera may end up behind it.

## Slow laptops

The engine's `AdaptiveResolution` lowers the resolution when pictures take longer than 20 ms on average. The text around the picture stays sharp.

## Rain

`weatherLook.ts` changes the sky, light, haze and colours, and makes the road shine and hold puddles. `rain.ts` draws the drops. Both come from RallyX Manager, but here the weather changes during the race: `Broadcast.setWeather` says what it should look like and the picture follows in a few seconds. `SPRAY` in `weatherLook.ts` sets how much spray the cars throw up.

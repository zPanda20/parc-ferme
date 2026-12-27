# The race view

`client/src/race/` shows a live race about 1.5 s behind the server. The picture comes from `race-manager-3d-engine` (`/director` and `/render` in its `docs/API.md`). What is ours:

| File | What it does |
|---|---|
| `playback.ts` | Fills the engine's `TimelineBuffer` and decides what moment to show |
| `raceView.ts` | The screen: the picture and everything around it |
| `broadcast.ts` | Puts the engine's stage, cars, effects, cameras and director together |
| `directorConfig.ts` | How our TV director differs from the engine's |
| `cars.ts` | Loads the car once and dresses one per driver (`liveries/`) |
| `stockCars.ts` | The same for the stock cars, with a light version for when they are far away |
| `display.ts`, `displayChoices.ts`, `display.css` | What is shown around the picture, and the Display menu that switches it |
| `gapRibbon.ts` | The short running order in the hyper-modern look: every car on a line, by gap |
| `gaps.ts` | Works out the ribbon's marks and the nearest car |
| `carHead.ts` | The top of a car's panel: place, the nearest car and tyre life lap by lap |
| `modern.css`, `club.css`, `retro.css`, `glam.css` | Where everything goes in the hyper-modern, old money, retro broadcast and full glam look |
| `captions.ts` | The retro look's captions: the fight in the picture, and the fastest lap |
| `popover.ts` | A button that opens a panel: the Display menu, and the cameras in the looks that have them behind one button |
| `damageText.ts` | What is broken on a car, in words, for the tower and the news |
| `world.ts` | The track, its scenery and its cameras. Built while people are in the lobby |
| `ground.ts` | The ground, fine along the road so that hills stay under it |
| `scenery.ts` | Kerbs, verges, barriers and the chequered line, and puts the trackside around them |
| `trackside/` | What stands around a circuit: see Trackside |

The engines you hear are in `client/src/audio/`: see [sound.md](sound.md). The camera is the microphone.

## Looks

Each role has a look. `client/src/theme/theme.ts` says which role gets which, and `client/src/theme/looks.css` holds each look's colours, type and panels as variables. Principals and drivers have `modern`, sponsors and the governing body `club` (old money), spectators and gamblers `retro` (old Formula 1 broadcasts), WAGs `glam` (full glam). `plain` is for the screens outside a room. To change a look, start with its variables. `--glass-blur` is the part that costs the most to draw: `none` turns the blur off.

The look's class is on the page's `body`, so dialogs have it too. In the lobby (`client/src/lobby/`), `lobby.ts` builds the same parts for every look and a look's own file, such as `modern.css`, places them. The pictures of the cars are in `liveries/pictures/`.

## Team logos

`client/src/teams/teamLogo.ts` makes every team logo, from the files in `liveries/logos/`. Call it with a team's id and set the size with `--logo-size`. On a place painted in the team's own colours, ask for the `badge`, which has a dark square behind it. A look with light panels sets `--logos-on-light` in `looks.css`.

## Showing and hiding

Every look starts with the full order: all 24 cars in one slim column down the left, with their gaps to the leader, their tyres and a spanner by a damaged car (yellow for bent, red for broken). On phones it starts with the short order. `race.css` lays the column out, and a look only sets its type, its panel and `--order-room`, the height the column can't use.

![The full order in the four looks](screenshots/running-order.jpg)

**Full order** switches between the short order and all the cars. **Display** opens a menu for the running order (off, short or full), the player's cars, the track map, the lap and weather, the news and the names on the cars. This works in every look and the browser remembers it. **Hide all** leaves the picture and those buttons. Each choice is a class on the race's element, so a new piece needs a line in `PIECES` in `displayChoices.ts` and one in `display.css`.

## Trackside

Stands with their crowds, start lights, footbridges, big screens, painted tyre walls, team trucks and tents, flags, trees, landmarks, and the hills or city on the horizon. They are pieces of RallyX Manager's tracks (`src/track/` in `zPanda20/RallyX-manager`), copied and adapted to these circuits.

![Trackside](screenshots/trackside.jpg)

- **Change how a circuit looks** in `trackside/looks.ts`: its colours, kerbs, flags, number of stands, footbridge, horizon and landmarks. A circuit without an entry gets a plain look.
- **A street circuit's walls** are `trackside/street.ts`, switched on with `street: true` in `looks.ts`: debris fences in front of the crowd and sponsor boards. The same switch puts suites on the garages and the teams' stands on the pit wall (`pitLane.ts`). The names on the boards are in `trackside/boardNames.ts`.
- **The town around a street circuit** is `trackside/city.ts`, drawn from `tracks/city/<id>.json`. It is plain blocks in a few pale colours, about 27,000 triangles. The windows are painted by the graphics card on what stands near the track, and fade into an even shade far away. Towers cast no shadow: the sun's shadows reach only 90 m from the picture's subject, so theirs would come and go. For another town, add it to `CITIES` in `tracks/source/city.py` and in `city.ts`.
- **Speedways** (Michigan, Milwaukee, Auto Club, Chicagoland, Kansas, Dover, Las Vegas, Bristol, Charlotte, Talladega, Homestead and Pocono) are `trackside/speedway.ts`, with what goes where in `trackside/speedways.ts`. Length, depth and slope of the stands come from the laser surveys: 2017, and for Auto Club and Dover 2013, Chicagoland 2014, Kansas 2018, Las Vegas 2022, Talladega 2020, Homestead 2021 and Pocono 2019. Michigan's blocks round turns 3 and 4 were gone by then: they are placed from an older photo. So are Talladega's chequered seats and its stand on the back straight. Charlotte's stands are from photos too, with a guessed slope; its own pieces and the paint on its ground (`paint`) are in `trackside/charlotte.ts`. The people are one picture on each stand's slope, so tens of thousands of seats cost next to nothing. Campers and cars are copies of three small models. Where they park, and all colours, are our own. `back` sets a stand further back and higher up, as at Kansas and on Las Vegas's banks. `near` and `low` do that from the middle of the road, and may change along the lap: Talladega has one tier above another that way. `lawn` lays mown grass with painted words between the front straight and the pit lane; cars may drive on it. `painted` gives stretches of it other colours, as on Homestead's painted concrete, and `seats` gives one stand its own colour. What only one speedway has is built by its plan's `landmarks`: Homestead's are in `trackside/homestead.ts`, Pocono's in `trackside/pocono.ts`, Dover's in `trackside/dover.ts`, and Bristol's bowl, screens and infield in `trackside/bristol.ts`. `plainOutside` draws what parks outside as plain blocks, for a speedway whose stands hide it from every race camera. For another speedway, add it to `GROUNDS` in `tracks/source/grounds.py` and to `SPEEDWAYS`, take away `plain` if it has that, and give it `towns` in `looks.ts` for the names on the boards.
- **The Charlotte Roval** has the oval's scenery round a lap that leaves the oval. `ovalAround` in `trackside/roval.ts` hands the speedway's builders the same track with the whole oval as its lap. The rest of that file is what only the Roval has. Its plan is `light`: parked cars, campers and trees far from the road are drawn with fewer faces.
- **Where things go** is, on the other circuits, worked out, not measured: stands go at the start and the slowest corners, and only landmarks are placed by hand. It is an impression of each circuit, not a survey.
- **A race at sunset:** give a look an `evening`: the bearing and height of the sun, and the colours of the sky. `trackside/sunset.ts` draws the sky and `broadcast.ts` turns the light and the shadows. Rain clouds cover it. Mount Panorama has one.
- **Mount Panorama's own pieces** are in `trackside/bathurst.ts`: the campsites, the name on the hill, the kangaroos and the windmills. `gums` in its palette turns its trees into gum trees.
- **Real land and sea:** a circuit with a file in `tracks/land/` (Monaco) gets `land.ts` instead of `ground.ts`, and water (`sea.ts`) instead of grass to the horizon. The roof of a tunnel fades while the camera looks down on a car inside it (`seeThroughRoof()` in `broadcast.ts`). `haze` in its look sets how far you can see. Run `npm run cameras` after making the file again.
- **Monaco's town** is `trackside/town.ts`, drawn from `tracks/town/monaco.json` with the blocks and windows of `city.ts`, about 52,000 triangles in all. `landmarks.ts` has the hotel, casino, auditorium and pool, and `boats.ts` three boat models, each drawn many times in one go. What stands over the tunnel fades along with its roof. The helicopter flies 44 m above the road here instead of 24, to look down between the houses (`floorUnderHelicopter()` in `land.ts`).
- **Nothing stands where a car can get to.** `trackside/room.ts` looks for room behind the barriers of every part of the lap and clear of all other roads. `tests/trackside.test.ts` checks every circuit.
- **Cost:** crowds and tyre stacks are drawn as instances, and the rest is joined into one mesh per 400 m square, so that what is out of view isn't drawn. There are no image files.
- **From above:** the whole-circuit view hides the crowds and the horizon. Rain hides the horizon.
- `scripts/cameras.ts` builds the scenery without a browser, so nothing in it may use the DOM. Run `npm run cameras` after moving anything.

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

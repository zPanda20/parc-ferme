# Tracks

The circuits in `tracks/`, in the engine's track format (`docs/API.md`, "Tracks", in `race-manager-3d-engine`). The Tracks lane owns this file.

| File | Layout | Built lap | Official | Height range | Heights from | Banking from |
|---|---|---|---|---|---|---|
| `barcelona` | 14 corners, no final chicane | 4,666 m | 4,657 m | 29.7 m | laser survey, 2 m grid | laser survey; turns 10 and 11 **estimated** |
| `spa` | Grand Prix | 7,006 m | 7,004 m | 102.2 m | laser survey, 0.5 m grid | laser survey |
| `monza` | Grand Prix, without the old oval | 5,794 m | 5,793 m | 12.4 m | F1 car data, 2025 | **estimated** |
| `watkins-glen-long` | with the Boot and the Inner Loop | 5,477 m | 5,472 m | 44.5 m | laser survey, 1 m grid | laser survey |
| `watkins-glen-short` | without the Boot | 3,937 m | 3,943 m | 41.6 m | laser survey, 1 m grid | laser survey |
| `kyalami` | current 16 corners | 4,524 m | 4,522 m | 42.9 m | satellite, 30 m grid: **approximate** | **estimated** |
| `le-mans` | full 24-hour circuit | 13,624 m | 13,626 m | 37.6 m | laser survey, 0.5 m grid | laser survey |
| `valencia` | Ricardo Tormo, 14 corners | 4,004 m | 4,005 m | 19.5 m | laser survey, 0.5 m grid | laser survey |

![Height and banking of every layout](screenshots/tracks.png)

## How far to trust it

**Shape.** Traced from OpenStreetMap and laid over Luke's maps: every numbered corner is where the map has it.

**Heights.** Formula 1 publishes a height range for three of them: 102.2 m at Spa, 29.6 m at Barcelona and 12.8 m at Monza. At Spa and Barcelona the survey and the height data of the F1 cars themselves, which are separate sources, agree to about 15 cm over the lap.

**Banking.** Where it was measured, it is the tilt of the middle 8 m of road. Watkins Glen's published range is 6 to 10 degrees, and the survey finds 5 to 7 there. The numbers are lower partly because the steepest strip is near the edge.

| Circuit | Banking at each corner, degrees (minus: the road falls away to the outside) |
|---|---|
| Barcelona | 1: 2.9, 2: 2.3, 3: 1.5, 4: 2.5, 5: 3.2, 6: 0.9, 7: 2.1, 8: 1.5, 9: 1.8, 10 and 11: estimated, 12: 2.3, 13: 1.9, 14: 1.8 |
| Spa | La Source 3.7, Eau Rouge 2.4, Raidillon 2.5, Kemmel 4.2, Les Combes 2.5, Bruxelles 2.7, Pouhon 2.1, Campus 1.7, Stavelot 2.9, Paul Frère 2.2, Blanchimont 2.1, turn 18 3.8, Chicane 1.3 and 2.5 |
| Watkins Glen | The 90 6.0, Esses 5.2, 4.6 and 4.7, Inner Loop 1.1, Outer Loop 7.3, Chute 5.4, Toe 5.3, Heel 5.0, 9: 1.8, 10: 4.3, 11: 5.4 |
| Le Mans | Dunlop 1.7, Dunlop chicane -0.9, Forêt 5.0, Tertre Rouge 1.8, Antares 3.4, Mulsanne 1.2, Golf 4.2, Indianapolis 6.0, Arnage 1.4, Porsche 1.9, Corvette -1.8, Maison Blanche -1.7 |
| Valencia | 1: 2.4, 2: 3.6, 3: 3.0, 4: 3.5, 5: 3.0, 6: 3.1, 7: 2.3, 8: 1.5, 9: 1.3, 10: 1.3, 11: 1.4, 12: 1.3, 13: 1.4, 14: 2.0 |

**Estimates.**
- *Monza banking:* the only open survey has a 5 m grid, too coarse to see across the road. Corners get up to 2 degrees, about what Spa and Barcelona have.
- *Kyalami heights and banking:* no open survey was found. The satellite data includes trees and buildings, so it was smoothed: the climbs and drops are real, but any one spot may be a few metres out. Banking as at Monza.
- *Barcelona, turns 10 and 11:* rebuilt in 2021, after the survey. Heights there are from the F1 cars and banking is estimated.
- *Road width* is one number for the whole lap (11 or 12 m; the pit lane 9 m), because the engine has one per route.
- *The land* more than about 15 m from the road follows the real hills to within 1 to 2 m on average.

**Left out.** The crown of the public roads at Le Mans (the engine has no crowned roads).

## What the files hold

Beyond the engine's own fields, `data` has:

| Field | |
|---|---|
| `heights`, `banking` | `survey`, `f1`, `satellite` or `estimate` |
| `turns` | `{ number?, name?, s }` in lap order, as on Luke's maps |
| `pitBoxes` | `{ from, spacing, side, count }`: one box per team, by distance along `pit` |
| `safetyCarLines` | distances along the lap where the pit lane leaves and joins |
| `altitude` | metres above sea level at the start line. Heights in the file count from there |

The start line is where the grid starts. At Spa, Barcelona and Monza the real finish line is 100 to 300 m before it, but the engine has a single line. Le Mans has a tighter grid, because the last corner is so close.

## For the race and the server

- **Hills and banking are only drawn in engine v0.1.0.** Cars pitch and roll with the road, but gradient and banking don't change speed or grip.
- **Set `maxLapSeconds` in the rules.** The engine calls a race off after 120 s a lap by default, which is less than a lap of Le Mans.
- **Preparing a track is slow.** `createRaceContext` takes about 10 s for Valencia, 18 s for Monza, 28 s for Spa and 100 s for Le Mans, because the time grows with the square of the length. It blocks the server, so do it ahead of the race and off the main thread until the engine is faster.

## Making or changing a track

```sh
cd tracks/source
pip install -r requirements.txt
python3 build.py spa      # or no name, for all of them
```

`circuits.py` holds each circuit's start line, a few places the lap passes through, its pit lane and its corners. `build.py` downloads the road and the terrain (into `cache/`), traces, measures and writes `tracks/<id>.json`. Don't edit the JSON files by hand.

## Credits (must be shown in the game)

- Track shapes: **© OpenStreetMap contributors**, Open Database License, by way of Protomaps. The shapes in these files stay under that licence.
- Heights, by way of Mapterhorn: Spa, Service public de Wallonie (CC BY 4.0). Barcelona and Valencia, scne.es / CNIG (CC BY 4.0). Le Mans, IGN (Licence Ouverte 2.0). Land around Monza, Regione Lombardia (CC BY 4.0).
- Watkins Glen: U.S. Geological Survey (public domain).
- Kyalami: Copernicus DEM, © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA.
- Road heights at Monza and at Barcelona's turns 10 and 11: TracingInsights-Archive/2025 (Apache 2.0).

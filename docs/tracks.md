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
| `silverstone` | Grand Prix, 18 corners | 5,892 m | 5,891 m | 11.3 m | laser survey, 1 m grid | laser survey |
| `portimao` | 15 corners, with the extra bend at turn 2 | 4,682 m | 4,684 m | 28.7 m | laser survey, 0.5 m grid | laser survey |
| `nurburgring` | Grand Prix, with the Mercedes-Arena | 5,137 m | 5,148 m | 55.8 m | laser survey, 1 m grid | laser survey |
| `hockenheim` | Grand Prix | 4,574 m | 4,574 m | 4.2 m | laser survey, 0.25 to 1 m grid | laser survey |
| `mugello` | 15 corners | 5,247 m | 5,245 m | 42.7 m | laser survey, 1 m grid, 2006-07 | laser survey |
| `red-bull-ring` | Grand Prix, without the motorcycle chicane | 4,310 m | 4,326 m | 63.3 m | laser survey, 1 m grid | laser survey |
| `sachsenring` | 13 corners | 3,657 m | 3,671 m | 35.4 m | laser survey, 1 m grid | laser survey |
| `norisring` | 8 corners | 2,284 m | 2,300 m | 4.3 m | laser survey, 1 m grid | laser survey |

![Height and banking, set 1](screenshots/tracks.png)

![Height and banking, set 2](screenshots/tracks-2.png)

![Height and banking, set 3](screenshots/tracks-3.png)

## How far to trust it

**Shape.** Traced from OpenStreetMap and laid over Luke's maps: every numbered corner is where the map has it.

**Heights.** Formula 1 publishes a height range for three of them: 102.2 m at Spa, 29.6 m at Barcelona and 12.8 m at Monza. At Spa and Barcelona the survey and the height data of the F1 cars themselves, which are separate sources, agree to about 15 cm over the lap.

The same check on the later tracks, against the 2025 cars (2020 for Portimão, the Nürburgring and Mugello):

| Circuit | Survey against F1 cars, median | Largest gap | F1's published height range | Built |
|---|---|---|---|---|
| Silverstone | 0.05 m | 0.3 m | 11.3 m | 11.3 m |
| Portimão | 0.14 m | 0.9 m |  | 28.7 m |
| Nürburgring | 0.15 m | 0.6 m |  | 55.8 m |
| Hockenheim | not checked |  | 4.3 m | 4.2 m |
| Mugello | 0.12 m | 0.8 m |  | 42.7 m |
| Red Bull Ring | 0.11 m | 1.4 m | 63.5 m | 63.3 m |

The largest gaps are mostly on steep climbs and drops, where a 10 m error in a car's place along the lap already makes a metre of height.

**Banking.** Where it was measured, it is the tilt of the middle 8 m of road. Watkins Glen's published range is 6 to 10 degrees, and the survey finds 5 to 7 there. The numbers are lower partly because the steepest strip is near the edge.

| Circuit | Banking at each corner, degrees (minus: the road falls away to the outside) |
|---|---|
| Barcelona | 1: 2.9, 2: 2.3, 3: 1.5, 4: 2.5, 5: 3.2, 6: 0.9, 7: 2.1, 8: 1.5, 9: 1.8, 10 and 11: estimated, 12: 2.3, 13: 1.9, 14: 1.8 |
| Spa | La Source 3.7, Eau Rouge 2.4, Raidillon 2.5, Kemmel 4.2, Les Combes 2.5, Bruxelles 2.7, Pouhon 2.1, Campus 1.7, Stavelot 2.9, Paul Frère 2.2, Blanchimont 2.1, turn 18 3.8, Chicane 1.3 and 2.5 |
| Watkins Glen | The 90 6.0, Esses 5.2, 4.6 and 4.7, Inner Loop 1.1, Outer Loop 7.3, Chute 5.4, Toe 5.3, Heel 5.0, 9: 1.8, 10: 4.3, 11: 5.4 |
| Le Mans | Dunlop 1.7, Dunlop chicane -0.9, Forêt 5.0, Tertre Rouge 1.8, Antares 3.4, Mulsanne 1.2, Golf 4.2, Indianapolis 6.0, Arnage 1.4, Porsche 1.9, Corvette -1.8, Maison Blanche -1.7 |
| Valencia | 1: 2.4, 2: 3.6, 3: 3.0, 4: 3.5, 5: 3.0, 6: 3.1, 7: 2.3, 8: 1.5, 9: 1.3, 10: 1.3, 11: 1.4, 12: 1.3, 13: 1.4, 14: 2.0 |
| Silverstone Circuit | Abbey 1.0, Farm 1.1, Village 1.5, The Loop 1.7, Aintree 0.9, Brooklands 0.3, Luffield 1.7, Woodcote -0.6, Copse -0.5, Maggotts 0.4, 11: -0.4, Becketts -0.1, 13: 0.7, Chapel 1.2, Stowe 0.5, Vale -0.7, Club -0.3, 18: -0.6 |
| Autódromo Internacional do Algarve | Primeira 1.1, 2: 1.5, 3: 1.6, Lagos 1.6, 5: 1.1, Torre Vip 2.3, 7: 2.1, 8: 2.2, Samsung 1.8, Craig Jones 2.8, Portimão 2.1, 12: 2.2, 13: 1.8, Sagres 1.7, Galp 2.6 |
| Nürburgring Grand Prix circuit | Yokohama-S 1.0, 2: 1.5, Mercedes-Arena 1.3, 4: 1.4, 5: 4.5, 6: 4.4, 7: 5.8, Michael-Schumacher-S 2.4, 9: 2.0, 10: 3.3, Warsteiner-Kurve 4.6, ADVAN-Bogen 2.4, NGK-Schikane 1.8, 14: 1.7, 15: 2.3 |
| Hockenheimring | Nordkurve 0.9, 2: 2.4, 3: 1.0, 4: 1.3, Parabolika 1.4, Hairpin 1.4, 7: 1.3, Mercedes 1.3, 9: -0.6, 10: 1.4, Mobil 1: 1.4, Sachs 5.9, 13: 1.7, 14: 1.9, 15: 1.4, Südkurve 1.6 |
| Autodromo Internazionale del Mugello | San Donato 4.0, Luco 1.9, Poggio Secco 2.1, Materassi 1.9, Borgo San Lorenzo 1.2, Casanova 1.4, Savelli 1.5, Arrabbiata 1: 5.3, Arrabbiata 2: 4.4, Scarperia 1.8, Palagio 2.0, Correntaio 5.0, Biondetti 1: 1.8, Biondetti 2: 1.6, Bucine 5.0 |
| Red Bull Ring | Niki Lauda 2.7, 2: -1.2, Remus 3.6, Rauch 2.9, 5: 1.3, 6: 2.0, 7: 2.0, 8: 1.3, Rindt 1.9, 10: 2.8 |
| Sachsenring | Coca-Cola Kurve 1.6, 2: 1.5, Castrol Omega 2.2, 4: 1.4, Sternquell 2.0, 6: 1.8, 7: 1.7, 8: 1.8, 9: 1.4, 10: 1.5, 11: 1.3, Sachsen Kurve 1.5, Queckenberg Kurve 1.3 |
| Norisring | 1: -0.3, Grundig-Kehre -0.1, 3: 1.3, Schöller-S 0.9, 5: -0.4, 6: 1.1, Dutzendteich-Kehre 1.2, 8: -0.4 |

**Estimates.**
- *Monza banking:* the only open survey has a 5 m grid, too coarse to see across the road. Corners get up to 2 degrees, about what Spa and Barcelona have.
- *Kyalami heights and banking:* no open survey was found. The satellite data includes trees and buildings, so it was smoothed: the climbs and drops are real, but any one spot may be a few metres out. Banking as at Monza.
- *Barcelona, turns 10 and 11:* rebuilt in 2021, after the survey. Heights there are from the F1 cars and banking is estimated.
- *Mugello's survey* is from 2006 and 2007, so newer resurfacing doesn't show in the banking. The heights still match the 2020 F1 cars.
- *Short gaps in the survey:* where a ditch or stream runs under the road or a bridge stands beside it, height and tilt are carried straight across (60 m at Hockenheim, 50 m at Norisring).
- *Road width* is one number for the whole lap (11 or 12 m; the pit lane 9 m), because the engine has one per route.
- *The land* more than about 15 m from the road follows the real hills to within 1 to 3 m on average.

**Notes on the layouts.**
- *Portimão:* Luke's map has the lap with the extra bend at turn 2 (4,684 m, the length the FIA lists). Formula 1 cut it out in 2020 and ran 4,653 m.
- *Norisring:* the lap is on public streets that OpenStreetMap doesn't mark as a race track, so it was drawn by hand over the streets and the survey, using the centre line in TUM's racetrack-database (LGPL 3.0) as a guide to where cars run. Luke's map, from 2006, gives 2,170 m and the FIA lists 2,162 m, but the corners are the same as today's 2,300 m lap. The built lap is 16 m (0.7%) short of that.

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

The start line is where the grid starts. At Spa, Barcelona and Monza the real finish line is 100 to 300 m before it, but the engine has a single line. Le Mans and Silverstone have a tighter grid, because the last corner is so close.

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
- Heights, by way of Mapterhorn: Spa, Service public de Wallonie (CC BY 4.0). Barcelona and Valencia, scne.es / CNIG (CC BY 4.0). Le Mans, IGN (Licence Ouverte 2.0). Land around Monza, Regione Lombardia (CC BY 4.0). Silverstone, © Environment Agency (Open Government Licence). Portimão, Direção-Geral do Território (CC BY 4.0). Nürburgring, © GeoBasis-DE / LVermGeoRP 2025 (dl-de/by-2-0). Hockenheim, LGL, www.lgl-bw.de (dl-de/by-2-0). Red Bull Ring, BEV (CC BY 4.0). Sachsenring, GeoSN (dl-de/by-2-0). Norisring, Bayerische Vermessungsverwaltung (CC BY 4.0).
- Watkins Glen: U.S. Geological Survey (public domain).
- Kyalami: Copernicus DEM, © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA.
- Road heights at Monza and at Barcelona's turns 10 and 11: TracingInsights-Archive/2025 (Apache 2.0).
- Mugello: Regione Toscana, laser survey "Mugello - Sieve", 2006-07 (CC BY 4.0).

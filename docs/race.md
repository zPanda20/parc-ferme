# The race rules

The rules are in `rules/openwheel/`, plugged into `race-manager-3d-engine`. The Race lane owns this file. After changing any of them, raise the rules' `version`.

## Chassis and engine

Settings: `config/cars.ts`. Code: `rules/openwheel/carSetup.ts`. The types and the random mix for the AI's teams are in `shared/carSetup.ts`.

![The choice in the lobby](screenshots/car-choice.jpg)

A team's principal chooses both, for both its cars:

| Choice | What it does |
|---|---|
| High downforce | Quicker through corners, most of all fast ones. Lower top speed, and a stronger tow for the cars behind |
| Low downforce | The other way round |
| V10 | Lighter: accelerates harder, and its tyres last longer |
| V12 | Heavier: higher top speed |

- **`npm run cars`** compares the four on every circuit but the ovals: lap times alone on the road, and points from races between equal drivers. Run it after changing the settings, and also after changing tyres or passing. Each car should be the best somewhere and none everywhere.
- **The ovals** are meant to be lopsided: they are nearly all top speed, so low downforce with a V12 wins there. `npm run cars` leaves them out unless you name them.
- A race from before there was a choice has neither, and gets a car in between.

## Drivers

Settings: `config/drivers.ts`. Code: `rules/openwheel/drivers.ts`. The drivers themselves are in `data/teams.json`, and `shared/drivers.ts` has the types.

![A table of the drivers](screenshots/drivers.jpg)

Seven skills from 1 to 20. An average driver has 15, and 12 for aggression. A driver makes no difference on a straight, so a better one gains in the corners:

| Skill | What the driver does with it | Worth, from 15 to 20 |
|---|---|---|
| Cornering | More speed through the middle of slow and medium corners | 0.2 to 0.5 s a lap |
| Braking | Brakes harder and later, and keeps more speed on the way in. Dive bombs make the corner more often | 0.3 to 0.4 s |
| Control | Gets on the power harder on the way out. Spins less when hit or when the tail steps out. In the rain, faster all round the corner | 0.2 s, in the rain 0.5 to 0.9 s |
| Smoothness | More speed through fast bends, and tyres that wear 1% slower per point | 0 to 0.2 s |
| Consistency | Laps that differ less, and fewer mistakes | |
| Composure | Fewer mistakes with a car within 25 m behind: braking too late and running wide. Failed dive bombs end in a spin less often | |
| Aggression | Tries more passes and dives and defends more, and makes more mistakes | |

Up to two traits:

| Trait | Effect |
|---|---|
| Hotlapper, bottlejob | Quicker or slower on the flying lap in qualifying: 2 points on every skill for pace. In the race they are like anyone else |
| Tyre whisperer | Tyres wear 10% slower |
| Overtake artist | Brakes later with a car close ahead, and attacks more |
| Cautious | Leaves more room and makes fewer mistakes under pressure, but attacks less |
| Crash happy | More mistakes under pressure, and also when close behind another car |
| Nervous | Slower and more easily rattled while leading |
| Rainmaster | Faster on a wet road |

- **`npm run skills`** measures what each one is worth a lap. Run it after changing the settings.
- **For other rules:** `car.ext.driver` has the skills and traits. `car.entry.driver.ratings.attack` and `.composure` (0 to 100, 75 is average) and `car.aggr` (60 is average) are for wheel-to-wheel fights, with the traits already in them.
- The strategy page and the crews reckon with how fast each driver wears the tyres.

## Qualifying

Code: `rules/openwheel/qualifying.ts`. One shot: every car drives an out lap and one flying lap, alone on the road, and the flying laps make the grid.

- **They go out** in championship order: this season's, or last season's before the first race. With no season yet, in the order of `data/teams.json`. After a server restart, last season's order is forgotten.
- **Everyone** gets the quickest tyres for the road, new at the start of the out lap. A player's plan for the race doesn't count here.
- **The road** is as wet as at the start of the race, and stays that way, so nobody is lucky with the weather.
- **A mistake** costs what it costs. A car that never finishes its lap starts at the back. Times count to the thousandth, and in a tie the first to set it keeps the place.
- It runs in the race's own thread just before the race, in about 5 to 15 seconds. The lobby shows the race as being prepared. Nobody can watch it yet, and players have no choices in it.
- The time is in `RaceEntry.qualifying`.

## Leaving the road

Settings: `rules/openwheel/runoff.ts`.

![A spin off the road](screenshots/runoff-spin.jpg)
![Into the barrier](screenshots/runoff-barrier.jpg)

- **Grass** beside the lap has little grip and kicks up dust. Half of all mistakes end 1 to 6 m past the road's edge.
- **Barriers** stand 15 m from the road, or nearer where another part of the lap or the pit lane is in the way. The race view draws them from the same numbers, so a car never hits anything that isn't there.
- **Walls close to the road** are listed per circuit in `WALLS`: the Norisring, Montreal (with the Wall of Champions), Daytona's oval, Indianapolis and the public roads of Le Mans. These distances are **estimates**, not measurements.
- **Spins** end at a standstill. The car waits 1 to 2.5 s, turns round, looks for a gap of 2.5 s in the traffic (for 8 s at most) and drives back to the road near where it stopped.

## Passing

Settings: `config/overtaking.ts`. Code: `rules/openwheel/overtaking.ts`.

- **The slipstream** gives a car more speed behind another on a straight, more the faster the car ahead goes. It fades with the gap: half is left 1 second behind, and from there it drops steeply to nothing at 2 seconds.
- **The slingshot:** a car that pulls out of a tow keeps its speed, and only drag slows it down. That is what gets it past where the road is flat out, on the ovals most of all.
- **A dive bomb** is braking later than everyone else to get up the inside. The car never speeds up for it. When it works, the other car gives way. When it doesn't, the car runs wide onto the grass or spins.
- **A player** can order one. The driver goes at the next corner with a car close enough ahead, also where they wouldn't on their own. About a third of ordered dives gain the place.

## Racing side by side

Settings: `config/battles.ts`. Code: `rules/openwheel/battles.ts`. No battle is planned: these are only the manners of a driver with another car beside them.

- **Room:** cars side by side share the road out. Each takes its usual line, squeezed into its own part, right through the bend. Three or more abreast work the same way.
- **The inside** is the shorter way round but the tighter bend, so it gains only a little. Bends to the other side turn that round, and that is what makes a battle last. Who comes out ahead is a matter of pace, tyres, the tow and how well each driver takes that bend.
- **Backing out:** a driver who is mostly behind when the braking starts lifts and tucks in. For the next 15 seconds or so they try to get the place back, on the side the other leaves open.
- **Character:** late brakers have a go from further back, calm drivers vary less from bend to bend, aggressive ones answer for longer and cautious ones leave more room.
- **Dives** by a driver's own choice are not aimed at cars that are already side by side.
- `npm run drama` counts battles by how many bends they last, and how many end without contact.

## Tyres

`tyres.ts` has the tyres and `pits.ts` the stops. The numbers to tune are the constants at the top of each.

| Tyre | Corner speed when new | Lasts, in balanced mode on an average circuit |
|---|---|---|
| Soft (red) | +1.8% | 7 laps |
| Medium (yellow) | the yardstick | 12 laps |
| Hard (white) | −1.8% | 19 laps |

- A tyre loses 6.5% of its corner speed by the time it is worn out, and then goes off quickly. Flat out on a straight, tyres make no difference.
- **Fast bends:** where the lap is flat out, harder and worn tyres scrub off speed (`SCRUB`). That is nearly all they do on the ovals.
- **Exits:** worn tyres put the power down later out of slow corners (`WORN_TRACTION`).

What that comes to, for one car alone with an average driver in balanced mode, dry (median of 9 races, laps with a mistake left out):

| Circuit | Soft to hard, new | Medium, lap 2 to 9 | Soft, lap 2 to 9 | Medium quicker than soft from |
|---|---|---|---|---|
| Silverstone | 1.37 s | +2.08 s | +5.07 s | lap 5 |
| Monza | 1.02 s | +1.27 s | +2.30 s | lap 6 |
| Norisring | 0.46 s | +0.90 s | +1.94 s | lap 5 |
| Indianapolis oval | 0.15 s | +0.22 s | +0.37 s | lap 6 |

- Wear is counted in laps, not kilometres, so a soft means much the same on every circuit.
- **Circuits differ:** where tyres count for more of the lap they wear faster, from 20% slower (ovals, Le Mans) to 18% faster (Sachsenring), see `circuitWear`. Without that the same plan was the best on every circuit. `bestStrategies()` now starts on softs at some and mediums at others in races of 8 and 10 laps. From 12 laps, with the stop, softs are the best start everywhere.
- Push wears them 35% faster and save 30% slower.
- **Intermediate and wet** tyres (green and blue) last 14 and 18 laps on a wet road. On a dry one they overheat and wear three to four times as fast.

## Rain

`shared/weather.ts` has the weather, `weather.ts` what it does to the cars, and `tyres.ts` how much of its grip each tyre keeps (`water` in `TYRES`).

![Heavy rain](screenshots/rain.jpg)
![A road that dries](screenshots/rain-drying.jpg)

- **The host chooses** any weather, dry, showers or rain all race. With any weather a bit over half the races are dry.
- **Water on the road** (0 to 1) follows the rain: soaked in about a minute, dry again about three minutes after it stops.
- **Grip.** Slicks are quickest up to about 0.15, intermediates up to about 0.6, wets above that. Measured at Monza and the Norisring, a lap takes 12% longer on intermediates in moderate water (0.4), 24% longer on wets on a soaked road, and over 50% longer on slicks there. Less grip also means longer braking, more mistakes and spins, and slippery grass (`slip` in `index.ts`).
- **The forecast** gives rain and water lap by lap. How hard it rains is right, but the timing can be up to a quarter off, less and less so as the moment comes nearer. The real plan stays on the server (`publicSetup`).
- **The crew** compares its plan with every other one once a lap, by the forecast, and changes to a better one. How much better differs from crew to crew, so they don't all come in at once. A player's plan only gives way when it is more than 10 s worse, and a player who says to stay out is left alone for three laps.
- The stop in races of 12 laps or more is required in the rain too.
- `npm run drama -- --weather showers` (or `wet`, `any`) counts what happens in the rain.

## Damaged cars

- **A bent car races on.** It is put right at a stop if that pays off in the laps that are left.
- **A broken car limps to the pits**: a broken wing, a flat tyre or broken suspension (`limping.ts`). It goes slower, keeps to the side of the road where the pit lane leaves it, and neither attacks nor defends. The others move over before they reach it, and nobody passes or dives just behind it. On the last lap it limps to the finish instead. A player can tell it to stay out for three laps.
- **Broken suspension can't be repaired.** The car drives to its box, retires there and is pushed into the garage. Where there is no pit lane it stops beside the road.
- **A damaged front wing makes a car understeer**: it drifts wide in bends and now and then runs off. **A damaged rear wing makes it oversteer**: the tail steps out, and sometimes comes round (`handling.ts`).

## Pit stops

- **Races of 12 laps or more need one stop**, on every track with a pit lane (all but the test circuit). Finishing without one costs 60 s.
- A stop takes about 2.3 to 3.2 s, and now and then 3.5 s more. The tyres are changed during a repair: a front wing takes 5 to 7 s in all, a rear wing 9 to 15 s, bent suspension 5 to 7 s (`REPAIR` in `damage.ts`).
- The limit in the pit lane is 80 km/h. Each team has one box, so a second car waits for its teammate.
- **The crew** plans the tyres and the stop before the start, from all the sensible strategies, with some luck so that teams differ. It comes in early for a broken car, for damage that costs more than a stop, or for tyres that won't last. It won't bring both cars in at once unless it has to.
- **A player's plan** (below) says the starting tyres and every stop. The crew follows it exactly, even if both cars come in at once, and only takes over after damage that needs a stop.
- **A player** can also call the car in for the tyres they want, or tells it to stay out. The crew goes on from there, so nobody has to do anything.
- Cars on the lap make room where the pit lane leaves and joins. Next to its box a car passes through others: the engine's cars can't turn as sharply as real ones do there.

## Race strategy

Players plan their race on a page of its own (`client/src/strategy/`), from the lobby, the results of a season's race, or the offline game's first screen. During a race, the Strategy button shows the same chart with the real tyre wear, and the stops still to come can be changed.

![Planning before the race](screenshots/strategy-planner.jpg)
![The same during the race](screenshots/strategy-race.jpg)

- **The chart** has the laps across and tyre life down. Below 0% a tyre goes off quickly. Before the race it assumes balanced driving. During the race it shows the real wear so far, and goes on from there at the rate of the car's present mode (`MODE_WEAR`: pushing wears tyres 35% faster, saving 30% slower). The real rate is within a few percent of the chart's.
- **The weather row** above it has the forecast lap by lap, and below it the water on the road. During the race the laps gone by keep the weather they had. The suggested plans, the pit windows, the wear and the race time all follow the forecast, so they are as wrong as it is.
- **The pit window** of a stop holds the laps that cost at most 1 s more than the best one, with the other stops where they are (`WINDOW_COST` in `pits.ts`).
- **The estimated race time** is the circuit's lap time, what the start and the tyres cost, and for every planned stop the way through the pit lane and the time standing (`stopCost()`). Repairs aren't counted. A car alone on the road finishes within about 3 s of it, start aside. In full races of 12 and 14 laps on five circuits, the middle one of the cars without trouble was 1 to 4 s slower on four of them and 13 s quicker on the fifth. Single cars differ by up to 35 s: traffic, mistakes and the driver count too. On a wet or drying road, with a forecast that comes true, a car alone finished within 16 s on four circuits.
- **The numbers per circuit** are measured: `npm run lap-times` drives a car alone on every circuit and writes `rules/openwheel/lapTimes.json`, with the lap time, the part of it that tyres count for, how much rain slows it (`rain`: fast corners lose the most, so Silverstone far more than Monza), and what the pit lane costs. Run it after a change that makes the cars clearly faster or slower, and for a new circuit or pit lane. On the two ovals a dry lap is flat out all the way, so tyres cost little: many laps are about as good for a stop.
- `outlook()` in `pits.ts` works all of this out, for the page and from any point in a race. `bestStrategies()` gives the plans to start from.
- **Calling the car in** during the race takes the place of its next planned stop. The ones after it stay.

A track says where its pit lane is with the `pit` path, `data.pitBoxes`, and `data.pitLimit` for the speed limit lines (without it, 60 m before the first box to 40 m after the last).

# Tyres and pit stops

The rules are in `rules/openwheel/`: `tyres.ts` for the tyres and `pits.ts` for the stops. The numbers to tune are the constants at the top of each.

## Tyres

| Tyre | Corner speed when new | Lasts, in balanced mode |
|---|---|---|
| Soft (red) | +1.2% | 7 laps |
| Medium (yellow) | the yardstick | 12 laps |
| Hard (white) | −1% | 19 laps |

- A tyre loses 3.5% of its corner speed by the time it is worn out, and then goes off quickly. Flat out on a straight, tyres make no difference.
- Wear is counted in laps, not kilometres, so a soft means the same on every circuit. Push wears them 35% faster and save 30% slower.
- **Intermediate and wet** tyres have names and wall colours (`COMPOUNDS`), but can't be fitted: they need rain. That means weather in the race setup that can change during a race, water on the road that changes the grip of each tyre, a forecast for the crews, and rain in the picture. They then get their numbers in `TYRES`.

## Pit stops

- **Races of 12 laps or more need one stop**, on every track with a pit lane (all but the test circuit). Finishing without one costs 60 s.
- A stop takes about 2.3 to 3.2 s, and now and then 3.5 s more. Damage is repaired as well if that pays off in the laps that are left; `damage.ts` says how long it takes.
- The limit in the pit lane is 80 km/h. Each team has one box, so a second car waits for its teammate.
- **The crew** plans the tyres and the stop before the start, from all the sensible strategies, with some luck so that teams differ. It comes in early for a puncture, for damage that costs more than a stop, or for tyres that won't last. It won't bring both cars in at once unless it has to.
- **A player** calls the car in for the tyres they want, or tells it to stay out. The crew goes on from there, so nobody has to do anything.
- Cars on the lap make room where the pit lane leaves and joins. Next to its box a car passes through others: the engine's cars can't turn as sharply as real ones do there.

A track says where its pit lane is with the `pit` path, `data.pitBoxes`, and `data.pitLimit` for the speed limit lines (without it, 60 m before the first box to 40 m after the last).

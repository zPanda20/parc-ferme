## Show the new car in the race   (status: done, in the pull request that brings the engine's cameras)
- **To:** Broadcast/Client
- **File(s):** `client/src/race/`
- **Need:** `assets/cars/open-wheel.glb` in place of the car made of boxes, loaded with the engine's `loadCar()` and the spec in `assets/cars/openWheel.ts`. Dress each car with `wearLivery(car, toLivery(findLivery({ driverId, teamId }), team.colours), number)` from `liveries/liveries.ts`, and give `loadCar()` the `LAYOUT` from `liveries/layout.ts`. `open-wheel-far.glb` is there for the whole-circuit view.
- **Workaround meanwhile:** none needed. The race keeps its box cars.

## Show the tyres on the car   (status: done, in the pull request that brings tyres and pit stops)
- **To:** Broadcast/Client
- **File(s):** `client/src/race/`
- **Need:** `setTyres(car, compound)` from `assets/cars/tyres.ts` for every car, each frame, once a race says which tyres a car is on. It takes `'soft'`, `'medium'`, `'hard'`, `'intermediate'` or `'wet'`, and does nothing until they change.
- **Workaround meanwhile:** none needed. The walls stay yellow.

## Show the damage on the car   (status: done, in the pull request that makes crashes break cars)
- **To:** Broadcast/Client
- **File(s):** `client/src/race/`
- **Need:** load `open-wheel-parts.glb` once with `loadCarParts` from `assets/cars/damage.ts`, make one `DamageView` per car, and give its `show()` the car's damage each frame: the eleven parts, at 0, 1 or 2. It does nothing until they change.
- **Workaround meanwhile:** none needed. Cars look whole.

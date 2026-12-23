# The open-wheel car

A low-poly single-seater in the style of mid-1990s F1 and IndyCar. Every team uses the same one.

![The car from the front and the back](../../docs/screenshots/car.jpg)

| File | |
|---|---|
| `open-wheel.glb` | The car: about 3,300 triangles, no textures |
| `open-wheel-far.glb` | The same shape for far away: about 700 triangles |
| `openWheel.ts` | What the engine needs to know: team-colour materials, number positions, livery size. How to load it is at the top |
| `tyres.ts` | The tyre wall colours |
| `build/` | The code that draws both. Never edit a `.glb` by hand |

To change the shape, change the numbers in `build/openWheel.ts` and run:

```sh
npx tsx assets/cars/build/main.ts
```

It is 5.0 m long, 2.0 m wide and 1.05 m high, with a wheelbase of 2.92 m. It follows the checklist in `CLAUDE.md`.

## Materials

| Name | On |
|---|---|
| `Paint` | Team colour 1: body, sidepods, rear wing endplates |
| `Paint2` | Team colour 2: nose tip, front wing, airbox and spine, sidepod stripe |
| `TyreMark` | The ring on the tyre wall. `setTyres()` in `tyres.ts` colours it: red soft, yellow medium, white hard, green intermediate, blue wet |
| `Helmet` | The driver's helmet and overalls. The helmet's top band is `Paint2` |
| `Trim`, `Metal`, `Tyre`, `Rim`, `Taillight` | The rest |

Every material on every node is a draw call, so think twice before adding one.

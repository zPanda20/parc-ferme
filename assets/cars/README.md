# The open-wheel cars

A low-poly single-seater in the style of mid-1990s F1 and IndyCar, with two chassis. A team's principal chooses one, and both of the team's cars have it.

![Both cars in the same livery, high downforce on the left](../../docs/screenshots/chassis.jpg)

| | High downforce | Low downforce |
|---|---|---|
| Files | `open-wheel*.glb` | `open-wheel-low*.glb` |
| Rear wing | Tall, two planes deep | Thin, and below the airbox |
| Front wing | Deep, with flaps and tall endplates | Narrow, with one thin flap |
| Sidepods | Full, with bargeboards ahead of them | About 18 cm narrower on each side, and the floor with them. No bargeboards |

The rest is the same: tub, airbox, wheels, length and width. So they race as the same size and wear the same liveries. What is painted on top of the sidepods moves in with them: the model says where its paint comes from (`paintOut` in `build/shapes.ts`).

| File | |
|---|---|
| `open-wheel.glb`, `open-wheel-low.glb` | The cars: about 3,300 triangles, no textures |
| `...-far.glb` | The same shape for far away: about 700 triangles |
| `openWheel.ts` | What the engine needs to know: team-colour materials, number positions, livery size. How to load it is at the top |
| `...-parts.glb` | The same car in pieces, for a damaged one, plus four flat tyres: about 3,000 triangles |
| `damage.ts` | Shows what is broken, by hiding and bending those pieces. The livery stays on them |
| `tyres.ts` | The tyre wall colours |
| `build/` | The code that draws them all. `shapes.ts` has what differs between the two. Never edit a `.glb` by hand |

To change the shape, change the numbers in `build/shapes.ts` (one chassis) or `build/openWheel.ts` (both) and run:

```sh
npx tsx assets/cars/build/main.ts
```

It is 5.0 m long, 2.0 m wide and 1.05 m high (the low downforce car's wing stops at 0.8 m), with a wheelbase of 2.92 m. It follows the checklist in `CLAUDE.md`.

## Materials

| Name | On |
|---|---|
| `Paint` | Team colour 1: body, sidepods, rear wing endplates |
| `Paint2` | Team colour 2: nose tip, front wing, airbox and spine, sidepod stripe |
| `TyreMark` | The ring on the tyre wall. `setTyres()` in `tyres.ts` colours it: red soft, yellow medium, white hard, green intermediate, blue wet |
| `Helmet` | The driver's helmet and overalls. The helmet's top band is `Paint2` |
| `Trim`, `Metal`, `Tyre`, `Rim`, `Taillight` | The rest |

Every material on every node is a draw call, so think twice before adding one.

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

## The stock cars

![All 72 stock cars](../../docs/screenshots/stock-car-liveries.jpg)

Ten makes on one shared body. They are made in Luke's livery garage ([zPanda20/livery-garage](https://github.com/zPanda20/livery-garage)), so change them there, never here. `npm run from-garage -- ../livery-garage` copies everything again: `stock-car/` here, and the paintings, numbers and list in `liveries/stock-car/`.

| File | |
|---|---|
| `stock-car/<make>.glb` | The car: about 6,000 triangles |
| `stock-car/<make>-far.glb` | The same for far away: about 1,200 |
| `stock-car/<make>-badge.png` | The maker's badge, for nose and tail |
| `stock-car/spec.json` | What takes the livery, and where the numbers go |
| `stockCar.ts` | The same for the engine |

- **Triangles:** the near car has more than the 3,500 our cars are meant to have, so `client/src/race/stockCars.ts` only shows it when it is big in the picture, and the far one otherwise. It also joins the parts, so that a field of them takes fewer draw calls than the open-wheel cars.
- **Size:** 5.15 m long and 1.92 m wide. They race as 5.1 by 1.9 m (`STOCK_CAR` in `config/stock.ts`), a few centimetres less.
- **Tyres:** the maker's words on the tyre have the colour of the compound.
- **Damage** doesn't show on them.

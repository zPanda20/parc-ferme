# Liveries

Every car has the same shape. A livery is a 2048 × 1024 PNG painted on a template, and the game projects it onto the car. It works like RallyX Manager's liveries, but the template is this car's, so a RallyX livery won't fit.

## Paint one

1. Open `template/livery-template.png` in any painting app and paint on a new layer above it.
2. Each of the five panels is the car seen from outside. Text the right way round on a panel is the right way round on the car. 190 pixels are one metre on every panel, so stripes can run on from one panel to the next.
3. The key on the template shows which parts take their paint from which panel. The tub and the engine cover take most of theirs from the side panels.
4. The game puts the race number in the red dashed boxes. Don't paint one yourself.
5. Hide the template and save as `<name>.png` at the same size. Transparent parts show the team's two colours, so a livery can be just stickers and stripes.

**Try it** with `npm run liveries`, then drop the PNG on the page. Nothing is saved.

**Add it to the game:** put the PNG in this folder and add it to `liveries.json`:

```json
{ "id": "solvane", "image": "solvane.png", "team": "solvane", "number": { "plate": "white" } }
```

| Field | |
|---|---|
| `id` | A name of its own |
| `image` | The PNG |
| `team` or `driver` | Who wears it, by their id in `data/teams.json`. A driver's own livery comes before the team's |
| `paint`, `paint2` | Optional: other colours than the team's for the transparent parts |
| `number.plate` | `none` (the default: the number straight on the paint), `white`, `black`, `yellow` or a colour such as `#1b2a49` |
| `number.color` | Optional: the colour of the number |

A car without a livery wears its team's two colours.

## In code

- `layout.ts`: where the panels are. **Changing it, or `LIVERY_BOX`, moves every livery already painted.** A test guards it.
- `liveries.ts`: `findLivery()`, `toLivery()` and `wearLivery()`, for the race view.
- `npm run template` draws the template from the car model. Run it after changing the car's shape.
- `npm run test-livery` draws `test-arrows.png`, which shows that every panel lands on the right side and nothing is mirrored.
- The projection itself, a shader, is the engine's.

![The test livery on the car](../docs/screenshots/livery-test.jpg)

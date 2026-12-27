# Team logos

One logo per team, copied from RallyX Manager's `liveries/logos/`, on a transparent background.

| File | Use |
|---|---|
| `<teamId>-on-dark.svg` | On dark panels |
| `<teamId>-on-light.svg` | On white or light panels |

`<teamId>` is the team's `id` in `data/teams.json`. Every team has both files, and a test checks that. Each logo is centred in a square with the same margin, so they line up in a list.

They are traced from small marks on the liveries, so they look clean up to about 150 px. Redraw one before showing it bigger.

Phantom Talon's files are called `phantom-circuit-racing`, the team's name before it joined with Talon from the livery garage. Its id stays, because saved seasons use it.

`stock-car/` has the logos of the stock car teams (`liveries/stock-car/teams.ts`), from RallyX and the livery garage. For four factory teams it is the maker's badge.

Every screen gets them from `teamLogo()` in `client/src/teams/teamLogo.ts`.

![The logos when choosing teams](../../docs/screenshots/logos-teams.jpg)

![The logos in a race](../../docs/screenshots/logos-race.jpg)

# Stock car liveries

72 paintings of 22 teams, from Luke's livery garage. They are painted on the garage's templates, one for each make, so the game's other liveries don't fit these cars.

| File | |
|---|---|
| `paintings/`, `garage/`, `cars.json` | Copied by `npm run from-garage -- ../livery-garage`. Never edit them here |
| `teams.ts` | Which of the game's teams races as which stock car team (`RACES_AS`), and which painting each car wears |

- **Teams:** in a stock car race, each of the game's teams becomes one of the garage's, with its name, logo, colours and race numbers. Drivers, principals and points stay with the game's team. To change who is who, change `RACES_AS`. There are 27 teams for 22, so five share one that has four cars.
- **Which cars:** a team with more than two cars sends two of them, drawn for each single race, or once for a whole championship so that everyone keeps their number.
- **One-offs** (23XI's second liveries) are worn in about half the races.
- **Numbers** are drawn at runtime in each team's own style, by the garage's code in `garage/`. Some digits come from open typefaces: the files say which, and their licence.
- **Logos** are in `../logos/stock-car/`. A new team needs one, for dark and for light backgrounds.

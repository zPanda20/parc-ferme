/** What everybody races with: the open-wheel cars, or on an oval the stock cars. */
export const CAR_TYPES = ['open-wheel', 'stock'] as const;
export type CarType = (typeof CAR_TYPES)[number];

/** What a principal chooses for the team's two open-wheel cars. Everybody may see it. Stock cars are all the same. */

/** More grip in corners but more drag, or the other way round. */
export const CHASSIS = ['high-downforce', 'low-downforce'] as const;
export type Chassis = (typeof CHASSIS)[number];

/** Light, and quick to pick up speed, or heavy with a higher top speed. */
export const ENGINES = ['v10', 'v12'] as const;
export type Engine = (typeof ENGINES)[number];

export interface CarSetup {
  chassis: Chassis;
  engine: Engine;
}

export const CAR_SETUPS: readonly CarSetup[] = CHASSIS.flatMap((chassis) => ENGINES.map((engine) => ({ chassis, engine })));

/** A random mix: all four cars turn up equally often, as near as the number of teams allows. `random` gives 0 to 1. */
export function mixedSetups(teams: number, random: () => number): CarSetup[] {
  const shuffled = <T>(list: readonly T[]) => {
    const left = [...list];
    return list.map(() => left.splice(Math.floor(random() * left.length), 1)[0]!);
  };
  const mix: CarSetup[] = [];
  while (mix.length < teams) mix.push(...shuffled(CAR_SETUPS));
  return shuffled(mix.slice(0, teams));
}

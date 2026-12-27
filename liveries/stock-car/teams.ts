/**
 * Who races as whom in stock cars. The cars wear the paint of the garage's stock car teams, so for such a
 * race each of the game's teams becomes one of those: its drivers, its principal and its points stay.
 */
import { createRng } from '../../shared/rng';
import { STOCK_CARS, type GarageCar, type StockLivery } from './cars';

export interface StockTeam {
  /** `stock-car/` and its name, which is also where its logo is in liveries/logos/. */
  id: string;
  name: string;
  make: GarageCar;
  colours: readonly [string, string];
  /** The painted cars, by race number. The usual livery first, then its one-offs. */
  numbers: StockLivery[][];
}

const slug = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');

function groupBy<T>(list: readonly T[], keyOf: (one: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const one of list) groups.set(keyOf(one), [...(groups.get(keyOf(one)) ?? []), one]);
  return groups;
}

export const STOCK_TEAMS: ReadonlyMap<string, StockTeam> = new Map(
  STOCK_CARS.flatMap((make) =>
    [...groupBy(make.liveries, (l) => l.name)].map(([name, liveries]): [string, StockTeam] => {
      const id = `stock-car/${slug(name)}`;
      const numbers = [...groupBy(liveries, (l) => l.race).values()].map((same) => same.toSorted((a, b) => Number(!!a.oneOff) - Number(!!b.oneOff)));
      return [id, { id, name, make, colours: liveries[0]!.colours, numbers }];
    }),
  ),
);

/**
 * The stock car team of each of the game's teams. There are more of those, so five share one with four cars: `partner` gets
 * the two cars the other hasn't. The twelve that a new room starts with are ten makes and twelve different teams.
 */
export const RACES_AS: Record<string, { team: string; partner?: true }> = {
  // The twelve of a new room.
  'veyra-motorsport': { team: 'hornet-sports' },
  'toxiforge-racing': { team: 'dodge-motorsports' },
  'solvane-motorsport': { team: 'mugen-power' },
  'chromapunk-racing': { team: '23xi-racing' },
  'tideglass-racing': { team: 'hyundai-n-motorsport' },
  'vantor-racing': { team: 'nismo' },
  'paxon-racing': { team: 'cadillac-racing' },
  'halcyon-racing': { team: 'bmw-works-racing' },
  'bluebolt-racing': { team: 'ford-performance-racing' },
  'overvolt-motorsport': { team: 'lexus-racing' },
  'sakura-works-racing': { team: 'raven-shadows' },
  'kavant-works-racing': { team: 'silver-bullet-racing' },
  // The others.
  'ironmile-racing': { team: 'ironmile-racing' },
  'starforge-racing': { team: 'mobil-1-racing' },
  'kingswood-motorsport': { team: 'escuderia-grifo' },
  'prismarc-racing': { team: 'shadow-racing' },
  'nulltrace-motorsport': { team: 'chaparral' },
  'aureline-motorsport': { team: 'copperline-racing' },
  'torque-union-racing': { team: 'mustang-cobra-jet' },
  'insurgent-motorsport': { team: 'toyota-gazoo-racing' },
  'duneforge-rally': { team: 'oakspeed' },
  'outlaw-performance': { team: 'jagermeister-racing' },
  'monarch-works': { team: 'toyota-gazoo-racing', partner: true },
  'phantom-circuit-racing': { team: 'dodge-motorsports', partner: true },
  'jadewing-racing': { team: 'ford-performance-racing', partner: true },
  'imperial-racing': { team: 'cadillac-racing', partner: true },
  'riftline-motorsport': { team: 'hyundai-n-motorsport', partner: true },
};

/** 0 to 1 by the look of it at random, but always the same for the same text. */
const chance = (text: string): number => createRng([...text].reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0, 7))();

/** The stock car team that one of the game's teams races as. A team without a place above gets any of them. */
export const stockTeamOf = (teamId: string): StockTeam =>
  STOCK_TEAMS.get(`stock-car/${RACES_AS[teamId]?.team}`) ?? [...STOCK_TEAMS.values()][Math.floor(chance(teamId) * STOCK_TEAMS.size)]!;

/** How often a one-off is worn in place of the usual livery. */
const ONE_OFFS = { 'now and then': 0.15, often: 0.5 };

/**
 * What a car wears.
 * @param season picks which two of its team's cars race. The same for every race of a championship, so that everyone keeps their number
 * @param race decides about the one-offs, afresh for every race
 */
export function stockLivery({ teamId, seat }: { teamId: string; seat: number }, season: string | number, race: number): StockLivery {
  const team = stockTeamOf(teamId);
  const { numbers } = team;
  const pairs = Math.ceil(numbers.length / 2);
  const pair = (Math.floor(chance(`${team.id} ${season}`) * pairs) + (RACES_AS[teamId]?.partner ? 1 : 0)) % pairs;
  // A team with three numbers starts again at the first.
  const [usual, ...oneOffs] = numbers[(pair * 2 + seat - 1) % numbers.length]!;
  const luck = chance(`${usual!.id} ${race}`);
  return oneOffs.find((l) => luck < ONE_OFFS[l.oneOff!]) ?? usual!;
}

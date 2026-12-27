import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import file from '../data/teams.json';
import { STOCK_TEAMS } from '../liveries/stock-car/teams';

it('every team has its logo, for dark and for light backgrounds', () => {
  const wanted = [...file.teams.map(({ id }) => id), ...STOCK_TEAMS.keys()].flatMap((id) => [`${id}-on-dark`, `${id}-on-light`]);
  const there = (name: string) => ['svg', 'webp', 'png'].some((type) => existsSync(new URL(`../liveries/logos/${name}.${type}`, import.meta.url)));
  expect(wanted.filter((name) => !there(name))).toEqual([]);
});

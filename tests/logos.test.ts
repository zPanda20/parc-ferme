import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import file from '../data/teams.json';

it('every team has its logo, for dark and for light backgrounds', () => {
  const wanted = file.teams.flatMap(({ id }) => [`${id}-on-dark.svg`, `${id}-on-light.svg`]);
  expect(wanted.filter((name) => !existsSync(new URL(`../liveries/logos/${name}`, import.meta.url)))).toEqual([]);
});

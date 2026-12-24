import { existsSync } from 'node:fs';
import { expect, test } from 'vitest';
import { garage } from '../liveries/build/garage';
import { LIVERIES } from '../liveries/liveries';

test('the livery garage gets every car and every livery that has a team, with files that exist', () => {
  const file = (path: string) => existsSync(new URL(`../${path}`, import.meta.url));
  expect(garage.cars.map((c) => c.file).filter((f) => !file(f))).toEqual([]);
  expect(garage.liveries.map((l) => l.id)).toEqual(LIVERIES.filter((l) => l.team && l.image).map((l) => l.id));
  expect(garage.liveries.filter((l) => !file(l.image) || !l.number.value)).toEqual([]);
});

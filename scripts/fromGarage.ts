/**
 * Copies the stock cars and their liveries out of Luke's livery garage (zPanda20/livery-garage), where they are made.
 * Run it again when something changed there, after `npm install` in the garage:
 *
 *   npm run from-garage -- ../livery-garage
 *
 * A team that is new there also needs a logo (liveries/logos/stock-car/) and a place in liveries/stock-car/teams.ts: `npm test` says so.
 */
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { GarageCar } from '../liveries/stock-car/cars';

const [folder] = process.argv.slice(2);
if (!folder) throw new Error('Say where the garage is: npm run from-garage -- ../livery-garage');
const garage = resolve(folder);
const here = resolve(import.meta.dirname, '..');

const { STOCK } = (await import(pathToFileURL(join(garage, 'src/stockCar.ts')).href)) as {
  STOCK: (GarageCar & { spec: { livery: unknown; plates: unknown; lamps: unknown } })[];
};

/** An empty folder for these files, so that nothing stays that is gone from the garage. */
function fresh(path: string): string {
  const to = join(here, path);
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  return to;
}

const models = fresh('assets/cars/stock-car');
const paintings = fresh('liveries/stock-car/paintings');
for (const { id, liveries } of STOCK) {
  for (const file of [`${id}.glb`, `${id}-far.glb`]) copyFileSync(join(garage, 'assets/stock-car', file), join(models, file));
  copyFileSync(join(garage, 'assets/stock-car/badges', `${id}.png`), join(models, `${id}-badge.png`));
  for (const livery of liveries) copyFileSync(join(garage, 'liveries/stock-car', `${livery.id}.webp`), join(paintings, `${livery.id}.webp`));
}

// The numbers and the paint of the wheels are drawn by the garage's own code. It is checked there, with other settings than ours.
const code = fresh('liveries/stock-car/garage');
for (const file of readdirSync(join(garage, 'src')).filter((name) => /^(bigNumbers|stockWheel|\w+Digits)\.ts$/.test(name)))
  writeFileSync(join(code, file), `// @ts-nocheck Copied from the livery garage (src/${file}) by scripts/fromGarage.ts. Change it there, not here.\n${readFileSync(join(garage, 'src', file), 'utf8')}`);

const cars = STOCK.map(({ id, name, badge, liveries }): GarageCar => ({ id, name, badge, liveries }));
writeFileSync(join(here, 'liveries/stock-car/cars.json'), `[\n${cars.map(({ liveries, ...car }) => `  ${JSON.stringify(car).slice(0, -1)},"liveries":[\n${liveries.map((l) => `    ${JSON.stringify(l)}`).join(',\n')}\n  ]}`).join(',\n')}\n]\n`);
const { livery, plates, lamps } = STOCK[0]!.spec;
writeFileSync(join(here, 'assets/cars/stock-car/spec.json'), `${JSON.stringify({ livery, plates, lamps })}\n`);
console.log(`${STOCK.length} cars and ${cars.flatMap((c) => c.liveries).length} liveries copied`);

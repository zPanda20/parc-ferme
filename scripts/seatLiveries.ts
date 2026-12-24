/**
 * `npx tsx scripts/seatLiveries.ts`: gives every driver an id without a team in it, and ties
 * liveries to a team's seat instead of a driver. It edits the text of the files, so nothing else in
 * them moves, and does nothing to what is converted already: run it again on a branch that still
 * adds drivers or liveries the old way.
 *
 *   data/teams.json         "id": "<team>-2"      ->  "id": "<name>", and "seat": 2
 *   liveries/liveries.json  "driver": "<team>-2"  ->  "seat": 2
 *   data/driverIds.json     every old id with its new one, for seasons saved before
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

interface Driver {
  id: string;
  team: string;
  seat?: number;
  name: string;
}

const at = (path: string) => new URL(`../${path}`, import.meta.url);
const TEAMS = at('data/teams.json');
const LIVERIES = at('liveries/liveries.json');
const IDS = at('data/driverIds.json');

const idFor = (name: string) =>
  name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const newIds: Record<string, string> = existsSync(IDS) ? (JSON.parse(readFileSync(IDS, 'utf8')) as Record<string, string>) : {};
let teamsText = readFileSync(TEAMS, 'utf8');
const { drivers, teams } = JSON.parse(teamsText) as { drivers: Driver[]; teams: { id: string }[] };
const taken = new Set(drivers.filter((d) => d.seat).map((d) => d.id));
const seats = new Map<string, number>();
const inTeam = new Map<string, number>();
let converted = 0;

for (const { id: old, team, seat, name } of drivers) {
  const position = (inTeam.get(team) ?? 0) + 1;
  inTeam.set(team, position);
  if (seat) {
    seats.set(old, seat);
    continue;
  }
  const id = idFor(name);
  if (taken.has(id)) throw new Error(`Two drivers would be called "${id}".`);
  if (teams.some((t) => id.includes(t.id))) throw new Error(`"${id}" has a team in it.`);
  const before = `"id": "${old}", "team": "${team}"`;
  if (teamsText.split(before).length !== 2) throw new Error(`Expected ${before} exactly once in data/teams.json.`);
  teamsText = teamsText.replace(before, `"id": "${id}", "team": "${team}", "seat": ${position}`);
  taken.add(id);
  newIds[old] = id;
  seats.set(id, position);
  converted++;
}

let moved = 0;
const liveriesText = readFileSync(LIVERIES, 'utf8').replace(/"driver": "([^"]+)"/g, (_, driver: string) => {
  const seat = seats.get(newIds[driver] ?? driver);
  if (!seat) throw new Error(`A livery belongs to "${driver}", who isn't in data/teams.json.`);
  moved++;
  return `"seat": ${seat}`;
});

writeFileSync(TEAMS, teamsText);
writeFileSync(LIVERIES, liveriesText);
writeFileSync(IDS, `${JSON.stringify(newIds, null, 2)}\n`);
console.log(`${converted} drivers have a new id, ${moved} liveries are tied to a seat.`);

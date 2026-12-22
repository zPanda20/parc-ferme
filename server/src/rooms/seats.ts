import teamsFile from '../../../data/teams.json';
import type { Seat } from '../../../shared/roles';
import type { SeasonData } from '../db/roomStore';

const GAMBLERS = 4;
const WAGS = 6;

/** Every seat for these teams and the paddock, all empty. Seats of the same team come together. */
export function seatsFor(season: SeasonData): Seat[] {
  const seats: Seat[] = [];
  for (const team of season.teams) {
    seats.push({ id: `principal:${team.id}`, role: 'principal', label: team.name, teamId: team.id, playerId: null });
    for (const d of season.drivers.filter((d) => d.teamId === team.id))
      seats.push({
        id: `driver:${d.id}`,
        role: 'driver',
        label: d.name,
        teamId: team.id,
        driverId: d.id,
        playerId: null,
      });
  }
  teamsFile.sponsors.forEach((label, i) =>
    seats.push({ id: `sponsor:${i + 1}`, role: 'sponsor', label, playerId: null }),
  );
  seats.push({ id: 'governing:1', role: 'governing', label: 'Race director', playerId: null });
  for (let i = 1; i <= GAMBLERS; i++)
    seats.push({ id: `gambler:${i}`, role: 'gambler', label: `Gambler ${i}`, playerId: null });
  for (let i = 1; i <= WAGS; i++) seats.push({ id: `wag:${i}`, role: 'wag', label: `WAG ${i}`, playerId: null });
  return seats;
}

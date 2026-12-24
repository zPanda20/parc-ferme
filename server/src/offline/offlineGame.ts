/**
 * The offline game: one race for one person, with no server. It runs in a Web Worker and stands in
 * for the server: the same race code, and the same messages (shared/protocol.ts) to the race view.
 */
import teamsFile from '../../../data/teams.json';
import type { Trait } from '../../../shared/drivers';
import type { RaceSim } from '../../../shared/liveRace';
import type { RoomState, ServerMessage } from '../../../shared/protocol';
import { createRng } from '../../../shared/rng';
import type { Strategy } from '../../../shared/strategy';
import { driverInfo, mixCars, racingField, teamInfo, type SeasonData } from '../db/roomStore';
import { hostRace, type ToRace } from '../race/hostRace';
import { newRaceSetup, publicSetup } from '../race/setup';
import { newWeather, randomSeed } from '../race/weather';
import { seatsFor } from '../rooms/seats';
import { OFFLINE_PLAYER, type OfflineCommand, type OfflineStart } from './messages';

/** What a new room gets from the database. `seed` decides which team has which car. */
export function newSeason(seed = 1): SeasonData {
  const racing = new Set(teamsFile.startingTeams);
  return {
    id: 1,
    number: 1,
    plan: null,
    over: false,
    teams: mixCars(
      teamsFile.teams.map(({ colours, ...team }) => ({
        ...team,
        colour1: colours[0]!,
        colour2: colours[1]!,
        racing: racing.has(team.id) ? (1 as const) : (0 as const),
      })),
      createRng(seed),
    ),
    drivers: teamsFile.drivers.map(({ team, ...driver }) => ({ ...driver, traits: driver.traits as Trait[], teamId: team })),
  };
}

function roomFor({ trackId, laps, driverId, weather }: OfflineStart, season: SeasonData): RoomState {
  const field = racingField(season);
  return {
    code: '',
    phase: 'racing',
    // Nobody: there is no lobby to go back to.
    hostId: '',
    players: [{ id: OFFLINE_PLAYER, name: 'You', connected: true }],
    seats: seatsFor(field).map((s) => (driverId && s.driverId === driverId ? { ...s, playerId: OFFLINE_PLAYER } : s)),
    teams: field.teams.map(teamInfo),
    drivers: field.drivers.map(driverInfo),
    roster: season.teams.map(teamInfo),
    trackId,
    laps,
    trackReady: true,
    weather: { choice: weather, forecast: [] },
    carsLocked: false,
    season: null,
  };
}

/** Starts the race. Gives back what to do with the player's commands. */
export async function startOffline(
  sim: RaceSim,
  start: OfflineStart,
  send: (message: ServerMessage) => void,
): Promise<(command: OfflineCommand) => void> {
  const { trackId, laps, weather, driverId, strategy, car, seed = randomSeed(), speed = 1 } = start;
  const season = newSeason(seed);
  const mine = season.drivers.find((d) => d.id === driverId)?.teamId;
  if (car) season.teams = season.teams.map((t) => (t.id === mine ? { ...t, ...car } : t));
  let setup = newRaceSetup(racingField(season), trackId, laps, seed, new Map(driverId && strategy ? [[driverId, strategy]] : []), newWeather(weather, seed));
  let tell: (message: ToRace) => void = () => undefined;
  const sendPlan = (plan: Strategy | undefined) => send({ type: 'strategies', strategies: driverId && plan ? { [driverId]: plan } : {} });
  await hostRace(sim, { setup, speed, qualifying: true }, {
    listen: (receive) => (tell = receive),
    post(m) {
      switch (m.type) {
        case 'ready':
          ({ setup } = m);
          send({ type: 'room', room: roomFor(start, season) });
          send({
            type: 'raceStart',
            raceId: `offline-${setup.seed}`,
            setup: publicSetup(setup),
            info: m.info,
            past: { events: [], firstReach: [] },
            round: null,
          });
          return sendPlan(strategy);
        case 'send':
          return send(m.message);
        case 'command':
          if (m.command?.type === 'strategy') {
            const { value: stops } = m.command;
            sendPlan(stops ? { start: strategy?.start ?? 'medium', stops } : undefined);
          }
          return send(
            m.command
              ? { type: 'commandResult', ref: m.ref, ok: true, tick: m.command.tick }
              : { type: 'commandResult', ref: m.ref, ok: false, reason: 'no-race' },
          );
        case 'finished':
          return send({ type: 'raceEnd', tick: m.tick, results: m.results });
        case 'failed':
          console.error(m.error);
          return send({ type: 'error', code: 'server-error' });
      }
    },
  });
  tell({ type: 'start' });
  return ({ ref, car, command }) => {
    const entry = setup.entries[car];
    if (entry && entry.driverId === driverId) return tell({ type: 'command', ref, car, body: command });
    send({ type: 'commandResult', ref, ok: false, reason: entry ? 'not-your-car' : 'no-such-car' });
  };
}

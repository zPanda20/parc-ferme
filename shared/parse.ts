/** Checks everything a client sends before the server acts on it. */
import { LAPS, TEAMS_IN_RACE, type ClientMessage } from './protocol';
import { COMPOUNDS, MODES, type CommandBody } from './race';
import { SEASON_RACES } from './season';
import { WEATHERS } from './weather';

type Fields = Record<string, unknown>;

const isObject = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const isWithin = (v: unknown, { min, max }: { min: number; max: number }): v is number =>
  isCount(v) && v >= min && v <= max;

function parseCommand(v: unknown): CommandBody | null {
  if (!isObject(v)) return null;
  if (v.type === 'mode') {
    const value = MODES.find((m) => m === v.value);
    return value ? { type: 'mode', value } : null;
  }
  if (v.type === 'pit') {
    const value = v.value === 'stay' ? 'stay' : COMPOUNDS.find((c) => c === v.value);
    return value ? { type: 'pit', value } : null;
  }
  return null;
}

/** The message, holding only the known fields, or null if it isn't a valid one. */
export function parseClientMessage(raw: string): ClientMessage | null {
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObject(m)) return null;
  switch (m.type) {
    case 'createRoom':
      return isText(m.name, 100) ? { type: 'createRoom', name: m.name } : null;
    case 'joinRoom':
      return isText(m.code, 20) && isText(m.name, 100) ? { type: 'joinRoom', code: m.code, name: m.name } : null;
    case 'rejoin':
      return isText(m.code, 20) && isText(m.token, 100) ? { type: 'rejoin', code: m.code, token: m.token } : null;
    case 'pickSeat':
      return m.seat === null || isText(m.seat, 100) ? { type: 'pickSeat', seat: m.seat } : null;
    case 'pickTrack':
      return isText(m.trackId, 100) ? { type: 'pickTrack', trackId: m.trackId } : null;
    case 'pickTeams':
      return Array.isArray(m.teams) && m.teams.length === TEAMS_IN_RACE && m.teams.every((t) => isText(t, 100))
        ? { type: 'pickTeams', teams: m.teams }
        : null;
    case 'pickWeather': {
      const weather = WEATHERS.find((w) => w === m.weather);
      return weather ? { type: 'pickWeather', weather } : null;
    }
    case 'startRace':
      return isWithin(m.laps, LAPS) ? { type: 'startRace', laps: m.laps } : null;
    case 'startSeason':
      return isWithin(m.races, SEASON_RACES) && isWithin(m.laps, LAPS)
        ? { type: 'startSeason', races: m.races, laps: m.laps }
        : null;
    case 'endSeason':
      return { type: 'endSeason' };
    case 'backToLobby':
      return { type: 'backToLobby' };
    case 'removePlayer':
      return isText(m.playerId, 100) ? { type: 'removePlayer', playerId: m.playerId } : null;
    case 'leaveRoom':
      return { type: 'leaveRoom' };
    case 'command': {
      const command = parseCommand(m.command);
      return command && isCount(m.ref) && isCount(m.car) ? { type: 'command', ref: m.ref, car: m.car, command } : null;
    }
    default:
      return null;
  }
}

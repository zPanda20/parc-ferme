/**
 * Messages between the client and the server: JSON over one WebSocket at /ws.
 * The explanation is in docs/CONTRACTS.md. Keep the two in step.
 */
import type { CarSetup, CarType } from './carSetup';
import type { Skills, Trait } from './drivers';
import type { CarResult, CommandBody, RaceEvent, RacePast, RaceSetup, TimelineInfo } from './race';
import type { Seat } from './roles';
import type { SeasonRaces, SeasonState } from './season';
import type { ForecastLap, Weather } from './weather';
import type { Strategy } from './strategy';

/** Raise this when an old client could no longer talk to the server. */
export const PROTOCOL_VERSION = 9;

export const NAME_MAX = 20;
export const ROOM_CODE_LENGTH = 4;
/** No I, L, O, 0 or 1: codes get read out loud. */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** How many teams race. A season has more to choose from. */
export const TEAMS_IN_RACE = 12;
export const LAPS = { min: 1, max: 20, default: 3 } as const;

export type ClientMessage =
  | { type: 'createRoom'; name: string }
  | { type: 'joinRoom'; code: string; name: string }
  | { type: 'rejoin'; code: string; token: string }
  /** null: give up the seat and spectate. */
  | { type: 'pickSeat'; seat: string | null }
  /** Host only, between races. `cars`: what they race with there; stock cars only on an oval (`mayRace`). Left out, they stay the same where they may race. */
  | { type: 'pickTrack'; trackId: string; cars?: CarType }
  /** Host only, between races, in a season too: for every race from the next one on. */
  | { type: 'pickWeather'; weather: Weather }
  /** Host only, between races: how long the next one is. In a season, the season says. */
  | { type: 'pickLaps'; laps: number }
  /** Between races, for a car this player may command. null: leave it to the crew. */
  | { type: 'setStrategy'; driverId: string; strategy: Strategy | null }
  /** Host only, in the lobby: the TEAMS_IN_RACE teams that race, by id. */
  | { type: 'pickTeams'; teams: string[] }
  /** Between races, for the principal: both cars of the team. In a season only until its first race. */
  | { type: 'pickCar'; car: CarSetup }
  /** Host only. In a season it is the next round, and the season sets the laps. */
  | { type: 'startRace'; laps: number }
  /** Host only, in the lobby. The server draws the circuits, or the order of the speedways. */
  | { type: 'startSeason'; races: SeasonRaces; laps: number }
  /** Host only, between races: stop the season here. */
  | { type: 'endSeason' }
  /** Host only: from the race or its results, back to the lobby. */
  | { type: 'backToLobby' }
  /** `ref` is the client's own number for this command, echoed in the answer. */
  | { type: 'command'; ref: number; car: number; command: CommandBody }
  | { type: 'leaveRoom' }
  /** Host only: for someone who is gone and won't be back. */
  | { type: 'removePlayer'; playerId: string };

/**
 * lobby: people pick seats. racing: the sim is running. results: it has finished.
 */
export type RoomPhase = 'lobby' | 'racing' | 'results';

export interface PlayerInfo {
  id: string;
  name: string;
  /** Has at least one open connection. */
  connected: boolean;
}

/** With the chassis and engine of both its cars, which everybody may see. */
export interface TeamInfo extends CarSetup {
  id: string;
  name: string;
  short: string;
  colours: [string, string];
}

export interface DriverInfo {
  id: string;
  teamId: string;
  name: string;
  number: number;
  skills: Skills;
  traits: Trait[];
}

export interface RoomState {
  code: string;
  phase: RoomPhase;
  /** The earliest to join of the players who are connected. */
  hostId: string;
  players: PlayerInfo[];
  seats: Seat[];
  /** The teams that race. */
  teams: TeamInfo[];
  /** Their drivers. */
  drivers: DriverInfo[];
  /** Where the next race is. */
  trackId: string;
  /** What they race with there. A track that isn't an oval brings the open-wheel cars back. */
  cars: CarType;
  /** How long it is. */
  laps: number;
  /** What the host asked for, and the forecast for the next race. */
  weather: { choice: Weather; forecast: ForecastLap[] };
  /** The season has begun, so the teams' chassis and engines can't change. */
  carsLocked: boolean;
  /** False while the server is still preparing that track: a race can't start yet. */
  trackReady: boolean;
  /** Every team of the season, for the host to choose from. */
  roster: TeamInfo[];
  /** The season that is on, or the last one until another starts. */
  season: SeasonState | null;
}

export type ErrorCode =
  | 'bad-message'
  | 'bad-name'
  | 'name-taken'
  | 'no-such-room'
  | 'room-full'
  | 'bad-token'
  | 'not-in-room'
  | 'already-in-room'
  | 'seat-taken'
  | 'no-such-seat'
  | 'no-such-track'
  | 'track-not-ready'
  | 'ovals-only'
  | 'bad-teams'
  | 'bad-strategy'
  | 'not-your-car'
  | 'season-on'
  | 'principal-only'
  | 'cars-locked'
  | 'host-only'
  | 'wrong-phase'
  | 'too-fast'
  | 'server-error';

/** Why a command was turned down. */
export type RejectReason = 'no-race' | 'no-such-car' | 'not-your-car';

export type ServerMessage =
  /** First message on every connection. */
  | { type: 'hello'; protocol: number }
  /** You are in. Keep the token: it is the only way back into this place in the room. */
  | { type: 'joined'; code: string; playerId: string; token: string }
  /** The whole room, sent after every change. */
  | { type: 'room'; room: RoomState }
  /** Follows every 'room' for someone at a team: the plans they may see, by driver id. During a race, that race's. */
  | { type: 'strategies'; strategies: Record<string, Strategy> }
  /** A race is on. Also sent when you join or rejoin during one, with what has happened so far. `round`: its index in the season, or null. */
  | { type: 'raceStart'; raceId: string; setup: RaceSetup; info: TimelineInfo; past: RacePast; round: number | null }
  /** Every SNAPSHOT_TICKS ticks. `cars` is a frame in wire form (encodeFrame). */
  | { type: 'snapshot'; tick: number; cars: number[] }
  /** Show each event when playback reaches its tick, not when it arrives. */
  | { type: 'events'; events: RaceEvent[] }
  | { type: 'commandResult'; ref: number; ok: true; tick: number }
  | { type: 'commandResult'; ref: number; ok: false; reason: RejectReason }
  /** `tick` is the last tick of the race. */
  | { type: 'raceEnd'; tick: number; results: CarResult[] }
  /** You are out of the room: you left, or the host removed you. */
  | { type: 'left' }
  | { type: 'error'; code: ErrorCode };

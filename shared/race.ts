/**
 * Race data shared by the server, the client and the simulation.
 * Plain data only: everything here can be stored as JSON.
 * Frames, events and results are the engine's own formats (its docs/API.md describes them).
 */
import { BASE_STRIDE, F, type CarResult, type RaceEvent as EngineEvent, type TimelineInfo } from 'race-manager-3d-engine';

export { FLAG, TICK_RATE } from 'race-manager-3d-engine';
export { F };
export type { CarResult, TimelineInfo };

/** A snapshot is sent every this many ticks (15 a second). */
export const SNAPSHOT_TICKS = 4;

export const MODES = ['push', 'balanced', 'save'] as const;
export type Mode = (typeof MODES)[number];

/** What a player asks for. Later lanes add more kinds here (pit, tyres, attack/defend...). */
export type CommandBody = { type: 'mode'; value: Mode };
export type CommandType = CommandBody['type'];

/** A command in the race's log. It is applied at the start of the step that produces `tick`. */
export type RaceCommand = CommandBody & { tick: number; car: number };

export interface RaceEntry {
  driverId: string;
  teamId: string;
  name: string;
  /** Three-letter code for the timing tower. */
  code: string;
  number: number;
  /** 0 to 100. */
  pace: number;
  consistency: number;
}

/** All a simulation needs. The same setup and the same command log always give the same race. */
export interface RaceSetup {
  seed: number;
  trackId: string;
  laps: number;
  /** In grid order, pole first. A car's index here is its number everywhere else ("car"). */
  entries: RaceEntry[];
}

/**
 * Something that happened. `tick` is when the race knew, `t` (seconds) when it happened, which can
 * be a few seconds earlier: a pass only counts once it has held. `cars` holds entry indices.
 * Clients must ignore types they don't know, so that lanes can add new ones.
 */
export interface RaceEvent extends EngineEvent {
  /** On a 'command' event, which the race loop makes: what `cars[0]` was told to do. */
  command?: CommandBody;
}

/** What someone who joins late has missed. */
export interface RacePast {
  /** Every event so far. */
  events: RaceEvent[];
  /** When the first car passed each mark, `info.splitStep` metres apart (s, -1: not known). For the gaps. */
  firstReach: number[];
}

/** The value our rules add to each car's frame: an index into MODES. */
export const MODE_CHANNEL = 'mode';

/** How much each value is multiplied by before rounding to a whole number for the wire. */
const WIRE_SCALE = new Array<number>(BASE_STRIDE).fill(1000);
WIRE_SCALE[F.yaw] = 10_000;
WIRE_SCALE[F.speed] = WIRE_SCALE[F.progress] = WIRE_SCALE[F.smoke] = 100;
WIRE_SCALE[F.lap] = WIRE_SCALE[F.flags] = WIRE_SCALE[F.route] = 1;
/** The values the rules add. */
const CHANNEL_SCALE = 1000;

/** Frame to wire: whole numbers (millimetres, milliradians), which keeps the JSON small. */
export function encodeFrame(frame: Float32Array, stride: number): number[] {
  // + 0 turns -0 into 0, as JSON does.
  return Array.from(frame, (v, i) => Math.round(v * (WIRE_SCALE[i % stride] ?? CHANNEL_SCALE)) + 0);
}

export function decodeFrame(wire: readonly number[], stride: number): Float32Array {
  return Float32Array.from(wire, (v, i) => v / (WIRE_SCALE[i % stride] ?? CHANNEL_SCALE));
}

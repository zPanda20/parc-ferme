/**
 * Race data shared by the server, the client and the simulation.
 * Plain data only: everything here can be stored as JSON.
 */

/** Simulation ticks per second. */
export const TICK_RATE = 60;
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
 * Something that happened, at an exact tick. `cars` holds entry indices.
 * Clients must ignore types they don't know, so that lanes can add new ones.
 */
export interface RaceEvent {
  tick: number;
  type: 'lights-out' | 'lap' | 'overtake' | 'fastest-lap' | 'finish' | 'command' | (string & {});
  cars: number[];
  /** Lap time in seconds, finishing position... depending on the type. */
  value?: number;
  note?: string;
  /** On a 'command' event: what `cars[0]` was told to do. */
  command?: CommandBody;
}

export interface CarResult {
  car: number;
  position: number;
  /** Seconds from lights out. */
  time: number;
  bestLap: number;
}

/** Per-car values in a frame, in this order. New fields go at the end. */
export const F = {
  x: 0,
  y: 1,
  z: 2,
  /** Facing, three.js style: atan2(forward x, forward z). Radians. */
  yaw: 3,
  /** m/s */
  speed: 4,
  /** Front-wheel angle, radians, positive = left. */
  steer: 5,
  /** Race distance covered, metres. Negative on the grid. For the order and gaps. */
  progress: 6,
  /** The lap the car is on: 0 on the grid, 1 on the first lap. */
  lap: 7,
  flags: 8,
  /** Index into MODES. */
  mode: 9,
} as const;
export const FRAME_STRIDE = 10;

export const FLAG = { finished: 1 } as const;

/** How much each value is multiplied by before rounding to a whole number for the wire. */
const WIRE_SCALE = [100, 100, 100, 1000, 100, 1000, 100, 1, 1, 1] as const;

/** Frame to wire: whole numbers (centimetres, milliradians), which keeps the JSON small. */
export function encodeFrame(frame: Float32Array): number[] {
  // + 0 turns -0 into 0, as JSON does.
  return Array.from(frame, (v, i) => Math.round(v * WIRE_SCALE[i % FRAME_STRIDE]!) + 0);
}

export function decodeFrame(wire: readonly number[]): Float32Array {
  return Float32Array.from(wire, (v, i) => v / WIRE_SCALE[i % FRAME_STRIDE]!);
}

/**
 * Race data shared by the server, the client and the simulation.
 * Plain data only: everything here can be stored as JSON.
 * Frames, events and results are the engine's own formats (its docs/API.md describes them).
 */
import type { WeatherPlan } from './weather';
import { BASE_STRIDE, F, type CarResult, type RaceEvent as EngineEvent, type TimelineInfo } from 'race-manager-3d-engine';
import type { CarSetup, CarType } from './carSetup';
import type { Skills, Trait } from './drivers';
import type { PlannedStop, Strategy } from './strategy';

export { FLAG, TICK_RATE } from 'race-manager-3d-engine';
export { F };
export type { CarResult, TimelineInfo };

/** A snapshot is sent every this many ticks (15 a second). */
export const SNAPSHOT_TICKS = 4;

export const MODES = ['push', 'balanced', 'save'] as const;
export type Mode = (typeof MODES)[number];

/** Dry tyres, softest first: the softer, the quicker and the sooner worn out. */
export const DRY_COMPOUNDS = ['soft', 'medium', 'hard'] as const;
export type DryCompound = (typeof DRY_COMPOUNDS)[number];
/** Every tyre. The last two are for a wet road: little rain, and a lot. */
export const COMPOUNDS = [...DRY_COMPOUNDS, 'intermediate', 'wet'] as const;
export type Compound = (typeof COMPOUNDS)[number];

/** Races longer than this many laps need a pit stop, on tracks with a pit lane. */
export const LAPS_WITHOUT_STOP = 11;

export const DIVE_ORDERS = ['next', 'cancel'] as const;
export type DiveOrder = (typeof DIVE_ORDERS)[number];

/**
 * What a player asks for. Later lanes add more kinds here (attack/defend...).
 * `dive`: brake late up the inside of the car ahead at the next chance, or 'cancel' to think better of it.
 * `pit`: come in as soon as possible for these tyres, or 'stay' to call off a stop.
 * `strategy`: the stops still to make, or null to leave them to the crew. Nobody else hears of it.
 */
export type CommandBody =
  | { type: 'mode'; value: Mode }
  | { type: 'pit'; value: Compound | 'stay' }
  | { type: 'strategy'; value: PlannedStop[] | null }
  | { type: 'dive'; value: DiveOrder };
export type CommandType = CommandBody['type'];

/** A command in the race's log. It is applied at the start of the step that produces `tick`. */
export type RaceCommand = CommandBody & { tick: number; car: number };

/** `chassis` and `engine` are the team's. Races from before teams could choose have neither: a car in between. */
export interface RaceEntry extends Partial<CarSetup> {
  driverId: string;
  teamId: string;
  /** Which of the team's cars it is, from 1. Its livery goes with it, whoever drives. */
  seat: number;
  name: string;
  /** Three-letter code for the timing tower. */
  code: string;
  number: number;
  skills: Skills;
  traits: Trait[];
  /** A player's plan. Without one the crew makes its own. Clients never see it: it would tell their rivals. */
  strategy?: Strategy;
}

/** All a simulation needs. The same setup and the same command log always give the same race. */
export interface RaceSetup {
  seed: number;
  trackId: string;
  laps: number;
  /** Left out: open-wheel. Stock cars race on ovals only (`mayRace` in track.ts). */
  cars?: CarType;
  /** In grid order, pole first. A car's index here is its number everywhere else ("car"). */
  entries: RaceEntry[];
  /** null or left out: dry. The server keeps it to itself (`publicSetup`), and players get reports: see weather.ts. */
  weather?: WeatherPlan | null;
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

/** The values our rules add to each car's frame. An index into MODES: */
export const MODE_CHANNEL = 'mode';
/** An index into COMPOUNDS: the tyres it is on. */
export const TYRE_CHANNEL = 'tyre';
/** How worn they are: 0 new, 1 worn out, and on from there. */
export const WEAR_CHANNEL = 'wear';
/** Laps of fuel left, driving balanced. Below 0: no need to mind it, on any circuit but an oval. */
export const FUEL_CHANNEL = 'fuel';
/** Pit stops made. */
export const STOPS_CHANNEL = 'stops';
/** The next stop, read with `decodePlan`. */
export const PLAN_CHANNEL = 'plan';
/** An index into DIVE_STATES: `ordered` is a player's order that waits for its chance. */
export const DIVE_CHANNEL = 'dive';
export const DIVE_STATES = ['no', 'ordered', 'diving'] as const;
export type DiveState = (typeof DIVE_STATES)[number];

/** How many stops a player has planned after that one. -1: the crew decides. */
export const LATER_CHANNEL = 'later';

/** The next stop: at the end of `lap`, for `tyre`. `called`: a player asked for it. */
export interface PitPlan {
  lap: number;
  tyre: Compound;
  called: boolean;
}

/** As one whole number. 0: no stop planned. */
export const encodePlan = (plan: PitPlan | null): number =>
  plan ? plan.lap * 16 + COMPOUNDS.indexOf(plan.tyre) * 2 + (plan.called ? 1 : 0) : 0;

export const decodePlan = (value: number): PitPlan | null =>
  value ? { lap: Math.floor(value / 16), tyre: COMPOUNDS[Math.floor((value % 16) / 2)]!, called: value % 2 === 1 } : null;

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

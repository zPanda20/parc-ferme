/** Changing a race plan one step at a time. Every step gives a plan that fits the race again. */
import { COMPOUNDS, type Compound } from '../../../shared/race';
import type { ForecastLap } from '../../../shared/weather';
import { MAX_STOPS, type PlannedStop, type Strategy } from '../../../shared/strategy';

/** The laps a plan's stops can be on. */
export interface Room {
  /** The first lap at the end of which the car can stop, and the last. */
  first: number;
  last: number;
  /** How many stops there must be. */
  required: number;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** Moves a stop as near to `lap` as its neighbours let it. */
export function moveStop(stops: readonly PlannedStop[], index: number, lap: number, room: Room): PlannedStop[] {
  const min = index > 0 ? stops[index - 1]!.lap + 1 : room.first;
  const max = index < stops.length - 1 ? stops[index + 1]!.lap - 1 : room.last;
  return stops.map((s, i) => (i === index ? { ...s, lap: clamp(lap, min, max) } : s));
}

/** The lap a new stop would go on: the middle of the longest stretch. Null if there is no room for one. */
function freeLap(stops: readonly PlannedStop[], { first, last }: Room): number | null {
  if (stops.length >= MAX_STOPS) return null;
  const edges = [first - 1, ...stops.map((s) => s.lap), last + 1];
  let widest = 0;
  for (let i = 1; i < edges.length - 1; i++) if (edges[i + 1]! - edges[i]! > edges[widest + 1]! - edges[widest]!) widest = i;
  const lap = Math.round((edges[widest]! + edges[widest + 1]!) / 2);
  return lap > edges[widest]! && lap < edges[widest + 1]! ? lap : null;
}

export const canAdd = (stops: readonly PlannedStop[], room: Room): boolean => freeLap(stops, room) !== null;

export function addStop(stops: readonly PlannedStop[], room: Room): PlannedStop[] {
  const lap = freeLap(stops, room);
  return lap === null ? [...stops] : [...stops, { lap, tyre: 'medium' as const }].sort((a, b) => a.lap - b.lap);
}

export const canRemove = (stops: readonly PlannedStop[], room: Room): boolean => stops.length > room.required;

export const setTyre = (stops: readonly PlannedStop[], index: number, tyre: Compound): PlannedStop[] =>
  stops.map((s, i) => (i === index ? { ...s, tyre } : s));

export const samePlan = (a: Strategy, b: Strategy): boolean =>
  a.start === b.start && a.stops.length === b.stops.length && a.stops.every((s, i) => s.lap === b.stops[i]!.lap && s.tyre === b.stops[i]!.tyre);

/** What a race shows of a player's plan: its next stop, and how many follow it (-1: the crew decides). */
export function stopsAhead(next: PlannedStop | null, later: number, known: readonly PlannedStop[]): PlannedStop[] {
  if (!next) return [];
  const { lap, tyre } = next;
  return [{ lap, tyre }, ...(later > 0 ? known.filter((s) => s.lap > lap).slice(-later) : [])];
}

/** "2 stops: soft, medium, soft" */
export function planSummary({ start, stops }: Strategy): string {
  const count = stops.length === 0 ? 'No stops' : stops.length === 1 ? '1 stop' : `${stops.length} stops`;
  return `${count}: ${[start, ...stops.map((s) => s.tyre)].join(', ')}`;
}

/** How wet the road will be on each lap after `done` whole laps, as outlook() wants it. `now`: how wet it is on laps the forecast has nothing on. */
export const waterFrom = (forecast: readonly ForecastLap[], done: number, laps: number, now = 0): number[] =>
  Array.from({ length: Math.max(0, laps - done) }, (_, i) => forecast.find((f) => f.lap === done + 1 + i)?.water ?? now);

export const TYRE_LETTERS: Record<Compound, string> = { soft: 'S', medium: 'M', hard: 'H', intermediate: 'I', wet: 'W' };
export const TYRE_CHOICES = COMPOUNDS;

/** 4210 → "1:10:10" */
export function raceClock(seconds: number): string {
  const s = Math.round(seconds);
  const two = (n: number) => String(n).padStart(2, '0');
  const [hours, minutes] = [Math.floor(s / 3600), Math.floor(s / 60) % 60];
  return hours ? `${hours}:${two(minutes)}:${two(s % 60)}` : `${minutes}:${two(s % 60)}`;
}

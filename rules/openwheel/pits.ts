/**
 * Pit stops: who comes in when and for which tyres, the pit lane itself, and the stop.
 *
 * Every car has a plan made before the start by its crew (the AI). A player can call the car in, or
 * call a stop off. Once they stop calling, the crew carries on, so nobody waits for a player.
 */
import { dmath as D, type BranchRules, type Car, type DriveTarget, type Race, type RaceSetup, type Rng, type Track } from 'race-manager-3d-engine';
import {
  COMPOUNDS,
  DRY_COMPOUNDS,
  encodePlan,
  LAPS_WITHOUT_STOP,
  type Compound,
  type Mode,
  type PitPlan,
} from '../../shared/race';
import type { PlannedStop, Strategy } from '../../shared/strategy';
import { damagePace, repair, repairSeconds, TYRES as TYRE_PARTS } from './damage';
import type { OpenWheelCar, OpenWheelRace } from './index';
import { beyondRepair } from './limping';
import { fillCost, fillTime, fuelFor, isOval, needsFuel, range, roomBelowWall } from './ovals';
import { circuitWear, cornerSpeed, MODE_WEAR, TYRES, waterSlows, waterWear, type TyreCar } from './tyres';
import { measuredAt, weatherOf } from './weather';

type R = Race<OpenWheelCar, OpenWheelRace>;
type C = Car<OpenWheelCar>;

export interface PitCar {
  /** The next stop, or null for none. */
  plan: PitPlan | null;
  /** A player's plan: the stops after `plan`. Null when the crew decides. */
  later: PlannedStop[] | null;
  /** Seconds of work left in the box. Null before the stop. */
  work: number | null;
  /** Damage is being repaired too, not only the tyres changed. */
  repairing: boolean;
  stops: number;
  /** A player said to stay out: the crew leaves its plan alone until this lap. */
  quietUntil: number;
  /** How much time a better plan must save before this crew changes to it (s). */
  nerve: number;
}

/** The pit lane of a track. Distances are along it (m). */
export interface PitLane {
  /** Each team's box: the first team on the grid has the first one. */
  boxes: Record<string, number>;
  /** Where cars stand in front of their box (m across), and where they drive past the others. */
  side: number;
  lane: number;
  /** The speed limit applies from here to here. */
  from: number;
  to: number;
  /** Where the pit lane leaves the lap and joins it again (m along the lap). */
  split: number;
  merge: number;
  /** The side of the lap it leaves on, and the one it joins from: 1 right, -1 left. */
  entrySide: number;
  exitSide: number;
  /** Every car must stop this often. */
  required: number;
}

/** How the engine handles the pit lane: asked this far before the split, lined up this far before it. */
export const PIT_BRANCH: Record<string, BranchRules> = { pit: { decideAt: 500, lineUpAt: 180, catches: false } };

/** Pit lane speed limit (m/s): 80 km/h. */
export const PIT_LIMIT = 22.2;
/** Seconds to change the tyres, the spread between a good and a bad stop, and a slow one now and then. */
const STOP = 2.3;
const STOP_SPREAD = 0.9;
const FUMBLE_CHANCE = 0.05;
const FUMBLE = 3.5;
/** For finishing without the stop the rules ask for (s). Well over what a stop costs. */
export const NO_STOP_PENALTY = 60;

/** A car is let go when nobody is coming past within this distance (m): it needs about 3 s to get up to speed. */
const RELEASE_GAP = 60;

/** Cars pull over to their box this far before it (m), and wait this far behind a teammate who is in it. */
const TURN_IN = 28;
const QUEUE_GAP = 6.5;

/** Where a track doesn't say, the limit starts this far before the first box and ends this far after the last (m). */
const LIMIT_BEFORE = 60;
const LIMIT_AFTER = 40;

// --- The pit lane --------------------------------------------------------------------

interface BoxData {
  from: number;
  spacing: number;
  side: number;
  count: number;
}

/** The real speed limit lines, where the track has them. */
const limitData = (track: Track) => track.def.data?.pitLimit as { from: number; to: number } | undefined;

const boxData = (track: Track): BoxData | undefined => track.def.data?.pitBoxes as BoxData | undefined;

function limitOf(track: Track, { from, spacing, count }: BoxData): { from: number; to: number } {
  const last = from + (count - 1) * spacing;
  // A box is always inside.
  const limit = limitData(track) ?? { from: from - LIMIT_BEFORE, to: last + LIMIT_AFTER };
  return {
    from: Math.max(0, Math.min(limit.from, from - TURN_IN)),
    to: Math.min(track.branch('pit')!.path.length, Math.max(limit.to, last + LIMIT_AFTER / 2)),
  };
}

const stopsRequired = (track: Track, laps: number) => (boxData(track) && laps > LAPS_WITHOUT_STOP ? 1 : 0);

export function pitLaneOf(track: Track, setup: RaceSetup): PitLane | null {
  const data = boxData(track);
  const branch = track.branch('pit');
  if (!data || !branch) return null;
  const { path } = branch;
  const { main } = track.paths;
  /** Which side of the lap the pit lane is on at `s` along it, beside `at` on the lap. */
  const sideOf = (s: number, at: number) => {
    const [x, z] = path.pointAt(s);
    return Math.sign(main.project(x, z, at, 40).lateral) || 1;
  };
  const boxes: Record<string, number> = {};
  for (const { driver } of setup.entries) boxes[driver.team] ??= data.from + (Object.keys(boxes).length % data.count) * data.spacing;
  return {
    boxes,
    side: data.side,
    lane: -0.5 * data.side,
    ...limitOf(track, data),
    split: branch.out.mainS,
    merge: branch.in.mainS,
    entrySide: sideOf(60, branch.out.mainS + 60),
    exitSide: sideOf(path.length - 60, branch.in.mainS - 60),
    required: stopsRequired(track, setup.laps),
  };
}

const boxOf = (pits: PitLane, car: C) => pits.boxes[car.entry.driver.team]!;

// --- Plans -----------------------------------------------------------------------------

/** What a standing start costs (s), with the crowd of the first laps: about 6 s for the car in front, 20 s in the middle. */
const START_LOSS = 20;
/** What a mode does to a lap time. It changes the speed by twice this, but not that of a car already at its limit. */
const MODE_LAP: Record<Mode, number> = { push: 0.9935, balanced: 1, save: 1.007 };
/** Plans up to this much slower than the best (s) get used too, so that not everyone does the same. */
const PLAN_SPREAD = 5;

/** About what stopping earlier than planned costs (s): tyres that have to last longer. */
const EARLY_COST = 5;

/** How wet the road will be in each of the coming laps, by the forecast. Left out: dry. */
export type Water = readonly number[];

interface Stint {
  tyre: Compound;
  laps: number;
}

/** How long a dry lap takes, and the parts of it that count for the wear of the tyres and for their grip on a wet road (s). */
interface LapTimes {
  lap: number;
  corners: number;
  rain: number;
  /** How many times as fast as usual the car, its driver and the circuit wear the tyres. */
  wear: number;
  /** The most laps on a tank of fuel. */
  range: number;
}

function timesOf(track: Track, wear = 1): LapTimes {
  const { lap, corners, rain } = measuredAt(track);
  return { lap, corners: lap * corners, rain: lap * rain, wear, range: range(track) };
}

const wearOf = ({ ext }: C) => ext.wearing;

/** Where worn tyres cost next to nothing, this has plans share the laps out evenly all the same (s). */
const TIE = 0.001;

/** Seconds lost over a stint, next to new mediums on a dry road all the way. `rate` is how fast they wear. */
function stintLoss(tyre: Compound, laps: number, times: LapTimes, wear = 0, water?: Water, rate = 1): number {
  let loss = 0;
  for (let lap = 0; lap < laps; lap++) {
    const wet = water?.[lap] ?? 0;
    const worn = (rate * times.wear * waterWear(tyre, wet)) / TYRES[tyre].life;
    loss += (1 - cornerSpeed(tyre, wear + worn / 2)) * times.corners + waterSlows(tyre, wet) * times.rain + (wear + worn / 2) * TIE;
    wear += worn;
  }
  return loss;
}

/** For a stint that the fuel doesn't last (s). */
const tooFar = (laps: number, times: LapTimes): number => (laps > times.range ? NO_STOP_PENALTY * (laps - times.range) : 0);

/** The tyres worth thinking about: within this much of the best (as a share of the time in corners) on some lap. */
const WORTH = 0.033;
function tyresFor(water?: Water): readonly Compound[] {
  if (!water?.length) return DRY_COMPOUNDS;
  const best = water.map((wet) => Math.min(...COMPOUNDS.map((c) => waterSlows(c, wet))));
  return COMPOUNDS.filter((c) => water.some((wet, lap) => waterSlows(c, wet) < best[lap]! + WORTH));
}

/** What a stop costs (s): through the pit lane instead of past it, and standing still for new tyres, and fuel on an oval. */
export const stopCost = (track: Track): number =>
  (measuredAt(track).pit ?? 17) + STOP + STOP_SPREAD / 2 + FUMBLE_CHANCE * FUMBLE + fillCost(track, STOP + STOP_SPREAD / 2);

/** Every sensible way to do `laps` laps with `stops` stops, the best split of laps for each choice of tyres. */
function* strategies(laps: number, stops: number, times: LapTimes, water?: Water): Generator<{ stints: Stint[]; loss: number }> {
  for (const tyre of tyresFor(water)) {
    if (stops === 0) {
      yield { stints: [{ tyre, laps }], loss: stintLoss(tyre, laps, times, 0, water) + tooFar(laps, times) };
      continue;
    }
    // Which later stints go with this first one, and when to change to them.
    const best = new Map<string, { stints: Stint[]; loss: number }>();
    for (let first = 1; first <= laps - stops; first++) {
      const loss = stintLoss(tyre, first, times, 0, water) + tooFar(first, times);
      for (const rest of strategies(laps - first, stops - 1, times, water?.slice(first))) {
        const key = rest.stints.map((s) => s.tyre).join();
        const total = loss + rest.loss;
        if (total < (best.get(key)?.loss ?? Infinity)) best.set(key, { stints: [{ tyre, laps: first }, ...rest.stints], loss: total });
      }
    }
    yield* best.values();
  }
}

/** Every plan worth thinking about, best first: with the stops the race asks for, or one more. */
function sensiblePlans(track: Track, laps: number, water?: Water, wear = 1): { stints: Stint[]; loss: number }[] {
  const times = timesOf(track, wear);
  const required = stopsRequired(track, laps);
  const plans = [...strategies(laps, required, times, water)];
  if (boxData(track) && laps > required + 1)
    for (const { stints, loss } of strategies(laps, required + 1, times, water)) plans.push({ stints, loss: loss + stopCost(track) });
  return plans.sort((a, b) => a.loss - b.loss);
}

/** Where a car is in its race. Before the start: lap 0 on new tyres. */
export interface RaceSoFar {
  /** Laps done, with the part of this one. */
  lap: number;
  tyre: Compound;
  wear: number;
  /** How it is driven, now and until the finish. */
  mode: Mode;
  /** How many times as fast as usual the car and its driver wear the tyres, without the circuit. Left out: 1. */
  driverWear?: number;
}

/** How fast the tyres wear, next to an average driver in balanced mode. */
export const rateOf = ({ mode, driverWear = 1 }: Pick<RaceSoFar, 'mode' | 'driverWear'>): number => MODE_WEAR[mode] * driverWear;

/** What is to come if a car makes these stops. */
export interface Outlook {
  /** Until the finish (s). */
  time: number;
  /** For each set of tyres, the present one first: how worn it is when it comes off (1: worn out). */
  wear: number[];
  /** The same lap by lap, as [laps done, wear], from now or from when it goes on. */
  wearing: [lap: number, wear: number][][];
  /** For each stop: the best laps for it, with the others where they are. A plan may well have it on another. */
  windows: { from: number; to: number }[];
}

/** A pit window holds the laps that cost at most this much more than the best one (s). */
const WINDOW_COST = 1;

/** The sets of tyres from here to the finish. The laps are whole: the present one counts from its start. */
function setsAhead(laps: number, now: RaceSoFar, stops: readonly PlannedStop[], water?: Water) {
  const { lap, tyre, wear } = now;
  const from = Math.floor(lap);
  const wearThen = Math.max(0, wear - ((lap - from) * rateOf(now) * waterWear(tyre, water?.[0] ?? 0)) / TYRES[tyre].life);
  return [{ lap: from, tyre, wear: wearThen }, ...stops.map((s) => ({ ...s, wear: 0 }))].map((set, i) => ({
    ...set,
    laps: Math.max(0, (stops[i]?.lap ?? laps) - set.lap),
    water: water?.slice(set.lap - from),
  }));
}

function secondsLeft(track: Track, laps: number, now: RaceSoFar, stops: readonly PlannedStop[], water?: Water): number {
  const slower = MODE_LAP[now.mode];
  const { lap, corners, rain } = timesOf(track);
  const times = { lap: lap * slower, corners: corners * slower, rain: rain * slower, wear: 1, range: Infinity };
  return setsAhead(laps, now, stops, water).reduce(
    (sum, s) => sum + stintLoss(s.tyre, s.laps, times, s.wear, s.water, rateOf(now)),
    (laps - now.lap) * times.lap + (stops.length && stops.length * stopCost(track)) + (now.lap === 0 ? START_LOSS : 0),
  );
}

/**
 * `stops` must be in order, and after the lap the car is on. `water`: how wet the forecast expects the
 * road to be on the lap the car is on, the next, and so on. Left out: dry.
 */
export function outlook(track: Track, laps: number, soFar: RaceSoFar, stops: readonly PlannedStop[], water?: Water): Outlook {
  const now = { ...soFar, driverWear: (soFar.driverWear ?? 1) * circuitWear(track) };
  const window = (_: PlannedStop, i: number) => {
    const after = stops[i - 1]?.lap ?? Math.floor(now.lap);
    const before = stops[i + 1]?.lap ?? laps;
    const times = Array.from({ length: before - after - 1 }, (_, n) =>
      secondsLeft(track, laps, now, stops.map((s, j) => (j === i ? { ...s, lap: after + 1 + n } : s)), water),
    );
    const fits = times.map((t) => t <= Math.min(...times) + WINDOW_COST);
    return { from: after + 1 + fits.indexOf(true), to: after + 1 + fits.lastIndexOf(true) };
  };
  const wearing = setsAhead(laps, now, stops, water).map((s, i) => {
    let { wear } = s;
    const line: [number, number][] = [i === 0 ? [now.lap, now.wear] : [s.lap, wear]];
    for (let lap = 0; lap < s.laps; lap++) {
      wear += (rateOf(now) * waterWear(s.tyre, s.water?.[lap] ?? 0)) / TYRES[s.tyre].life;
      line.push([s.lap + lap + 1, wear]);
    }
    return line;
  });
  return {
    time: secondsLeft(track, laps, now, stops, water),
    wear: wearing.map((line) => line.at(-1)![1]),
    wearing,
    windows: stops.map(window),
  };
}

const strategyOf = ([start, ...rest]: Stint[]): Strategy => {
  let lap = start!.laps;
  return {
    start: start!.tyre,
    stops: rest.map(({ tyre, laps }) => {
      const stop = { lap, tyre };
      lap += laps;
      return stop;
    }),
  };
};

/** The best plans for a race, best first. `water` as for outlook(). */
export const bestStrategies = (track: Track, laps: number, count: number, water?: Water, driverWear = 1): Strategy[] =>
  sensiblePlans(track, laps, water, driverWear * circuitWear(track))
    .slice(0, count)
    .map(({ stints }) => strategyOf(stints));

/** A car's tyres and first stop, before the start: a player's plan, or the crew's. `wear`: as in LapTimes. Always draws two random numbers, and one more if it may rain. */
export function planRace(track: Track, setup: RaceSetup, strategy: Strategy | null, rng: Rng, wear = 1): { tyre: TyreCar; pit: PitCar } {
  const pick = rng();
  const early = rng();
  const { laps } = setup;
  const weather = weatherOf(track, setup);
  const nerve = weather ? 1 + 5 * rng() : 0;
  const pit = { work: null, repairing: false, stops: 0, quietUntil: 0, nerve };
  if (strategy) {
    const [first, ...later] = strategy.stops;
    return { tyre: { compound: strategy.start, wear: 0 }, pit: { ...pit, plan: first ? { ...first, called: false } : null, later } };
  }
  const plans = sensiblePlans(track, laps, weather?.forecastWater(0, laps), wear);
  const good = plans.filter((p) => p.loss <= plans[0]!.loss + PLAN_SPREAD);
  // The better plans more often.
  const { stints } = good[Math.floor(pick * pick * good.length)]!;
  const [start, next] = stints;
  const lap = next ? Math.max(1, Math.min(laps - 1, range(track), start!.laps + Math.floor(early * 3) - 1)) : 0;
  return {
    tyre: { compound: start!.tyre, wear: 0 },
    pit: { ...pit, plan: next ? { lap, tyre: next.tyre, called: false } : null, later: null },
  };
}

/** What the forecast says now about the coming laps. */
const waterAhead = (race: R, laps: number): Water | undefined => race.state.weather?.forecastWater(race.t, laps);

/** What to fit for the laps that are left, and when to stop again. */
function planRest(race: R, car: C, laps: number, stops: number): { tyre: Compound; after: number | null; then: Compound } {
  const times = timesOf(race.track, wearOf(car));
  const water = waterAhead(race, laps);
  const plans = [...strategies(laps, Math.min(stops, laps - 1), times, water)];
  if (laps > stops + 1)
    for (const { stints, loss } of strategies(laps, stops + 1, times, water)) plans.push({ stints, loss: loss + stopCost(race.track) });
  const { stints } = plans.reduce((a, b) => (b.loss < a.loss ? b : a));
  return { tyre: stints[0]!.tyre, after: stints[1] ? stints[0]!.laps : null, then: (stints[1] ?? stints[0]!).tyre };
}

/** A player's call. */
export function callPit(race: R, car: C, value: unknown): true | string {
  const { pits } = race.state;
  const { pit } = car.ext;
  if (!pits) return 'no pit lane here';
  if (!race.racing(car)) return 'out of the race';
  if (car.path === 'pit') return 'already in the pits';
  if (beyondRepair(car.ext.damage)) return 'the car is beyond repair';
  if (value === 'stay') {
    if (!pit.plan) return 'no stop planned';
    // The crew asks again later, or never if the race is nearly over.
    const lap = Math.max(car.lap, pit.plan.lap) + 3;
    const last = race.setup.laps - 1;
    pit.plan = lap <= last || (pit.stops < pits.required && car.lap < last) ? { ...pit.plan, lap: Math.min(lap, last), called: false } : null;
    pit.quietUntil = lap;
    if (car.ext.limp < 1) car.ext.stayUntil = lap;
    race.planBranch(car, null);
    return true;
  }
  const tyre = COMPOUNDS.find((c) => c === value);
  if (!tyre) return 'no such tyres';
  const lap = nextChance(pits, car);
  if (lap >= race.setup.laps) return 'too late to stop';
  pit.plan = { lap, tyre, called: true };
  pit.quietUntil = 0;
  // It takes the place of the next planned stop. If that was the last, the crew takes over.
  if (!pit.later?.length) pit.later = null;
  // It may be past the point where it is usually asked.
  race.planBranch(car, null);
  delete car.branchDecided.pit;
  return true;
}

/** A player's new plan for the rest of the race. null: the crew decides again. */
export function changePlan(race: R, car: C, value: unknown): true | string {
  const { pits } = race.state;
  const { pit } = car.ext;
  if (!pits) return 'no pit lane here';
  if (!race.racing(car)) return 'out of the race';
  if (value === null) {
    pit.later = null;
    return true;
  }
  if (car.path === 'pit') return 'already in the pits';
  if (beyondRepair(car.ext.damage)) return 'the car is beyond repair';
  const stops = value as PlannedStop[];
  const { laps } = race.setup;
  if (stops.some((s, i) => s.lap < (i === 0 ? nextChance(pits, car) : stops[i - 1]!.lap + 1) || s.lap >= laps)) return 'too late for that stop';
  if (pit.stops + stops.length < pits.required) return 'a stop is required';
  const [first, ...later] = stops;
  pit.plan = first ? { ...first, called: false } : null;
  pit.later = later;
  race.planBranch(car, null);
  delete car.branchDecided.pit;
  return true;
}

/** The first lap at the end of which a car can still come in. The grid counts as lap 0, and the pit lane opens on lap 1. */
const nextChance = (pits: PitLane, car: C) => Math.max(1, car.s > pits.split ? car.lap + 1 : car.lap);

/** Asked once a lap, and again after a call: into the pits at the end of this one? */
export function comesIn(race: R, car: C): boolean {
  const { pits } = race.state;
  const { pit, tyre } = car.ext;
  const left = race.setup.laps - car.lap;
  // A wreck comes in even on the last lap. Anything else can limp to the finish.
  const wreck = beyondRepair(car.ext.damage);
  if (!pits || (left < 1 && !wreck)) return false;
  // Too late to brake for it: next time round.
  const toLimit = (pits.split - car.s + race.lapLength) % race.lapLength + pits.from;
  if (car.v > race.brakingSpeed(car, toLimit, PIT_LIMIT) * 1.1) {
    if (pit.plan && pit.plan.lap <= car.lap) pit.plan.lap = car.lap + 1;
    return false;
  }
  if (wreck) return true;
  if (pit.plan?.called) return pit.plan.lap <= car.lap;
  const water = waterAhead(race, left);
  if (water && car.lap >= pit.quietUntil) rethink(race, car, left, water);
  if (car.ext.limp < 1) {
    if (car.lap < car.ext.stayUntil) return false;
    const due = pit.plan?.lap === car.lap;
    if (!due) pit.later = null;
    // In the rain, tyres meant for a later lap may be wrong for this one.
    const planned = due || !water ? pit.plan?.tyre : undefined;
    pit.plan = { lap: car.lap, tyre: planned ?? planRest(race, car, left, 0).tyre, called: false };
    return true;
  }

  if (car.lap >= pit.quietUntil && needsFuel(race, car, ((pits.split - car.s + race.lapLength) % race.lapLength) + boxOf(pits, car))) {
    // Whatever the plan was, for these tyres it is now. A player's later stops stay.
    pit.plan = { lap: car.lap, tyre: pit.plan?.tyre ?? planRest(race, car, left, 0).tyre, called: false };
    return true;
  }

  const times = timesOf(race.track, wearOf(car));
  // Until its next stop, or the end: what damage costs, and tyres that won't last.
  const until = pit.plan ? Math.max(0, pit.plan.lap - car.lap) : left;
  const slow = (1 - damagePace(car)) * times.lap * until;
  // A player who plans a long stint gets it. With rain about, rethink() has seen to the tyres.
  const worn = pit.later || water
    ? 0
    : stintLoss(tyre.compound, until, times, tyre.wear) - Math.min(...DRY_COMPOUNDS.map((c) => stintLoss(c, until, times)));
  // A planned stop only moves forward, which costs a little. An extra one costs all of it.
  const cost = pit.plan ? EARLY_COST : stopCost(race.track) + Math.max(0, repairSeconds(car) - STOP);
  const unplanned = slow + worn > cost + 3;
  const due = pit.plan !== null && pit.plan.lap <= car.lap;
  if (!unplanned && !due) return false;
  // Never make a teammate wait for this one, unless there is no choice or a player planned it.
  const waits = !(due && pit.later) && race.cars.some((o) => o !== car && o.state !== 'retired' && o.entry.driver.team === car.entry.driver.team && onItsWay(o));
  if (waits && left > 1) {
    if (pit.plan && due) pit.plan.lap = car.lap + 1;
    return false;
  }
  if (!due) {
    const { tyre: next } = planRest(race, car, left, 0);
    pit.plan = { lap: car.lap, tyre: next, called: false };
    // An accident has upset a player's plan.
    pit.later = null;
  }
  return true;
}

/** How much more a new plan must save to take the place of a player's (s). */
const PLAYER_MARGIN = 10;

/**
 * Rain, or a road that dries: is another plan than the crew's own better by now? Compares stopping
 * after each of the laps to come, or never, with at most one more stop after that.
 */
function rethink(race: R, car: C, left: number, water: Water): void {
  const { pit, tyre } = car.ext;
  const times = timesOf(race.track, wearOf(car));
  const tyres = tyresFor(water);
  const stop = stopCost(race.track);
  /** Each tyre fitted after `lap` more laps, to the end. */
  const toEnd = Array.from({ length: left }, (_, lap) =>
    tyres.map((c) => ({ tyre: c, loss: stintLoss(c, left - lap, times, 0, water.slice(lap)) + tooFar(left - lap, times) })),
  );
  const cheapest = <T extends { loss: number }>(all: readonly T[]) => all.reduce((a, b) => (b.loss < a.loss ? b : a));
  const endBest = toEnd.map(cheapest);
  /** From a stop for `c` after `lap` more laps, to the end. */
  const after = (c: Compound, lap: number): number => {
    const rest = water.slice(lap);
    let best = stintLoss(c, left - lap, times, 0, rest) + tooFar(left - lap, times);
    for (let laps = 1; laps < left - lap; laps++)
      best = Math.min(best, stintLoss(c, laps, times, 0, rest) + stop + endBest[lap + laps]!.loss);
    return best + stop;
  };
  const until = (lap: number) => stintLoss(tyre.compound, lap, times, tyre.wear, water);
  const missing = pit.stops < (race.state.pits?.required ?? 0);
  const never = until(left) + (missing ? NO_STOP_PENALTY : 0);

  let best = { loss: never, plan: null as PitPlan | null };
  for (let lap = 0; lap < left; lap++) {
    const before = until(lap);
    for (const c of tyres) {
      const loss = before + after(c, lap);
      if (loss < best.loss) best = { loss, plan: { lap: car.lap + lap, tyre: c, called: false } };
    }
  }
  const { plan } = pit;
  const wait = plan && Math.max(0, plan.lap - car.lap);
  const asPlanned = plan && wait !== null && wait < left ? until(wait) + after(plan.tyre, wait) : never;
  // A player's plan only makes way when the weather has made it clearly wrong.
  if (best.loss >= asPlanned - pit.nerve - (pit.later ? PLAYER_MARGIN : 0)) return;
  pit.plan = best.plan;
  pit.later = null;
}

/** In the pits before its stop, or about to come in. */
const onItsWay = (car: C) => (car.path === 'pit' ? !(car.ext.pit.work !== null && car.ext.pit.work <= 0) : car.branch === 'pit' && car.branchLap === car.lap);

// --- In the pit lane -------------------------------------------------------------------

export function enterPits(race: R, car: C): void {
  car.ext.pit.work = null;
  race.event('pit-in', [car.idx], car.lap);
}

export function leavePits(race: R, car: C): void {
  car.ext.pit.work = null;
  race.event('pit-out', [car.idx], race.positionOf(car.idx) + 1);
}

/** The speed limit, the box, and braking for both. */
export function driveInPits(race: R, car: C, target: DriveTarget): void {
  const { pits } = race.state;
  if (!pits || car.finished) return;
  if (car.path !== 'pit') {
    if (car.path === 'main' && car.lap > 0) giveRoom(race, pits, car, target);
    // The limit can start soon after the split: brake for it on the lap.
    if (car.branch !== 'pit' || car.branchLap !== car.lap) return;
    const toLimit = pits.split - car.s + pits.from;
    if (toLimit > 0) target.v = Math.min(target.v, race.brakingSpeed(car, toLimit, PIT_LIMIT));
    // On an oval the way in is fast and full of cars: stay on the inside, not out wide and then across them.
    if (isOval(race.track) && car.s < pits.split && target.d * pits.entrySide < OVAL_ENTRY) {
      target.d = OVAL_ENTRY * pits.entrySide;
      target.follow = false;
    }
    return;
  }
  const { work } = car.ext.pit;
  if (car.s < pits.to) target.v = Math.min(target.v, race.brakingSpeed(car, pits.from - car.s, PIT_LIMIT));
  if (car.s > pits.to) {
    if (car.s > race.pathOf(car).length - MERGE_BEFORE) {
      target.d = pits.exitSide * (race.pathOf(car).width / 2 - 1.6);
      target.follow = false;
    }
    return;
  }
  if (car.s < pits.from) return;
  target.follow = false;
  target.d = pits.lane;
  if (work !== null && work <= 0) return;
  const box = boxOf(pits, car);
  if (car.s > box - TURN_IN) target.d = pits.side;
  // Behind its teammate, if that one is still there.
  const stop = work === null && boxTaken(race, pits, car) ? box - QUEUE_GAP : box;
  target.v = Math.min(target.v, car.s > stop - 0.3 ? 0 : Math.max(1.5, race.brakingSpeed(car, stop - car.s)));
}

const boxTaken = (race: R, pits: PitLane, car: C) =>
  race.cars.some((o) => o !== car && o.path === 'pit' && o.state !== 'retired' && o.ext.pit.work !== null && o.ext.pit.work > 0 && boxOf(pits, o) === boxOf(pits, car));

/**
 * Cars on the lap pass on the other side of one that slows down for the pits.
 * Where the pit lane joins, a car leaving the pits stays on its own side until it is up to speed,
 * and the cars on the lap keep to the other.
 */
function giveRoom(race: R, pits: PitLane, car: C, target: DriveTarget): void {
  const lap = race.lapLength;
  const comingIn = car.branch === 'pit' && car.branchLap === car.lap;
  const toSplit = (pits.split - car.s + lap) % lap;
  if (!comingIn && toSplit < ENTRY_ROOM && target.d * pits.entrySide > -1.5) {
    const slowing = race.cars.some((o) => {
      if (o === car || !race.racing(o)) return false;
      if (o.path === 'pit') return o.s < 30;
      const ahead = toSplit - ((pits.split - o.s + lap) % lap);
      return o.path === 'main' && o.branch === 'pit' && o.branchLap === o.lap && ahead > -5 && ahead < 150;
    });
    if (slowing) {
      target.d = -Math.min(1.5, roomBelowWall(race, car)) * pits.entrySide;
      target.follow = false;
    }
  }
  const past = ((car.s - pits.merge + MERGE_BEFORE + lap) % lap) - MERGE_BEFORE;
  if (past > MERGE_AFTER) return;
  const edge = race.pathOf(car).width / 2 - 1.6;
  if (car.rejoining === 'pit') {
    target.d = pits.exitSide * edge;
    target.follow = false;
  } else if (target.d * pits.exitSide > -1.5 && race.cars.some((o) => o !== car && leaving(race, o) && fromMerge(race, pits, o) > past - 5)) {
    // A car whose line is over there already is left on it: in a bend it holds that better.
    target.d = -Math.min(1.5, roomBelowWall(race, car)) * pits.exitSide;
    target.follow = false;
  }
}

/** On the ovals a car that comes in keeps this far to the side of the pit lane before it (m from the middle). */
const OVAL_ENTRY = 2.2;

/** This far before the split (m). */
const ENTRY_ROOM = 300;
/** Room is made from here to here around the merge (m). */
const MERGE_BEFORE = 180;
const MERGE_AFTER = 150;

/** On its way out of the pits, or only just back on the lap. */
const leaving = (race: R, o: C) => race.racing(o) && (o.path === 'pit' ? o.s > race.state.pits!.to : o.rejoining === 'pit');

/** How far past the merge a car leaving the pits is (m, negative before it). */
const fromMerge = (race: R, pits: PitLane, o: C) =>
  o.path === 'pit' ? o.s - race.pathOf(o).length : (o.s - pits.merge + race.lapLength) % race.lapLength;

/** Is it worth staying in the box longer to put everything right? Broken tyres are changed anyway. */
const worthRepairing = (race: R, car: C) =>
  (1 - damagePace(car)) * timesOf(race.track).lap * (lapsLeft(race, car) - 0.5) > repairSeconds(car) - STOP;

/** Whole laps after this one. The lap counter goes up in the pit lane, before or after the box. */
const lapsLeft = (race: R, car: C) => race.setup.laps - (car.overLine ? car.lap - 1 : car.lap);

export function runPits(race: R, dt: number): void {
  const { pits } = race.state;
  if (!pits) return;
  for (const car of race.cars) {
    const { pit } = car.ext;
    callInDamaged(race, pits, car);
    if (car.path !== 'pit' || !race.racing(car)) {
      car.parked = false;
      continue;
    }
    const atBox = Math.abs(boxOf(pits, car) - car.s) < TURN_IN;
    // The engine's cars can't turn as sharply as real ones do around a pit box, and would clip the
    // neighbours. So a car going into or out of its box passes through others, as in a jam.
    if (atBox) car.phaseT = Math.max(car.phaseT, 2 * dt);
    if (pit.work === null) {
      const toBox = boxOf(pits, car) - car.s;
      // Standing behind its teammate is no traffic jam.
      car.parked = toBox > 1 && toBox < QUEUE_GAP + 1 && boxTaken(race, pits, car);
      if (car.v < 0.2 && Math.abs(toBox) < 1) {
        if (beyondRepair(car.ext.damage)) {
          race.fail(car, 'retired');
          continue;
        }
        car.parked = true;
        pit.repairing = car.ext.limp < 1 || worthRepairing(race, car);
        const tyres = STOP + race.rng() * STOP_SPREAD + (race.rng() < FUMBLE_CHANCE ? FUMBLE : 0);
        const { fuel } = car.ext;
        const filling = fuel === null ? 0 : fillTime(fuel, lapsLeft(race, car) + 1);
        // The tyres are changed during the repair, and while the fuel goes in.
        pit.work = Math.max(tyres, filling, pit.repairing ? repairSeconds(car, race.rng()) : 0);
        race.event('pit-stop', [car.idx], pit.work, pit.plan?.tyre ?? car.ext.tyre.compound);
      }
    } else if (pit.work > 0) {
      pit.work = Math.max(0.001, pit.work - dt);
      if (pit.work === 0.001 && clear(race, car)) {
        pit.work = 0;
        car.parked = false;
        finishStop(race, car);
      }
    }
  }
}

/** A car that has just been broken comes in as soon as it can. */
function callInDamaged(race: R, pits: PitLane, car: C): void {
  const { ext } = car;
  if (ext.limp === 1) {
    ext.calledIn = false;
    return;
  }
  if (ext.calledIn || car.path !== 'main' || car.lap < 1) return;
  ext.calledIn = true;
  const lap = car.s > pits.split ? car.lap + 1 : car.lap;
  if (lap >= race.setup.laps && !beyondRepair(ext.damage)) return;
  const tyre = ext.pit.plan?.tyre ?? planRest(race, car, Math.max(1, race.setup.laps - lap), 0).tyre;
  if (ext.pit.plan?.lap !== lap) ext.pit.later = null;
  ext.pit.plan = { lap, tyre, called: false };
  ext.stayUntil = 0;
  // It may be past the point where it is usually asked.
  if (car.branch !== 'pit') delete car.branchDecided.pit;
}

/** Seconds the crew takes to get to a wreck, how fast they turn it (rad/s) and push it (m/s), and how far in (m). */
const PUSH = { after: 2, turn: 0.5, speed: 1.5, into: 6.5 };

/** After every move: a car that retires at its box is pushed back into the garage, out of its teammate's way. */
export function intoGarage(race: R, car: C, dt: number): void {
  const { pits } = race.state;
  if (car.state !== 'retired' || car.path !== 'pit' || !pits || car.stateT < PUSH.after) return;
  if (Math.abs(boxOf(pits, car) - car.s) > 1.5) return;
  const side = Math.sign(pits.side);
  // Nose to the lane.
  const nose = D.atan2(side * car.tz, -side * car.tx);
  const turn = D.atan2(D.sin(nose - car.yaw), D.cos(nose - car.yaw));
  car.yaw += Math.sign(turn) * Math.min(Math.abs(turn), PUSH.turn * dt);
  const left = race.pathOf(car).width / 2 + PUSH.into - side * car.d;
  if (Math.abs(turn) > 0.6 || left <= 0) return;
  const step = side * Math.min(left, PUSH.speed * dt);
  car.x -= car.tz * step;
  car.z += car.tx * step;
}

/** Nobody is about to come past on the way to a box further on, or to the exit. */
function clear(race: R, car: C): boolean {
  const pits = race.state.pits!;
  return !race.cars.some((o) => {
    const behind = car.s - o.s;
    if (o === car || o.path !== 'pit' || o.state === 'retired' || o.v < 5 || behind < -3 || behind > RELEASE_GAP) return false;
    const stopsBefore = (o.ext.pit.work === null || o.ext.pit.work > 0) && boxOf(pits, o) < car.s - 1;
    return !stopsBefore;
  });
}

function finishStop(race: R, car: C): void {
  const { pit, tyre } = car.ext;
  tyre.compound = pit.plan?.tyre ?? tyre.compound;
  tyre.wear = 0;
  if (car.ext.fuel !== null) car.ext.fuel = Math.max(car.ext.fuel, fuelFor(lapsLeft(race, car) + 1));
  if (pit.repairing) repair(race, car);
  else repair(race, car, TYRE_PARTS);
  pit.repairing = false;
  pit.stops++;
  // A stint this long, and then perhaps another stop.
  const left = lapsLeft(race, car);
  const lap = race.setup.laps - left;
  if (pit.later) {
    // The player's next stop, unless this one came later than it.
    pit.later = pit.later.filter((stop) => stop.lap > lap);
    const next = pit.later.shift();
    pit.plan = next ? { ...next, called: false } : null;
    return;
  }
  const { after, then } = left > 1 ? restAfter(race, car, tyre.compound, left) : { after: null, then: tyre.compound };
  pit.plan = after === null ? null : { lap: lap + after, tyre: then, called: false };
}

/** On these tyres with this many laps to go: is another stop worth it, and when? */
function restAfter(race: R, car: C, tyre: Compound, laps: number): { after: number | null; then: Compound } {
  const times = timesOf(race.track, wearOf(car));
  const water = waterAhead(race, laps);
  let best = { after: null as number | null, then: tyre, loss: stintLoss(tyre, laps, times, 0, water) + tooFar(laps, times) };
  for (let after = 1; after < laps; after++)
    for (const then of tyresFor(water)) {
      const loss = stintLoss(tyre, after, times, 0, water) + stintLoss(then, laps - after, times, 0, water?.slice(after)) + stopCost(race.track);
      if (loss < best.loss) best = { after, then, loss };
    }
  return best;
}

/** The race asks for a stop, and it never made one. */
export function missedStop(race: R, car: C): void {
  if (race.state.pits && car.ext.pit.stops < race.state.pits.required) race.addPenalty(car, NO_STOP_PENALTY, 'no pit stop');
}

/** Tyre, wear, stops, plan and later stops: the order of the channels in index.ts. */
export const pitChannels = ({ ext: { tyre, pit } }: C): number[] => [
  COMPOUNDS.indexOf(tyre.compound),
  tyre.wear,
  pit.stops,
  encodePlan(pit.plan),
  pit.later?.length ?? -1,
];

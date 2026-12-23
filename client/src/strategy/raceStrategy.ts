/** The strategy during a race: what each of the player's cars has done and is planned to do, and changing it. */
import { sampleCar, sampleChannel, type TimelineView, type Track } from 'race-manager-3d-engine';
import { TYRES } from '../../../rules/openwheel/tyres';
import { outlook, type Outlook, type RaceSoFar } from '../../../rules/openwheel/pits';
import type { ServerMessage } from '../../../shared/protocol';
import {
  decodePlan,
  FLAG,
  LAPS_WITHOUT_STOP,
  LATER_CHANNEL,
  MODE_CHANNEL,
  MODES,
  PLAN_CHANNEL,
  STOPS_CHANNEL,
  TICK_RATE,
  WEAR_CHANNEL,
  type CommandBody,
  type Compound,
  type RaceSetup,
} from '../../../shared/race';
import type { PlannedStop, Strategy } from '../../../shared/strategy';
import type { ForecastLap, WeatherReport } from '../../../shared/weather';
import { h } from '../dom';
import { tyreOf } from '../race/tyreText';
import { legend, StrategyChart, tyreMark, type ChartSet } from './chart';
import { drawEditor } from './editor';
import { moveStop, raceClock, stopsAhead, waterFrom, type Room } from './plans';
import { driverWear, fact, lifeText, nameplate, pitTime, windowText, type PlannerCar } from './planner';
import './strategy.css';

type CommandResult = Extract<ServerMessage, { type: 'commandResult' }>;

/** The tyre wear is looked at this often (s). */
const TRACE_STEP = 2;
/** The last chance to change a stop is this far before the pit lane (m): the car has to brake, and the picture is behind. */
const TOO_LATE = 450;

interface Pending {
  ref: number;
  stops: PlannedStop[] | null;
  tick: number | null;
}

class CarStrategy {
  readonly element: HTMLElement;
  /** Laps of the next pit window, for the teammate's card. */
  window: { from: number; to: number } | null = null;
  known: readonly PlannedStop[] = [];
  /** What the weather was, and the forecast. */
  weather: readonly ForecastLap[] = [];
  /** Water on the road now. */
  water = 0;
  private readonly view = new StrategyChart(null);
  private readonly editing: StrategyChart;
  private readonly editor = h('div', { className: 'plan-editor' });
  private readonly facts = h('dl', { className: 'plan-facts' });
  private readonly note = h('span', { className: 'small', role: 'status' });
  private readonly edit = h('button', { className: 'primary', onclick: () => this.open() }, 'Change the plan');
  private readonly crew = h('button', { onclick: () => this.ask(null) }, 'Leave it to the crew');
  private readonly send = h('button', { className: 'primary', onclick: () => this.draft && this.ask(this.draft) }, 'Send to the car');
  private readonly cancel = h('button', { onclick: () => this.close() }, 'Cancel');
  /** The stops being edited. */
  private draft: PlannedStop[] | null = null;
  private pending: Pending | null = null;
  private room: Room = { first: 1, last: 0, required: 0 };
  private readonly driverWear: number;
  private now: RaceSoFar = { lap: 0, tyre: 'medium', wear: 0, mode: 'balanced' };
  private history: ChartSet[] = [];
  private readonly trace: [number, number][][] = [[]];
  private tracedTo = -Infinity;

  constructor(
    private readonly car: number,
    who: PlannerCar,
    private readonly track: Track,
    private readonly laps: number,
    private readonly command: (car: number, command: CommandBody) => number | null,
  ) {
    this.driverWear = driverWear(who);
    this.editing = new StrategyChart({
      move: (stop, lap) => {
        if (this.draft) this.change(moveStop(this.draft, stop, lap, this.room));
      },
    });
    this.element = h(
      'section',
      { className: 'race-plan' },
      h('div', { className: 'plan-card' }, nameplate(who), h('div', { className: 'plan-main' }, this.view.element, this.editing.element)),
      this.facts,
      this.editor,
      h('div', { className: 'plan-buttons' }, this.edit, this.crew, this.send, this.cancel, this.note),
    );
    this.close();
  }

  private open(): void {
    this.setDraft(this.shown.map((s) => ({ ...s })));
  }

  private close(): void {
    this.setDraft(null);
  }

  private setDraft(stops: PlannedStop[] | null): void {
    this.draft = stops;
    const editing = stops !== null;
    this.view.element.hidden = this.edit.hidden = this.crew.hidden = editing;
    this.editing.element.hidden = this.editor.hidden = this.send.hidden = this.cancel.hidden = !editing;
    if (stops) this.change(stops);
  }

  private change(stops: PlannedStop[]): void {
    this.draft = stops;
    this.draw(this.editing, stops);
    drawEditor(this.editor, {
      plan: { start: this.now.tyre, stops },
      room: this.room,
      started: true,
      change: (plan) => this.change(plan.stops),
    });
    this.drawFacts(stops);
  }

  private ask(stops: PlannedStop[] | null): void {
    const ref = this.command(this.car, { type: 'strategy', value: stops });
    if (ref === null) return;
    this.pending = { ref, stops, tick: null };
    this.close();
  }

  answer(result: CommandResult): void {
    if (this.pending?.ref !== result.ref) return;
    if (result.ok) this.pending.tick = result.tick;
    else this.pending = null;
  }

  forgetUnanswered(): void {
    if (this.pending?.tick === null) this.pending = null;
  }

  /** The stops to come, as far as this player knows. */
  private shown: PlannedStop[] = [];
  private byPlayer = false;

  /** `visible`: whether anyone is looking. The tyre wear is followed all the same. */
  update(race: TimelineView & { from: number }, time: number, visible: boolean): void {
    const { car, laps, track } = this;
    this.follow(race, time);
    if (!visible) return;
    const sample = sampleCar(race, time, car);
    const lap = Math.max(0, sample.progress / track.lapLength);
    this.now = {
      lap: Math.min(laps, lap),
      tyre: tyreOf(race, time, car) as Compound,
      wear: sampleChannel(race, time, car, WEAR_CHANNEL),
      mode: MODES[sampleChannel(race, time, car, MODE_CHANNEL)]!,
      driverWear: this.driverWear,
    };
    if (this.pending?.tick != null && time * TICK_RATE > this.pending.tick + 8) this.pending = null;
    const later = sampleChannel(race, time, car, LATER_CHANNEL);
    const next = decodePlan(sampleChannel(race, time, car, PLAN_CHANNEL));
    this.byPlayer = later >= 0;
    this.shown = this.pending?.stops ?? stopsAhead(next, later, this.known);

    const split = track.branch('pit')?.out.mainS;
    const past = split !== undefined && (((sample.progress % track.lapLength) + track.lapLength) % track.lapLength) > split - TOO_LATE;
    const onLap = Math.max(1, sample.lap);
    const stopsMade = sampleChannel(race, time, car, STOPS_CHANNEL);
    this.room = {
      first: past ? onLap + 1 : onLap,
      last: split === undefined ? 0 : laps - 1,
      required: split !== undefined && laps > LAPS_WITHOUT_STOP && stopsMade === 0 ? 1 : 0,
    };
    this.history = this.setsSoFar(race, time);
    const over = (sample.flags & (FLAG.finished | FLAG.retired)) !== 0;
    const inPits = (sample.flags & FLAG.onBranch) !== 0;
    if (over || inPits) {
      if (this.draft) this.close();
    } else if (this.draft?.some((s, i) => s.lap < this.room.first + i)) {
      // The car has gone past a stop that was being moved about.
      this.change(this.draft.map((s, i) => ({ ...s, lap: Math.max(s.lap, this.room.first + i) })).filter((s) => s.lap <= this.room.last));
    }
    this.edit.disabled = over || inPits || this.room.first > this.room.last;
    this.crew.disabled = this.edit.disabled || !this.byPlayer;
    this.note.textContent = this.pending ? 'On its way to the car' : over ? '' : inPits ? 'In the pits' : this.byPlayer ? 'Your plan' : 'The crew’s plan';
    if (this.draft) return;
    if (over) this.shown = [];
    this.draw(this.view, this.shown);
    this.drawFacts(this.shown, over);
  }

  private follow(race: TimelineView & { from: number }, time: number): void {
    const { car, track } = this;
    for (let t = Math.max(race.from, this.tracedTo + TRACE_STEP); t <= time; t += TRACE_STEP) {
      this.tracedTo = t;
      const lap = Math.max(0, sampleCar(race, t, car).progress / track.lapLength);
      const wear = sampleChannel(race, t, car, WEAR_CHANNEL);
      const line = this.trace.at(-1)!;
      if (line.length && wear < line.at(-1)![1] - 0.001) this.trace.push([[lap, wear]]);
      else if (lap <= this.laps) line.push([lap, wear]);
    }
  }

  /** The tyres it has used and the ones that are on, up to its next stop. */
  private setsSoFar(race: TimelineView & { from: number }, time: number): ChartSet[] {
    const of = (type: string) => race.events.filter((e) => e.type === type && e.cars[0] === this.car && e.t <= time);
    const entered = of('pit-in');
    const stops = of('pit-stop').map((e, i) => ({ t: e.t, lap: entered[i]?.value ?? 0, tyre: e.note as Compound }));
    // Someone who joined after the first stop doesn't know what the car started on.
    const start = !stops[0] || race.from < stops[0].t ? (tyreOf(race, Math.max(0, race.from), this.car) as Compound) : null;
    const sets = [...(start ? [{ lap: 0, tyre: start }] : []), ...stops];
    return sets.map(({ lap, tyre }, i) => {
      const to = sets[i + 1]?.lap ?? this.laps;
      // As worn as it really was, for someone who saw it.
      const seen = this.trace.at(i - sets.length) ?? [[to, (to - lap) / TYRES[tyre].life]];
      return { tyre, from: lap, to, line: [[lap, 0], ...seen] };
    });
  }

  private outlook(stops: readonly PlannedStop[]): Outlook {
    const { track, laps, now, weather, water } = this;
    return outlook(track, laps, now, stops, waterFrom(weather, Math.floor(now.lap), laps, water));
  }

  private draw(chart: StrategyChart, stops: readonly PlannedStop[]): void {
    const { laps, history, now } = this;
    const { windows, wearing } = this.outlook(stops);
    const past = history.slice(0, -1);
    const on = history.slice(-1).flatMap((set): ChartSet[] => {
      // What is on the car: as it has worn so far, and from there on at the rate of the mode it is in.
      const at = Math.max(set.from, now.lap);
      return [
        { ...set, to: at, line: [...set.line, [now.lap, now.wear]] },
        { ...set, from: at, to: Math.max(at, stops[0]?.lap ?? laps), line: wearing[0]!, same: true },
      ];
    });
    const ahead = stops.map(({ lap, tyre }, i): ChartSet => ({ tyre, from: lap, to: stops[i + 1]?.lap ?? laps, line: wearing[i + 1]! }));
    chart.draw({ laps, weather: this.weather, sets: [...past, ...on, ...ahead], stops: [...stops], windows, now: now.lap, trace: this.trace });
  }

  /** The race so far takes `elapsed` seconds. */
  elapsed = 0;
  teammate: { name: string; window: { from: number; to: number } | null } | null = null;

  private drawFacts(stops: readonly PlannedStop[], over = false): void {
    const { now, track, teammate } = this;
    const ahead = this.outlook(stops);
    this.window = over ? null : (ahead.windows[0] ?? null);
    const other = teammate?.window;
    const both = this.window && other ? { from: Math.max(this.window.from, other.from), to: Math.min(this.window.to, other.to) } : null;
    this.facts.replaceChildren(
      fact('Tyres now', `${lifeText(now.wear)} `, tyreMark(now.tyre)),
      ...(over ? [] : [fact('Estimated race time', h('b', { className: 'plan-time' }, raceClock(this.elapsed + ahead.time)))]),
      ...(over || !stops.length ? [] : [fact('Of that, stops to come', pitTime(track, stops.length))]),
      ...(over ? [] : [this.window ? fact('Next pit window', `${windowText(this.window)} `, tyreMark(stops[0]!.tyre)) : fact('Next pit window', 'No stop planned')]),
      ...(both && both.from <= both.to ? [fact(`Same window as ${teammate!.name}`, windowText(both))] : []),
    );
  }
}

export class RaceStrategy {
  readonly element: HTMLElement;
  private readonly cars = new Map<number, CarStrategy>();
  private weather: readonly ForecastLap[];

  constructor(
    private readonly setup: RaceSetup,
    cars: Iterable<number>,
    describe: (car: number) => PlannerCar,
    track: Track,
    command: (car: number, command: CommandBody) => number | null,
  ) {
    this.weather = Array.from({ length: setup.laps }, (_, i) => ({ lap: i + 1, rain: 0, water: 0 }));
    for (const car of cars) this.cars.set(car, new CarStrategy(car, describe(car), track, setup.laps, command));
    this.element = h(
      'section',
      { className: 'race-strategy', hidden: true },
      h(
        'header',
        { className: 'plan-head' },
        h('h2', {}, 'Race strategy'),
        legend(true),
        h('button', { onclick: () => (this.element.hidden = true) }, 'Close'),
      ),
      ...[...this.cars.values()].map((c) => c.element),
    );
  }

  toggle(): void {
    this.element.hidden = !this.element.hidden;
  }

  /** What the server says this player's cars are planned to do. */
  setPlans(strategies: Record<string, Strategy>): void {
    for (const [car, strategy] of this.cars) strategy.known = strategies[this.setup.entries[car]!.driverId]?.stops ?? [];
  }

  /** The leader's lap and the ones to come are as forecast now. The laps before stay as they were. A dry race has no forecast. */
  setWeather({ water, forecast }: WeatherReport): void {
    const from = forecast[0]?.lap ?? Infinity;
    this.weather = [...this.weather.filter((f) => f.lap < from), ...forecast];
    for (const car of this.cars.values()) Object.assign(car, { weather: this.weather, water });
  }

  answer(result: CommandResult): void {
    for (const car of this.cars.values()) car.answer(result);
  }

  forgetUnanswered(): void {
    for (const car of this.cars.values()) car.forgetUnanswered();
  }

  update(race: TimelineView & { from: number }, time: number): void {
    for (const [car, strategy] of this.cars) {
      const [other] = [...this.cars].filter(([o]) => o !== car);
      strategy.teammate = other ? { name: this.setup.entries[other[0]]!.name, window: other[1].window } : null;
      strategy.elapsed = Math.max(0, time - race.startTime);
      strategy.update(race, time, !this.element.hidden);
    }
  }
}

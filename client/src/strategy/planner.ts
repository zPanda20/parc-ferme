/** The strategy planner before a race: several plans for each of the player's cars, and which one it races to. */
import { Track } from 'race-manager-3d-engine';
import { bestStrategies, outlook, stopCost, type Outlook } from '../../../rules/openwheel/pits';
import { range } from '../../../rules/openwheel/ovals';
import { engineWear } from '../../../rules/openwheel/carSetup';
import { wearRate } from '../../../rules/openwheel/drivers';
import type { Engine } from '../../../shared/carSetup';
import type { Skills, Trait } from '../../../shared/drivers';
import type { RoomState } from '../../../shared/protocol';
import { LAPS_WITHOUT_STOP } from '../../../shared/race';
import type { Strategy } from '../../../shared/strategy';
import { hasPitLane, trackDef } from '../../../shared/track';
import type { ForecastLap } from '../../../shared/weather';
import { h, inkOn } from '../dom';
import { teamLogo } from '../teams/teamLogo';
import { TYRE_NAMES } from '../race/tyreText';
import { legend, strip, StrategyChart, tyreMark, type ChartSet } from './chart';
import { drawEditor } from './editor';
import { moveStop, planSummary, raceClock, samePlan, waterFrom, type Room } from './plans';
import './strategy.css';

export interface PlannerCar {
  driverId: string;
  name: string;
  team: string;
  teamId: string;
  colours: readonly [string, string];
  /** Some drivers wear their tyres faster than others. */
  skills: Skills;
  traits: readonly Trait[];
  /** So does a heavier engine. */
  engine?: Engine | undefined;
}

export const driverWear = ({ skills, traits, engine }: Pick<PlannerCar, 'skills' | 'traits' | 'engine'>): number => wearRate(skills, traits) * engineWear(engine);

export interface PlannerRace {
  trackId: string;
  laps: number;
  /** For every lap of the race. */
  forecast: readonly ForecastLap[];
  cars: PlannerCar[];
  /** The plans the cars have now, by driver id. */
  strategies: Record<string, Strategy>;
}

/** The plans someone is comparing for one car. `chosen`: null for the crew's. */
interface Drafts {
  /** The circuit and laps they are for, and the forecast our suggestions were made for. */
  race: string;
  forecast: string;
  /** The player has changed one. */
  edited: boolean;
  plans: Strategy[];
  chosen: number | null;
  /** What was asked for, as JSON: the answers may come back late. */
  sent: Set<string>;
}

const MOST_PLANS = 5;

/** Kept while the planner is closed. */
const drafts = new Map<string, Drafts>();

/** The cars this player makes the plans for (the server has the last word). */
export function plannedCars(room: RoomState, me: string): PlannerCar[] {
  const mine = room.seats.find((s) => s.playerId === me);
  const here = (id: string | null) => room.players.some((p) => p.id === id && p.connected);
  return room.seats
    .filter(({ role, driverId, teamId, playerId }) => {
      if (role !== 'driver' || !driverId) return false;
      return playerId === me || (mine?.role === 'principal' && mine.teamId === teamId && !here(playerId));
    })
    .map((seat) => {
      const team = room.teams.find((t) => t.id === seat.teamId)!;
      const { skills, traits } = room.drivers.find((d) => d.id === seat.driverId)!;
      return { driverId: seat.driverId!, name: seat.label, team: team.name, teamId: team.id, colours: team.colours, skills, traits, ...(room.cars === 'open-wheel' && { engine: team.engine }) };
    });
}

const setsOf = ({ start, stops }: Strategy, laps: number): Omit<ChartSet, 'line'>[] =>
  [{ lap: 0, tyre: start }, ...stops].map(({ lap, tyre }, i) => ({ tyre, from: lap, to: stops[i]?.lap ?? laps }));

/** Whose card it is, in the team's colours. */
export const nameplate = ({ name, team, teamId, colours }: Pick<PlannerCar, 'name' | 'team' | 'teamId' | 'colours'>): HTMLElement => {
  const [first, last] = [name.split(' ').slice(0, -1).join(' '), name.split(' ').at(-1)!];
  return h(
    'div',
    { className: 'plan-name', style: { '--team': colours[0], '--team-2': colours[1], '--ink': inkOn(colours[0]) } },
    teamLogo(teamId, 'badge'),
    h('span', {}, first),
    h('b', {}, last),
    h('span', { className: 'plan-team' }, team),
  );
};

export const fact = (name: string, ...value: (Node | string)[]): HTMLElement => h('div', { className: 'plan-fact' }, h('dt', {}, name), h('dd', {}, ...value));

export const windowText = ({ from, to }: { from: number; to: number }): string => (from === to ? `Lap ${from}` : `Laps ${from} to ${to}`);

export class Planner {
  readonly element = h('dialog', { className: 'planner' });
  private track!: Track;
  private water: number[] = [];
  /** The quickest plans for this race, by the forecast, for each driver. */
  private readonly best = new Map<string, Strategy[]>();
  private bestFor = '';
  private selected: string | null = null;
  private readonly tabs = h('div', { className: 'plan-tabs' });
  private readonly name = h('div', {});
  private readonly chart = new StrategyChart({ move: (stop, lap, done) => this.move(stop, lap, done) });
  private readonly editor = h('div', { className: 'plan-editor' });
  private readonly list = h('div', { className: 'plan-list' });
  private readonly facts = h('dl', { className: 'plan-facts' });
  private readonly title = h('span', { className: 'small' });

  constructor(
    private race: PlannerRace,
    private readonly actions: { choose(driverId: string, strategy: Strategy | null): void; closed(): void },
  ) {
    this.element.setAttribute('aria-label', 'Race strategy');
    this.element.append(
      h(
        'header',
        { className: 'plan-head' },
        h('div', {}, h('h2', {}, 'Race strategy'), this.title),
        this.tabs,
        h('button', { className: 'primary', onclick: () => this.element.close() }, 'Done'),
      ),
      h(
        'div',
        { className: 'plan-body' },
        h('div', { className: 'plan-card' }, this.name, h('div', { className: 'plan-main' }, this.chart.element, legend(false))),
        this.facts,
        this.editor,
        this.list,
      ),
    );
    this.element.onclose = () => {
      this.element.remove();
      actions.closed();
    };
    this.update(race);
  }

  open(): void {
    document.body.append(this.element);
    this.element.showModal();
  }

  /** The room has changed, or a plan has. */
  update(race: PlannerRace): void {
    if (race.cars.length === 0) return this.element.close();
    if (race.trackId !== this.track?.def.id) this.track = new Track(trackDef(race.trackId));
    this.race = race;
    const { trackId, laps, forecast } = race;
    const about = JSON.stringify([trackId, laps, forecast]);
    if (about !== this.bestFor) {
      this.bestFor = about;
      this.water = waterFrom(forecast, 0, laps);
      this.best.clear();
    }
    for (const car of race.cars) this.sync(car.driverId);
    if (!race.cars.some((c) => c.driverId === this.selected)) this.selected = race.cars[0]!.driverId;
    this.draw();
  }

  /** Makes the first plans for a car, and takes over what the server says it has. */
  private sync(driverId: string): void {
    const { trackId, laps, strategies } = this.race;
    const race = `${trackId} ${laps}`;
    let draft = drafts.get(driverId);
    const forecast = JSON.stringify(this.race.forecast);
    // Other weather: new suggestions, unless the player has been working on the old ones.
    if (draft?.race !== race || (draft.forecast !== forecast && !draft.edited)) {
      drafts.set(driverId, (draft = { race, forecast, edited: false, plans: [...this.bestOf(driverId)], chosen: null, sent: new Set() }));
    }
    const given = strategies[driverId] ?? null;
    const chosen = draft.chosen === null ? null : draft.plans[draft.chosen]!;
    if (given ? chosen && samePlan(given, chosen) : !chosen) return void draft.sent.clear();
    if (draft.sent.has(JSON.stringify(given))) return;
    if (!given) return void (draft.chosen = null);
    const known = draft.plans.findIndex((p) => samePlan(p, given));
    if (known < 0 && draft.plans.length >= MOST_PLANS) draft.plans.pop();
    draft.chosen = known >= 0 ? known : draft.plans.push(given) - 1;
  }

  private wearOf(driverId: string): number {
    return driverWear(this.race.cars.find((c) => c.driverId === driverId)!);
  }

  private bestOf(driverId: string): Strategy[] {
    let best = this.best.get(driverId);
    if (!best) this.best.set(driverId, (best = bestStrategies(this.track, this.race.laps, 3, this.water, this.wearOf(driverId))));
    return best;
  }

  private get draft(): Drafts {
    return drafts.get(this.selected!)!;
  }

  private get room(): Room {
    const { trackId, laps } = this.race;
    const pits = hasPitLane(trackDef(trackId));
    return { first: 1, last: pits ? laps - 1 : 0, required: pits && laps > LAPS_WITHOUT_STOP ? 1 : 0 };
  }

  private choose(index: number | null): void {
    const { draft } = this;
    draft.chosen = index;
    const strategy = index === null ? null : draft.plans[index]!;
    draft.sent.add(JSON.stringify(strategy));
    this.actions.choose(this.selected!, strategy);
    this.draw();
  }

  private change(plan: Strategy, done = true): void {
    const { draft } = this;
    draft.plans[draft.chosen!] = plan;
    draft.edited = true;
    if (done) this.choose(draft.chosen);
    else this.draw();
  }

  private move(stop: number, lap: number, done: boolean): void {
    const { draft } = this;
    if (draft.chosen === null) return;
    const plan = draft.plans[draft.chosen]!;
    this.change({ ...plan, stops: moveStop(plan.stops, stop, lap, this.room) }, done);
  }

  private draw(): void {
    const { race, draft, track } = this;
    const { laps, cars, forecast } = race;
    const car = cars.find((c) => c.driverId === this.selected)!;
    // For the crew's: the kind of plan it will make.
    const plan = draft.chosen === null ? this.bestOf(car.driverId)[0]! : draft.plans[draft.chosen]!;
    const ahead = this.outlook(plan);
    this.title.textContent = `${track.def.name}, ${laps} ${laps === 1 ? 'lap' : 'laps'}`;
    this.tabs.replaceChildren(
      ...(cars.length < 2 ? [] : cars).map((c) =>
        h(
          'button',
          {
            className: c === car ? 'on' : '',
            onclick: () => {
              this.selected = c.driverId;
              this.draw();
            },
          },
          c.name,
        ),
      ),
    );
    this.name.replaceChildren(nameplate(car));
    this.element.classList.toggle('crew', draft.chosen === null);
    this.chart.draw({ laps, weather: forecast, sets: setsOf(plan, laps).map((set, i) => ({ ...set, line: ahead.wearing[i]! })), stops: plan.stops, windows: ahead.windows });
    this.drawFacts(plan, ahead);
    if (draft.chosen === null) {
      this.editor.replaceChildren(
        h('p', { className: 'small' }, 'Your crew makes the plan. It will be one of the quicker ones, like this. Pick a plan below to make it your own.'),
      );
    } else drawEditor(this.editor, { plan, room: this.room, started: false, change: (p) => this.change(p) });
    this.drawList();
  }

  private outlook({ start, stops }: Strategy): Outlook {
    return outlook(this.track, this.race.laps, { lap: 0, tyre: start, wear: 0, mode: 'balanced', driverWear: this.wearOf(this.selected!) }, stops, this.water);
  }

  private drawFacts(plan: Strategy, { time, windows, wear }: Outlook): void {
    const { track, race } = this;
    const slower = time - this.outlook(this.bestOf(this.selected!)[0]!).time;
    this.facts.replaceChildren(
      fact('Estimated race time', h('b', { className: 'plan-time' }, raceClock(time))),
      ...(plan.stops.length ? [fact('Of that, in the pits', pitTime(track, plan.stops.length))] : []),
      fact('Against the quickest plan', slower < 0.5 ? 'As quick' : `${Math.round(slower)} s slower`),
      ...plan.stops.map((stop, i) => fact(`Pit window${plan.stops.length > 1 ? ` ${i + 1}` : ''}`, `${windowText(windows[i]!)} `, tyreMark(stop.tyre))),
      ...setsOf(plan, race.laps).map(({ tyre, from, to }, i) =>
        fact(`${TYRE_NAMES[tyre]}, after ${to - from} ${to - from === 1 ? 'lap' : 'laps'}`, lifeText(wear[i]!)),
      ),
    );
    this.facts.append(h('p', { className: 'small' }, 'For balanced driving. Pushing wears tyres 35% faster, saving 30% slower.'));
    const tank = range(track);
    if (tank < Infinity) {
      const tooLong = setsOf(plan, race.laps).some(({ from, to }) => to - from > tank);
      this.facts.append(
        h('p', { className: 'small' }, `On an oval a full tank covers a stint of up to ${tank} laps. Pushing burns 20% more, saving 18% less, and running close behind another car up to 20% less.`),
        tooLong ? h('p', { className: 'small' }, 'Part of this plan is longer than that. Unless the driver saves enough, the crew calls the car in early for fuel.') : '',
      );
    }
    if (this.water.some((wet) => wet > 0))
      this.facts.append(h('p', { className: 'small' }, 'The forecast can be up to a quarter out on when the rain comes and goes. If that makes your plan clearly wrong, the crew changes it.'));
    if (!hasPitLane(track.def)) this.facts.append(h('p', { className: 'small' }, 'This circuit has no pit lane, so you only choose the starting tyres.'));
  }

  private drawList(): void {
    const { draft, race } = this;
    const row = (name: string, plan: Strategy | null, index: number | null) => {
      const on = draft.chosen === index;
      const pick = h(
        'button',
        { className: `plan-pick${on ? ' on' : ''}`, onclick: () => this.choose(index) },
        h('b', {}, name),
        plan ? strip({ laps: race.laps, sets: setsOf(plan, race.laps) }) : h('span', { className: 'small' }, 'No plan of your own'),
      );
      pick.setAttribute('aria-pressed', String(on));
      if (plan) pick.title = planSummary(plan);
      return h(
        'div',
        { className: 'plan-row' },
        pick,
        index !== null && h('button', { className: 'quiet', title: `Delete plan ${name}`, disabled: draft.plans.length === 1, onclick: () => this.remove(index) }, 'Delete'),
      );
    };
    this.list.replaceChildren(
      row('Crew', null, null),
      ...draft.plans.map((plan, i) => row(String.fromCharCode(65 + i), plan, i)),
      draft.plans.length < MOST_PLANS ? h('button', { className: 'plan-add', onclick: () => this.add() }, 'Add a plan') : '',
    );
  }

  /** A copy of the plan on screen. */
  private add(): void {
    const { draft } = this;
    const plan = draft.plans[draft.chosen ?? 0]!;
    this.choose(draft.plans.push({ start: plan.start, stops: plan.stops.map((s) => ({ ...s })) }) - 1);
  }

  private remove(index: number): void {
    const { draft } = this;
    draft.plans.splice(index, 1);
    draft.edited = true;
    if (draft.chosen === null || draft.chosen < index) return this.draw();
    if (draft.chosen === index) return this.choose(null);
    draft.chosen--;
    this.draw();
  }
}

/** "2 × 24 s": the way through the pit lane and the stop itself. */
export const pitTime = (track: Track, stops: number): string => `${stops > 1 ? `${stops} × ` : ''}${Math.round(stopCost(track))} s`;

export const lifeText = (wear: number): string => (wear > 1.005 ? 'Worn out' : `${Math.round((1 - wear) * 100)}% life`);

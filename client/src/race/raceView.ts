/** The race screen: takes the server's messages and shows the race about 1.5 s behind live. */
import { blankSample, leaderLap, sampleCar, standingsAt, type CarSample } from 'race-manager-3d-engine';
import { stockLivery, stockTeamOf } from '../../../liveries/stock-car/teams';
import type { RoomState, ServerMessage } from '../../../shared/protocol';
import type { CarResult, CommandBody, RaceEvent, RacePast, RaceSetup } from '../../../shared/race';
import type { WeatherReport } from '../../../shared/weather';
import type { EngineKind } from '../audio/engines';
import { player } from '../audio/player';
import { RaceSound } from '../audio/raceSound';
import { soundControl } from '../audio/soundControl';
import { h } from '../dom';
import { championText, nextRaceText, standingsTable } from '../lobby/season';
import { RaceStrategy } from '../strategy/raceStrategy';
import type { Strategy } from '../../../shared/strategy';
import { teamLogo } from '../teams/teamLogo';
import { isSpare, lookClass, lookFor } from '../theme/theme';
import { Broadcast, type View } from './broadcast';
import { CarHead } from './carHead';
import { buildCars, loadParts } from './cars';
import './display.css';
import { RaceDisplay } from './display';
import { everything } from './displayChoices';
import { DiveControl } from './diveControl';
import { Feed, lapTime } from './feed';
import { GapRibbon } from './gapRibbon';
import { MiniMap } from './miniMap';
import { ModeControls } from './modeControls';
import { PitControls } from './pitControls';
import { Captions } from './captions';
import { popover } from './popover';
import { Playback } from './playback';
import './race.css';
import './modern.css';
import './club.css';
import './retro.css';
import './glam.css';
import { Tower } from './tower';
import { forecastText, weatherNews, weatherNow, wetAhead } from './weatherText';
import { worldFor } from './world';

/** The text around the picture changes this often (ms). */
const TEXT_EVERY = 100;

const VIEWS: Record<View, string> = {
  tv: 'TV',
  chase: 'Chase',
  heli: 'Helicopter',
  top: 'Above',
  circuit: 'Whole circuit',
};

/** The team's engine; in races from before teams could choose, the V12. Stock cars all have the V8. */
const engineOf = (entry: RaceSetup['entries'][number] & { engine?: EngineKind }, stock: boolean): EngineKind => (stock ? 'v8' : (entry.engine ?? 'v12'));

/** What the results panel shows after a race of a season. */
const TABS = ['Race', 'Drivers', 'Teams'] as const;
type Tab = (typeof TABS)[number];

type RaceStart = Extract<ServerMessage, { type: 'raceStart' }>;

export interface RaceActions {
  /** False if there is no connection. */
  command(ref: number, car: number, command: CommandBody): boolean;
  startRace(laps: number): void;
  backToLobby(): void;
  leave(): void;
  /** What the button for that says, if there is no room to leave. */
  leaveText?: string;
  /** Opens the planner for the next race of a season. */
  planStrategy?(): void;
}

export class RaceView {
  readonly element: HTMLElement;
  readonly raceId: string;
  private readonly setup: RaceSetup;
  private readonly playback: Playback;
  /** Where every car is in the picture, in entry order. */
  private readonly cars: CarSample[];
  private readonly broadcast: Broadcast;
  private readonly sound: RaceSound;
  private readonly map: MiniMap;
  private readonly tower: Tower;
  private readonly ribbon: GapRibbon;
  private readonly heads = new Map<number, CarHead>();
  private readonly controls: ModeControls;
  private readonly dives: DiveControl[] = [];
  private readonly pits: PitControls[] = [];
  private readonly strategy: RaceStrategy;
  private readonly hasPits: boolean;
  private nextRef = 1;
  private readonly feed: Feed;
  /** Only in the retro look. */
  private readonly captions: Captions | null;
  /** The latest weather report that playback has reached. */
  private report: WeatherReport | null = null;
  private readonly weather = h('div', { className: 'weather', hidden: true });
  private readonly lap = h('b', { className: 'lap' });
  private lapShown = '';
  private readonly labels: HTMLElement[];
  private readonly views = new Map<View, HTMLButtonElement>();
  /** Shows which car the picture stays with, and lets go of it. */
  private readonly letGo = h('button', { className: 'follow', hidden: true, onclick: () => this.pick(null) });
  /** Opens the cameras, in a look that has them behind one button. */
  private readonly cameraButton = h('button', { className: 'camera-open' });
  private readonly hostButton: HTMLButtonElement;
  private readonly resultsPanel = h('section', { className: 'results', hidden: true });
  private readonly mine: ReadonlySet<number>;
  private results: CarResult[] | null = null;
  private readonly inSeason: boolean;
  private tab: Tab = 'Race';
  private view: View = 'tv';
  /** The car to stay with. null: the action, or the player's own car on the cameras without a director. */
  private picked: number | null = null;
  private animation = 0;
  private lastTime = 0;
  private lastText = 0;

  constructor(
    { raceId, setup: sent, info, past, round }: RaceStart,
    private room: RoomState,
    private readonly me: string,
    private readonly actions: RaceActions,
  ) {
    this.raceId = raceId;
    const look = lookFor(room.seats.find((s) => s.playerId === me)?.role);
    this.inSeason = round !== null;
    const world = worldFor(sent.trackId);
    const teams = new Map<string, { name: string; colours: readonly [string, string] }>(room.teams.map((t) => [t.id, t]));
    const season = round !== null && room.season ? room.season.rounds.map((r) => r.trackId).join() : sent.seed;
    const stock = sent.cars === 'stock' ? sent.entries.map((e) => stockLivery(e, season, sent.seed)) : null;
    // On screen everyone is with the stock car team whose paint they wear.
    const setup = stock ? { ...sent, entries: sent.entries.map((e) => ({ ...e, teamId: stockTeamOf(e.teamId).id })) } : sent;
    this.setup = setup;
    const colours = stock?.map(({ colours }) => seenOnDark(colours)) ?? setup.entries.map((e) => teams.get(e.teamId)?.colours ?? (['#888888', '#222222'] as const));
    this.playback = new Playback(info, past);
    this.cars = setup.entries.map(() => blankSample());

    this.mine = carsOf(room, me, sent);
    this.broadcast = new Broadcast(world, [...this.mine]);
    void Promise.all([buildCars(setup, colours, stock), loadParts(setup)]).then(
      ([cars, parts]) => this.broadcast.setCars(cars, parts),
      (error: unknown) => console.error('The car model did not load.', error),
    );
    player.start();
    this.sound = new RaceSound(setup.entries.map((e) => engineOf(e, stock !== null)), player.send);
    this.map = new MiniMap(world.track, colours);
    const follow = (car: number) => this.pick(car === this.picked ? null : car);
    this.tower = new Tower(setup, colours, this.mine, follow, isSpare(look));
    this.ribbon = new GapRibbon(setup, colours, this.mine, follow);
    this.hasPits = world.track.branch('pit') !== undefined;
    const send = (car: number, command: CommandBody) => {
      const ref = this.nextRef++;
      return actions.command(ref, car, command) ? ref : null;
    };
    for (const car of this.mine) this.heads.set(car, new CarHead(car, setup, world.track.lapLength));
    this.controls = new ModeControls([...this.heads].map(([car, head]) => [car, head.element] as const), send);
    for (const [car, panel] of this.controls.panels) {
      const pits = new PitControls(car, setup.laps, world.track.lapLength, this.hasPits, send);
      const dive = new DiveControl(car, send);
      this.dives.push(dive);
      panel.append(dive.element, pits.element);
      this.pits.push(pits);
    }
    const driverTeam = (car: number) => stock?.[car]!.name ?? teams.get(setup.entries[car]!.teamId)?.name ?? '';
    this.strategy = new RaceStrategy(
      setup,
      this.mine,
      (car) => ({ ...setup.entries[car]!, team: driverTeam(car), colours: colours[car]! }),
      world.track,
      send,
    );
    this.feed = new Feed(setup);
    this.captions = look === 'retro' ? new Captions(setup) : null;
    this.labels = setup.entries.map((e, car) =>
      h('span', { className: 'car-label', style: { '--team': colours[car]![0] } }, teamLogo(e.teamId), e.code),
    );
    for (const [view, name] of Object.entries(VIEWS) as [View, string][])
      this.views.set(view, h('button', { className: 'camera', onclick: () => this.setView(view) }, name));
    this.hostButton = h('button', { onclick: actions.backToLobby });

    this.element = h('main', { className: `race ${lookClass(look)}` });
    // Everyone's order fits beside the race, but would hide it on a phone.
    const usual = matchMedia('(max-width: 50rem)').matches ? 'short' : 'full';
    const display = new RaceDisplay(this.element, everything(usual), this.mine.size > 0);
    const cameras = h('div', { className: 'race-cameras' }, this.letGo);
    if (isSpare(look)) {
      const list = h('div', { className: 'camera-list' }, ...this.views.values());
      cameras.append(this.cameraButton, list);
      const menu = popover(this.element, this.cameraButton, list);
      list.addEventListener('click', menu.close);
    } else cameras.append(...this.views.values());
    this.element.append(
      this.broadcast.canvas,
      h('div', { className: 'car-labels' }, ...this.labels),
      h('div', { className: 'race-left' }, h('div', { className: 'race-title' }, h('span', {}, world.track.def.name), this.lap), look === 'modern' ? this.ribbon.element : null, this.tower.element),
      h('div', { className: 'race-right' }, h('div', { className: 'race-glance' }, this.weather, this.map.canvas), this.feed.element),
      h(
        'div',
        { className: 'race-bottom' },
        this.controls.element,
        h(
          'div',
          { className: 'race-bar' },
          cameras,
          h(
            'div',
            { className: 'race-display' },
            this.mine.size > 0 && h('button', { className: 'strategy-button', onclick: () => this.strategy.toggle() }, 'Strategy'),
            ...display.buttons,
            soundControl(),
          ),
          h(
            'div',
            { className: 'race-exits' },
            this.hostButton,
            h('button', { className: 'quiet', onclick: actions.leave }, actions.leaveText ?? 'Leave room'),
          ),
        ),
      ),
      ...(this.captions ? [this.captions.battle, this.captions.fastest] : []),
      display.menu,
      this.strategy.element,
      this.resultsPanel,
    );
    this.setView('tv');
    this.setRoom(room);
    this.animation = requestAnimationFrame(this.draw);
  }

  setRoom(room: RoomState): void {
    this.room = room;
    if (this.results && !this.resultsPanel.hidden) this.showResults(this.results);
    this.hostButton.hidden = room.hostId !== this.me;
    this.hostButton.textContent = room.phase === 'results' ? 'Back to the lobby' : 'End race';
  }

  setStrategies(strategies: Record<string, Strategy>): void {
    this.strategy.setPlans(strategies);
  }

  receive(message: ServerMessage): void {
    switch (message.type) {
      case 'snapshot':
        return this.playback.addSnapshot(message.tick, message.cars, performance.now());
      case 'events':
        return this.playback.addEvents(message.events);
      case 'commandResult':
        this.controls.answer(message);
        this.strategy.answer(message);
        this.dives.forEach((d) => d.answer(message));
        return this.pits.forEach((p) => p.answer(message));
      case 'raceEnd':
        this.playback.end(message.results);
        this.results = message.results;
    }
  }

  /** The connection was lost and is back. The server sends the last few seconds again. */
  reconnected(past: RacePast): void {
    this.playback.addEvents(past.events);
    this.controls.forgetUnanswered();
    this.strategy.forgetUnanswered();
    for (const d of this.dives) d.forgetUnanswered();
    for (const p of this.pits) p.forgetUnanswered();
  }

  private setView(view: View): void {
    this.view = view;
    this.broadcast.setView(view);
    this.cameraButton.textContent = view === 'tv' ? 'TV camera' : VIEWS[view];
    for (const [name, button] of this.views) button.classList.toggle('on', name === view);
  }

  private pick(car: number | null): void {
    this.picked = car;
    this.letGo.hidden = car === null;
    if (car !== null) this.letGo.textContent = `Following ${this.setup.entries[car]!.code} ✕`;
  }

  /** Who the cameras without a director stay with; null is whoever leads. */
  private get subject(): number | null {
    return this.picked ?? this.mine.values().next().value ?? null;
  }

  private readonly draw = (now: number): void => {
    this.animation = requestAnimationFrame(this.draw);
    // By the picture's own time, as the camera: performance.now() is a few ms later, and never as many. At 80 m/s that shakes the cars.
    const events = this.playback.advance(now);
    if (this.playback.tick < 0) return; // Nothing has arrived yet.
    for (const event of events) {
      if (event.type === 'weather') this.showWeather(event);
      else this.feed.add(event);
      this.captions?.add(event);
    }
    const { buffer, time } = this.playback;
    this.cars.forEach((sample, car) => sampleCar(buffer, time, car, sample));
    const standings = standingsAt(buffer, time);
    const order = standings.map((s) => s.car);
    const picked = this.view === 'tv' ? this.picked : this.subject;
    const seconds = Math.min(0.1, (now - this.lastTime) / 1000);
    const shown = this.broadcast.draw(buffer, time, picked, order[0]!, seconds);
    this.sound.update(buffer, time, this.cars, shown, this.broadcast.ear, seconds);
    this.lastTime = now;
    this.placeLabels(order, shown);

    if (now - this.lastText < TEXT_EVERY) return;
    this.lastText = now;
    this.map.draw(this.cars, order, shown);
    this.tower.update(buffer, time, standings, shown);
    this.ribbon.update(standings);
    this.captions?.update(standings, shown);
    for (const head of this.heads.values()) head.update(buffer, time, standings);
    this.controls.update(buffer, time);
    this.strategy.update(buffer, time);
    for (const d of this.dives) d.update(buffer, time);
    for (const p of this.pits) p.update(buffer, time);
    this.showLap(this.lapText());
    if (this.playback.ended && this.results && this.resultsPanel.hidden) this.showResults(this.results);
  };

  private showWeather(event: RaceEvent): void {
    const report = JSON.parse(event.note!) as WeatherReport;
    const news = weatherNews(this.report, report);
    if (news) this.feed.tell(event, news);
    this.report = report;
    this.broadcast.setWeather(report);
    this.strategy.setWeather(report);
    this.weather.replaceChildren(h('b', {}, weatherNow(report)), h('span', { className: 'small' }, forecastText(report.rain, report.forecast)));
    this.weather.hidden = false;
    if (wetAhead(report)) for (const p of this.pits) p.offerWetTyres();
  }

  private showLap(text: string): void {
    if (text === this.lapShown) return;
    this.lapShown = text;
    const [, before, lap, after] = /^(Lap )(\d+)(.*)$/.exec(text) ?? [];
    this.lap.replaceChildren(...(lap ? [h('span', {}, before), h('strong', {}, lap), after!] : [text]));
  }

  private lapText(): string {
    const { buffer, time, ended } = this.playback;
    if (ended) return 'Finished';
    return time < buffer.startTime ? 'On the grid' : `Lap ${leaderLap(buffer, time)} of ${this.setup.laps}`;
  }

  /** Every name from high up; down at the track, and over the whole circuit, only those that matter most. */
  private placeLabels(order: readonly number[], shown: number): void {
    const { broadcast, view, mine } = this;
    this.labels.forEach((label, car) => {
      const wanted = broadcast.high || car === shown || mine.has(car) || (view === 'circuit' && car === order[0]);
      const at = wanted ? broadcast.project(this.cars[car]!) : null;
      label.hidden = !at;
      if (at) label.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    });
  }

  private showResults(results: CarResult[]): void {
    const season = this.inSeason ? this.room.season : null;
    const winner = this.setup.entries[results[0]!.car]!;
    const next = season && !season.over && this.room.hostId === this.me ? season : null;
    this.resultsPanel.replaceChildren(
      h('h2', { className: 'with-logo' }, teamLogo(winner.teamId), `${winner.name} wins`),
      ...(season
        ? [
            h('p', {}, season.over ? championText(season) : `Next: ${nextRaceText(season)}`),
            h(
              'div',
              { className: 'results-tabs' },
              ...TABS.map((tab) =>
                h('button', { className: tab === this.tab ? 'on' : '', onclick: () => this.showTab(tab, results) }, tab),
              ),
              season && !season.over && this.mine.size > 0 && this.actions.planStrategy && h('button', { onclick: this.actions.planStrategy }, 'Plan the next race'),
              next &&
                h(
                  'button',
                  {
                    className: 'primary',
                    disabled: !this.room.trackReady,
                    onclick: () => this.actions.startRace(next.laps),
                  },
                  this.room.trackReady ? 'Next race' : 'Preparing the next track…',
                ),
            ),
          ]
        : []),
      season && this.tab !== 'Race'
        ? standingsTable(this.room, this.tab === 'Drivers' ? season.drivers : season.teams)
        : this.raceTable(results),
    );
    this.resultsPanel.hidden = false;
    this.controls.element.hidden = true;
    this.strategy.element.hidden = true;
  }

  private showTab(tab: Tab, results: CarResult[]): void {
    this.tab = tab;
    this.showResults(results);
  }

  private raceTable(results: CarResult[]): HTMLElement {
    const winner = results[0]!;
    return h(
      'table',
      {},
      h('thead', {}, h('tr', {}, ...['', 'Driver', 'Time', 'Best lap', ...(this.hasPits ? ['Stops'] : [])].map((t) => h('th', {}, t)))),
      h(
        'tbody',
        {},
        ...results.map((r) =>
          h(
            'tr',
            { className: this.mine.has(r.car) ? 'mine' : '' },
            h('td', {}, String(r.position)),
            h('td', {}, h('span', { className: 'with-logo' }, teamLogo(this.setup.entries[r.car]!.teamId), this.setup.entries[r.car]!.name)),
            h('td', {}, timeText(r, winner)),
            h('td', {}, r.bestLap === null ? '' : lapTime(r.bestLap)),
            this.hasPits && h('td', {}, String(r.extra?.stops ?? 0)),
          ),
        ),
      ),
    );
  }

  dispose(): void {
    cancelAnimationFrame(this.animation);
    this.sound.quiet();
    this.broadcast.dispose();
  }
}

function timeText(r: CarResult, winner: CarResult): string {
  if (r.totalTime === null) return 'Out';
  if (r === winner) return lapTime(r.totalTime);
  if (r.lapsDown > 0) return `+${r.lapsDown} lap${r.lapsDown > 1 ? 's' : ''}`;
  return `+${(r.totalTime - winner.totalTime!).toFixed(3)}`;
}

/** A black car goes by its other colour, or it couldn't be found on the map and in the tower. */
function seenOnDark([first, second]: readonly [string, string]): readonly [string, string] {
  const brightest = (colour: string) => Math.max(...[1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16)));
  return brightest(first) < 0x50 && brightest(second) > brightest(first) ? [second, first] : [first, second];
}

/** The cars this player may command (the server has the last word). */
function carsOf(room: RoomState, me: string, setup: RaceSetup): Set<number> {
  const seat = room.seats.find((s) => s.playerId === me);
  const here = (id: string | null | undefined) => room.players.some((p) => p.id === id && p.connected);
  const cars = new Set<number>();
  setup.entries.forEach((entry, car) => {
    const driver = room.seats.find((s) => s.driverId === entry.driverId)?.playerId;
    if (seat?.role === 'driver' && seat.driverId === entry.driverId) cars.add(car);
    if (seat?.role === 'principal' && seat.teamId === entry.teamId && !here(driver)) cars.add(car);
  });
  return cars;
}

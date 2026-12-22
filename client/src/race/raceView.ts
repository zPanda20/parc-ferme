/** The race screen: takes the server's messages and shows the race about 1.5 s behind live. */
import { blankSample, leaderLap, sampleCar, standingsAt, type CarSample } from 'race-manager-3d-engine';
import type { RoomState, ServerMessage } from '../../../shared/protocol';
import type { CarResult, CommandBody, RacePast, RaceSetup } from '../../../shared/race';
import { Centreline, trackDef } from '../../../shared/track';
import { h } from '../dom';
import { Feed, lapTime } from './feed';
import { MiniMap } from './miniMap';
import { ModeControls } from './modeControls';
import { Playback } from './playback';
import './race.css';
import { Stage, type Shot } from './stage';
import { Tower } from './tower';

/** The text around the picture changes this often (ms). */
const TEXT_EVERY = 100;

type RaceStart = Extract<ServerMessage, { type: 'raceStart' }>;

export interface RaceActions {
  /** False if there is no connection. */
  command(ref: number, car: number, command: CommandBody): boolean;
  backToLobby(): void;
  leave(): void;
}

export class RaceView {
  readonly element: HTMLElement;
  readonly raceId: string;
  private readonly setup: RaceSetup;
  private readonly playback: Playback;
  /** Where every car is in the picture, in entry order. */
  private readonly cars: CarSample[];
  private readonly stage: Stage;
  private readonly map: MiniMap;
  private readonly tower: Tower;
  private readonly controls: ModeControls;
  private readonly feed: Feed;
  private readonly lap = h('b', { className: 'lap' });
  private readonly labels: HTMLElement[];
  private readonly shots: Record<Shot, HTMLButtonElement>;
  private readonly hostButton: HTMLButtonElement;
  private readonly resultsPanel = h('section', { className: 'results', hidden: true });
  private readonly resizer: ResizeObserver;
  private readonly mine: ReadonlySet<number>;
  private results: CarResult[] | null = null;
  /** The car to follow; null means whoever leads. */
  private follow: number | null;
  private animation = 0;
  private lastTime = 0;
  private lastText = 0;

  constructor(
    { raceId, setup, info, past }: RaceStart,
    room: RoomState,
    private readonly me: string,
    actions: RaceActions,
  ) {
    this.raceId = raceId;
    this.setup = setup;
    const def = trackDef(setup.trackId);
    const line = new Centreline(def.paths.main.points);
    const teams = new Map(room.teams.map((t) => [t.id, t]));
    const colours = setup.entries.map((e) => teams.get(e.teamId)?.colours ?? (['#888888', '#222222'] as const));
    this.playback = new Playback(info, past);
    this.cars = setup.entries.map(() => blankSample());

    this.mine = carsOf(room, me, setup);
    this.follow = this.mine.values().next().value ?? null;
    this.stage = new Stage(line, def.paths.main.width, colours);
    this.map = new MiniMap(line, colours);
    this.tower = new Tower(setup, colours, this.mine, (car) => {
      this.follow = car;
      this.setShot('follow');
    });
    this.controls = new ModeControls(setup, this.mine, actions.command);
    this.feed = new Feed(setup);
    this.labels = setup.entries.map((e, car) =>
      h('span', { className: 'car-label', style: { '--team': colours[car]![0] } }, e.code),
    );
    this.shots = {
      follow: h('button', { onclick: () => this.setShot('follow') }, 'Follow'),
      circuit: h('button', { onclick: () => this.setShot('circuit') }, 'Whole circuit'),
    };
    const leader = h(
      'button',
      {
        onclick: () => {
          this.follow = null;
          this.setShot('follow');
        },
      },
      'Leader',
    );
    this.hostButton = h('button', { onclick: actions.backToLobby });

    this.element = h(
      'main',
      { className: 'race' },
      this.stage.canvas,
      h('div', { className: 'car-labels' }, ...this.labels),
      h('div', { className: 'race-left' }, h('div', { className: 'race-title' }, def.name, this.lap), this.tower.element),
      h('div', { className: 'race-right' }, this.map.canvas, this.feed.element),
      h(
        'div',
        { className: 'race-bottom' },
        this.controls.element,
        h('div', { className: 'race-cameras' }, this.shots.follow, leader, this.shots.circuit),
        h(
          'div',
          { className: 'race-exits' },
          this.hostButton,
          h('button', { className: 'quiet', onclick: actions.leave }, 'Leave room'),
        ),
      ),
      this.resultsPanel,
    );
    this.setShot('follow');
    this.setRoom(room);
    this.resizer = new ResizeObserver(() => this.stage.resize(this.element.clientWidth, this.element.clientHeight));
    this.resizer.observe(this.element);
    this.animation = requestAnimationFrame(this.draw);
  }

  setRoom(room: RoomState): void {
    this.hostButton.hidden = room.hostId !== this.me;
    this.hostButton.textContent = room.phase === 'results' ? 'Back to the lobby' : 'End race';
  }

  receive(message: ServerMessage): void {
    switch (message.type) {
      case 'snapshot':
        return this.playback.addSnapshot(message.tick, message.cars, performance.now());
      case 'events':
        return this.playback.addEvents(message.events);
      case 'commandResult':
        return this.controls.answer(message);
      case 'raceEnd':
        this.playback.end(message.results);
        this.results = message.results;
    }
  }

  /** The connection was lost and is back. The server sends the last few seconds again. */
  reconnected(past: RacePast): void {
    this.playback.addEvents(past.events);
    this.controls.forgetUnanswered();
  }

  private setShot(shot: Shot): void {
    this.stage.shot = shot;
    for (const [name, button] of Object.entries(this.shots)) button.classList.toggle('on', name === shot);
  }

  private readonly draw = (now: number): void => {
    this.animation = requestAnimationFrame(this.draw);
    const events = this.playback.advance(performance.now());
    if (this.playback.tick < 0) return; // Nothing has arrived yet.
    for (const event of events) this.feed.add(event);
    const { buffer, time } = this.playback;
    this.cars.forEach((sample, car) => sampleCar(buffer, time, car, sample));
    const order = standingsAt(buffer, time).map((s) => s.car);
    const followed = this.follow ?? order[0]!;
    this.stage.render(this.cars, followed, Math.min(0.1, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.placeLabels(order, followed);

    if (now - this.lastText < TEXT_EVERY) return;
    this.lastText = now;
    this.map.draw(this.cars, order, followed);
    this.tower.update(buffer, time, followed);
    this.controls.update(buffer, time);
    this.lap.textContent = this.lapText();
    if (this.playback.ended && this.results && this.resultsPanel.hidden) this.showResults(this.results);
  };

  private lapText(): string {
    const { buffer, time, ended } = this.playback;
    if (ended) return 'Finished';
    return time < buffer.startTime ? 'On the grid' : `Lap ${leaderLap(buffer, time)} of ${this.setup.laps}`;
  }

  /** Every name when close; only the leader's and your own over the whole circuit. */
  private placeLabels(order: readonly number[], followed: number): void {
    this.labels.forEach((label, car) => {
      const wanted = this.stage.shot === 'follow' || car === order[0] || car === followed || this.mine.has(car);
      const at = wanted ? this.stage.project(this.cars[car]!) : null;
      label.hidden = !at;
      if (at) label.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    });
  }

  private showResults(results: CarResult[]): void {
    const winner = results[0]!;
    this.resultsPanel.append(
      h('h2', {}, `${this.setup.entries[winner.car]!.name} wins`),
      h(
        'table',
        {},
        h('thead', {}, h('tr', {}, ...['', 'Driver', 'Time', 'Best lap'].map((t) => h('th', {}, t)))),
        h(
          'tbody',
          {},
          ...results.map((r) =>
            h(
              'tr',
              { className: this.mine.has(r.car) ? 'mine' : '' },
              h('td', {}, String(r.position)),
              h('td', {}, this.setup.entries[r.car]!.name),
              h('td', {}, timeText(r, winner)),
              h('td', {}, r.bestLap === null ? '' : lapTime(r.bestLap)),
            ),
          ),
        ),
      ),
    );
    this.resultsPanel.hidden = false;
    this.controls.element.hidden = true;
  }

  dispose(): void {
    cancelAnimationFrame(this.animation);
    this.resizer.disconnect();
    this.stage.dispose();
  }
}

function timeText(r: CarResult, winner: CarResult): string {
  if (r.totalTime === null) return 'Out';
  if (r === winner) return lapTime(r.totalTime);
  if (r.lapsDown > 0) return `+${r.lapsDown} lap${r.lapsDown > 1 ? 's' : ''}`;
  return `+${(r.totalTime - winner.totalTime!).toFixed(3)}`;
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

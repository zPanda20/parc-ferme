/** One room while anyone is in it. The database holds everything that has to outlive the server. */
import { randomInt } from 'node:crypto';
import type { RaceSim } from '../../../shared/liveRace';
import {
  LAPS,
  TEAMS_IN_RACE,
  type ErrorCode,
  type RejectReason,
  type RoomPhase,
  type RoomState,
  type ServerMessage,
} from '../../../shared/protocol';
import type { CarResult, CommandBody, RaceEntry, RaceSetup } from '../../../shared/race';
import type { Seat } from '../../../shared/roles';
import { standings, winnerOf, type SeasonRace, type SeasonRaces, type SeasonState } from '../../../shared/season';
import type { CarSetup, CarType } from '../../../shared/carSetup';
import type { Weather } from '../../../shared/weather';
import { strategyProblem, type Strategy } from '../../../shared/strategy';
import { DEFAULT_TRACK, isTrack, mayRace, REAL_TRACKS, SPEEDWAYS, SPEEDWAY_FINALE } from '../../../shared/track';
import type { RaceStore } from '../db/raceStore';
import { driverInfo, racingField, teamInfo, type PlayerRow, type RoomRow, type RoomStore, type SeasonData, type SeasonPlan } from '../db/roomStore';
import { RaceThread } from '../race/raceThread';
import { newRaceSetup, publicSetup } from '../race/setup';
import { forecastBefore, newWeather } from '../race/weather';
import { cleanName, hashToken, newId, newToken } from './identity';
import { seatsFor } from './seats';

export const MAX_PLAYERS = 30;

/** One open browser tab. A player can have several. */
export interface Connection {
  send(message: ServerMessage): void;
}

export class Player {
  readonly connections = new Set<Connection>();
  constructor(
    readonly id: string,
    readonly name: string,
    readonly tokenHash: string,
  ) {}
}

/** A request the room turned down. The client is told the code. */
export class Refusal extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
  }
}

/** What every room works with. */
export interface RoomServices {
  store: RoomStore;
  races: RaceStore;
  sim: RaceSim;
  /** 1 is real time. */
  raceSpeed: number;
  /** The file a race's thread runs, if not the usual one. For tests. */
  raceWorker?: string;
  /** A race ended by itself, so the room may have nothing left to stay for. */
  raceOver(room: Room): void;
}

interface CurrentRace {
  id: string;
  setup: RaceSetup;
  /** Its index in the season's calendar, or null if it doesn't count. */
  round: number | null;
  thread: RaceThread;
  /** The players' plans as they stand, by driver id. */
  plans: Map<string, Strategy>;
  /** Once it has finished. */
  end: { tick: number; results: CarResult[] } | null;
}

/** Each circuit at most once, unless there are more races than circuits. */
function drawTracks(races: number): string[] {
  const drawn: string[] = [];
  let left: string[] = [];
  while (drawn.length < races) {
    if (left.length === 0) left = [...REAL_TRACKS];
    drawn.push(...left.splice(randomInt(left.length), 1));
  }
  return drawn;
}

/** Every speedway once, in an order drawn anew each time, with the finale last. */
function drawSpeedways(): string[] {
  const left = SPEEDWAYS.filter((id) => id !== SPEEDWAY_FINALE);
  const drawn: string[] = [];
  while (left.length > 0) drawn.push(...left.splice(randomInt(left.length), 1));
  return [...drawn, SPEEDWAY_FINALE];
}

export class Room {
  readonly id: number;
  readonly code: string;
  /** With every team, also those that don't race. */
  private season: SeasonData;
  /** The rounds of the season that have been raced. */
  private rounds: SeasonRace[] = [];
  private seats: Seat[];
  private phase: RoomPhase;
  /** In the order they joined. */
  private readonly players = new Map<string, Player>();
  /** The race that is on, or whose results are showing. */
  private race: CurrentRace | null = null;
  private starting = false;
  private stopped = false;
  private trackId = DEFAULT_TRACK;
  private cars: CarType = 'open-wheel';
  /** The server prepares the default track before it opens. */
  private trackReady = true;
  /** What the host asked for, and what the next race gets. */
  private weather: Weather = 'any';
  private nextWeather = newWeather('any');
  /** For a race outside a season. */
  private pickedLaps: number = LAPS.default;
  /** The players' plans for the next race, by driver id. */
  private readonly strategies = new Map<string, Strategy>();
  private readonly store: RoomStore;

  constructor(
    private readonly services: RoomServices,
    row: RoomRow,
  ) {
    const { store } = services;
    this.store = store;
    this.id = row.id;
    this.code = row.code;
    // A race only exists in memory, so a room that was put away comes back in the lobby.
    this.phase = 'lobby';
    if (row.phase !== 'lobby') store.setPhase(row.id, 'lobby');
    this.season = store.currentSeason(row.id);
    this.seats = seatsFor(this.field);
    for (const p of store.players(row.id)) {
      this.players.set(p.id, new Player(p.id, p.name, p.tokenHash));
      const seat = this.seats.find((s) => s.id === p.seatId);
      if (seat) seat.playerId = p.id;
    }
    this.rounds = services.races.rounds(this.season.id);
    void this.nextRound();
  }

  /** A season with races still to come. */
  private get seasonOn(): boolean {
    return this.season.plan !== null && !this.season.over;
  }

  /** From a season's first race on, every team keeps the car it began with. */
  private get carsLocked(): boolean {
    return this.seasonOn && (this.rounds.length > 0 || this.phase === 'racing');
  }

  private get laps(): number {
    return this.seasonOn ? this.season.plan!.laps : this.pickedLaps;
  }

  private get seasonState(): SeasonState | null {
    const { season, rounds, field } = this;
    if (!season.plan || (season.over && rounds.length === 0)) return null;
    // The teams can be changed again once it is over: the standings stay with those that raced.
    const raced = new Set((rounds[0]?.entries ?? field.drivers).map((d) => d.teamId));
    return {
      speedways: season.plan.speedways ?? false,
      cars: season.plan.cars ?? 'open-wheel',
      laps: season.plan.laps,
      rounds: season.plan.tracks.map((trackId, i) => ({ trackId, winner: rounds[i] ? winnerOf(rounds[i]) : null })),
      raced: rounds.length,
      over: season.over,
      drivers: standings(season.drivers.filter((d) => raced.has(d.teamId)), rounds, (e) => e.driverId),
      teams: standings(
        season.teams.filter((t) => raced.has(t.id)).map(({ id, name }) => ({ id, name, teamId: id })),
        rounds,
        (e) => e.teamId,
      ),
    };
  }

  private get field(): SeasonData {
    return racingField(this.season);
  }

  /** Nobody is connected and no race is running. */
  get idle(): boolean {
    return this.phase !== 'racing' && !this.starting && ![...this.players.values()].some((p) => p.connections.size > 0);
  }

  /** The earliest to join of those connected. The room's creator, whenever they are here. */
  get hostId(): string {
    const all = [...this.players.values()];
    return (all.find((p) => p.connections.size > 0) ?? all[0])?.id ?? '';
  }

  state(): RoomState {
    return {
      code: this.code,
      phase: this.phase,
      hostId: this.hostId,
      players: [...this.players.values()].map((p) => ({
        id: p.id,
        name: p.name,
        connected: p.connections.size > 0,
      })),
      seats: this.seats,
      teams: this.field.teams.map(teamInfo),
      drivers: this.field.drivers.map(driverInfo),
      roster: this.season.teams.map(teamInfo),
      trackId: this.trackId,
      cars: this.cars,
      laps: this.laps,
      trackReady: this.trackReady,
      weather: { choice: this.weather, forecast: forecastBefore(this.nextWeather, this.trackId, this.laps) },
      carsLocked: this.carsLocked,
      season: this.seasonState,
    };
  }

  broadcast(message: ServerMessage): void {
    for (const p of this.players.values()) for (const c of p.connections) c.send(message);
  }

  private broadcastState(): void {
    this.dropStrategies();
    this.broadcast({ type: 'room', room: this.state() });
    for (const player of this.players.values()) this.sendStrategies(player);
  }

  /** The plans that no longer fit the race, and those of cars that nobody at the team looks after now. */
  private dropStrategies(): void {
    for (const [driverId, strategy] of this.strategies) {
      const looked = [...this.players.values()].some((p) => this.maySee(p, driverId));
      if (!looked || strategyProblem(strategy, this.trackId, this.laps)) this.strategies.delete(driverId);
    }
  }

  private sendStrategies(player: Player): void {
    const seat = this.seats.find((s) => s.playerId === player.id);
    if (!seat?.teamId) return;
    const plans = this.phase === 'racing' ? this.race!.plans : this.strategies;
    const strategies = Object.fromEntries([...plans].filter(([driverId]) => this.maySee(player, driverId)));
    for (const c of player.connections) c.send({ type: 'strategies', strategies });
  }

  /** A driver sees their own plan, and a principal those of both cars. */
  private maySee(player: Player, driverId: string): boolean {
    const seat = this.seats.find((s) => s.playerId === player.id);
    if (seat?.role === 'driver') return seat.driverId === driverId;
    return seat?.role === 'principal' && this.field.drivers.some((d) => d.id === driverId && d.teamId === seat.teamId);
  }

  setStrategy(player: Player, driverId: string, strategy: Strategy | null): void {
    if (this.phase === 'racing' || this.starting) throw new Refusal('wrong-phase');
    const driver = this.field.drivers.find((d) => d.id === driverId);
    if (!driver || !this.mayCommand(player, { driverId, teamId: driver.teamId })) throw new Refusal('not-your-car');
    if (strategy && strategyProblem(strategy, this.trackId, this.laps)) throw new Refusal('bad-strategy');
    if (strategy) this.strategies.set(driverId, strategy);
    else this.strategies.delete(driverId);
    this.tellTeam(driverId);
  }

  private tellTeam(driverId: string): void {
    for (const p of this.players.values()) if (this.maySee(p, driverId)) this.sendStrategies(p);
  }

  pickLaps(player: Player, laps: number): void {
    this.requireHost(player);
    if (this.phase === 'racing' || this.starting) throw new Refusal('wrong-phase');
    if (this.seasonOn) throw new Refusal('season-on');
    this.pickedLaps = laps;
    this.broadcastState();
  }

  join(connection: Connection, rawName: string): Player {
    const name = cleanName(rawName);
    if (!name) throw new Refusal('bad-name');
    if (this.players.size >= MAX_PLAYERS) throw new Refusal('room-full');
    const same = (p: Player) => p.name.toLowerCase() === name.toLowerCase();
    if ([...this.players.values()].some(same)) throw new Refusal('name-taken');

    const token = newToken();
    const row: PlayerRow = { id: newId(), name, tokenHash: hashToken(token), seatId: null };
    this.store.addPlayer(this.id, row);
    const player = new Player(row.id, row.name, row.tokenHash);
    this.players.set(player.id, player);
    this.enter(connection, player, token);
    return player;
  }

  rejoin(connection: Connection, token: string): Player {
    const hash = hashToken(token);
    const player = [...this.players.values()].find((p) => p.tokenHash === hash);
    if (!player) throw new Refusal('bad-token');
    this.enter(connection, player, token);
    return player;
  }

  private enter(connection: Connection, player: Player, token: string): void {
    connection.send({ type: 'joined', code: this.code, playerId: player.id, token });
    player.connections.add(connection);
    this.broadcastState();
    if (this.race) {
      const { id, setup, round, thread, end } = this.race;
      connection.send({ type: 'raceStart', raceId: id, setup: publicSetup(setup), info: thread.info, past: thread.past, round });
      for (const message of thread.recent) connection.send(message);
      if (end) connection.send({ type: 'raceEnd', ...end });
    }
  }

  disconnect(connection: Connection, player: Player): void {
    if (player.connections.delete(connection) && player.connections.size === 0) this.broadcastState();
  }

  /** Out of the room for good: the seat goes back to the AI and the token stops working. */
  remove(player: Player): void {
    this.store.removePlayer(player.id);
    this.players.delete(player.id);
    for (const seat of this.seats) if (seat.playerId === player.id) seat.playerId = null;
    for (const c of player.connections) c.send({ type: 'left' });
    player.connections.clear();
    this.broadcastState();
  }

  removeOther(host: Player, playerId: string): void {
    this.requireHost(host);
    const other = this.players.get(playerId);
    if (other && other !== host) this.remove(other);
  }

  pickSeat(player: Player, seatId: string | null): void {
    if (this.phase === 'racing') throw new Refusal('wrong-phase');
    const seat = seatId === null ? null : this.seats.find((s) => s.id === seatId);
    if (seat === undefined) throw new Refusal('no-such-seat');
    if (seat?.playerId && seat.playerId !== player.id) throw new Refusal('seat-taken');
    this.store.setSeat(this.id, player.id, seat);
    for (const s of this.seats) if (s.playerId === player.id) s.playerId = null;
    if (seat) seat.playerId = player.id;
    this.broadcastState();
  }

  async pickTrack(player: Player, trackId: string, cars?: CarType): Promise<void> {
    this.requireHost(player);
    if (this.phase === 'racing' || this.starting) throw new Refusal('wrong-phase');
    if (this.seasonOn) throw new Refusal('season-on');
    if (!isTrack(trackId)) throw new Refusal('no-such-track');
    if (cars && !mayRace(cars, trackId)) throw new Refusal('ovals-only');
    await this.setTrack(trackId, cars);
  }

  pickWeather(player: Player, weather: Weather): void {
    this.requireHost(player);
    if (this.phase === 'racing' || this.starting) throw new Refusal('wrong-phase');
    // Asking for the same again would be a way to keep drawing until the forecast suits you.
    if (weather === this.weather) return;
    this.weather = weather;
    this.nextWeather = newWeather(weather);
    this.broadcastState();
  }

  /** If it can't be prepared, the room goes back to the track that always works, unless the caller has a better idea (`fallBack`). The cars stay the same where they may race. */
  private async setTrack(trackId: string, cars: CarType = mayRace(this.cars, trackId) ? this.cars : 'open-wheel', fallBack = true): Promise<void> {
    if (trackId !== this.trackId) this.strategies.clear();
    this.trackId = trackId;
    this.cars = cars;
    this.trackReady = false;
    this.broadcastState();
    try {
      await this.services.sim.prepare(trackId, cars);
      if (this.trackId === trackId && this.cars === cars) this.trackReady = true;
    } catch (error) {
      if (this.trackId !== trackId || this.cars !== cars) return;
      if (!fallBack) throw error;
      this.trackId = DEFAULT_TRACK;
      this.cars = 'open-wheel';
      this.strategies.clear();
      this.trackReady = true;
      throw error;
    } finally {
      this.broadcastState();
    }
  }

  /** In a season, moves to the circuit of the round that comes next. */
  private async nextRound(): Promise<void> {
    const { plan } = this.season;
    const trackId = plan?.tracks[this.rounds.length];
    if (!plan || !this.seasonOn || !trackId) return;
    try {
      await this.setTrack(trackId, plan.cars ?? 'open-wheel', plan.cars !== 'stock');
    } catch (error) {
      if (this.stopped) return;
      if (plan.cars === 'stock') return this.skipRound(plan, error);
      console.error(`Round ${this.rounds.length + 1} moves to the test circuit.`, error);
      plan.tracks[this.rounds.length] = DEFAULT_TRACK;
      this.store.setPlan(this.season.id, plan);
      this.broadcastState();
    }
  }

  /** Stock cars can't race on the test circuit, so their championship goes on without a circuit that can't be prepared. */
  private async skipRound(plan: SeasonPlan, error: unknown): Promise<void> {
    if (this.seasonOn) {
      const [trackId] = plan.tracks.splice(this.rounds.length, 1);
      console.error(`The Stock Car championship goes on without ${trackId}.`, error);
      this.store.setPlan(this.season.id, plan);
      if (plan.tracks.length === this.rounds.length) this.closeSeason();
    }
    // Over, by that or because the host ended it meanwhile: the room needs a circuit that works.
    await (this.seasonOn ? this.nextRound() : this.setTrack(DEFAULT_TRACK, 'open-wheel'));
  }

  startSeason(player: Player, races: SeasonRaces, laps: number): void {
    this.requireHost(player);
    if (this.phase !== 'lobby' || this.starting) throw new Refusal('wrong-phase');
    if (this.seasonOn) throw new Refusal('season-on');
    const speedways = typeof races !== 'number';
    const plan: SeasonPlan = { laps, speedways, tracks: speedways ? drawSpeedways() : drawTracks(races), ...(races === 'stock' && { cars: races }) };
    this.store.beginSeason(this.id, plan, this.playersTeams());
    this.season = this.store.currentSeason(this.id);
    this.rounds = [];
    this.strategies.clear();
    void this.nextRound();
  }

  /** The teams with a player as their principal. */
  private playersTeams(): Set<string> {
    return new Set(this.seats.flatMap((s) => (s.role === 'principal' && s.playerId && s.teamId ? [s.teamId] : [])));
  }

  pickCar(player: Player, car: CarSetup): void {
    const teamId = this.seats.find((s) => s.role === 'principal' && s.playerId === player.id)?.teamId;
    if (!teamId) throw new Refusal('principal-only');
    if (this.carsLocked) throw new Refusal('cars-locked');
    if (this.phase === 'racing' || this.starting) throw new Refusal('wrong-phase');
    this.store.setCar(this.season.id, teamId, car);
    Object.assign(this.season.teams.find((t) => t.id === teamId)!, car);
    this.broadcastState();
  }

  endSeason(player: Player): void {
    this.requireHost(player);
    if (this.phase === 'racing' || this.starting || !this.seasonOn) throw new Refusal('wrong-phase');
    this.closeSeason();
    this.broadcastState();
  }

  private closeSeason(): void {
    this.store.endSeason(this.season.id);
    this.season.over = true;
  }

  /** Who sat at a team that no longer races becomes a spectator. Everyone else keeps their seat. */
  pickTeams(player: Player, teamIds: string[]): void {
    this.requireHost(player);
    if (this.phase !== 'lobby' || this.starting) throw new Refusal('wrong-phase');
    if (this.seasonOn) throw new Refusal('season-on');
    const picked = new Set(teamIds);
    const known = this.season.teams.filter((t) => picked.has(t.id)).length;
    if (picked.size !== TEAMS_IN_RACE || known !== TEAMS_IN_RACE) throw new Refusal('bad-teams');
    this.store.setRacing(this.season.id, teamIds);
    this.season = this.store.currentSeason(this.id);
    const before = this.seats;
    this.seats = seatsFor(this.field);
    for (const { id, playerId } of before) {
      if (!playerId) continue;
      const seat = this.seats.find((s) => s.id === id);
      if (seat) seat.playerId = playerId;
      else this.store.setSeat(this.id, playerId, null);
    }
    this.broadcastState();
  }

  async startRace(player: Player, laps: number): Promise<void> {
    this.requireHost(player);
    if (this.phase === 'racing' || this.starting) throw new Refusal('wrong-phase');
    if (!this.trackReady) throw new Refusal('track-not-ready');
    this.starting = true;
    try {
      const { sim, races, raceSpeed, raceWorker } = this.services;
      const id = newId();
      const round = this.seasonOn ? this.rounds.length : null;
      if (round === null) this.pickedLaps = laps;
      this.dropStrategies();
      const setup = newRaceSetup(this.field, this.trackId, this.laps, undefined, this.strategies, this.nextWeather, this.cars);
      const thread = await RaceThread.create({
        setup,
        speed: raceSpeed,
        ...(raceWorker && { worker: raceWorker }),
        send: (message) => this.broadcast(message),
        finished: (tick, results) => this.raceFinished(tick, results),
        failed: (error) => {
          console.error(error);
          this.broadcast({ type: 'error', code: 'server-error' });
          this.endRace();
          this.services.raceOver(this);
        },
      });
      if (this.stopped) return thread.stop();
      races.begin(id, this.season.id, sim.id, setup, round);
      this.race = { id, setup, round, thread, plans: new Map(this.strategies), end: null };
      this.nextWeather = newWeather(this.weather);
      // The next race gets plans of its own.
      this.strategies.clear();
      this.setPhase('racing');
      this.broadcast({ type: 'raceStart', raceId: id, setup: publicSetup(setup), info: thread.info, past: thread.past, round });
      thread.start();
      // While this race is on, so that nobody waits after it. If it fails, nextRound() finds out.
      const after = round === null ? undefined : this.season.plan!.tracks[round + 1];
      if (after) sim.prepare(after, setup.cars).catch(() => undefined);
    } finally {
      this.starting = false;
    }
    this.broadcastState();
  }

  private raceFinished(tick: number, results: CarResult[]): void {
    const race = this.race!;
    race.end = { tick, results };
    this.services.races.finish(race.id, tick, results);
    this.setPhase('results');
    this.broadcast({ type: 'raceEnd', tick, results });
    if (race.round !== null) {
      this.rounds.push({ entries: race.setup.entries, results });
      if (this.rounds.length === this.season.plan!.tracks.length) this.closeSeason();
      else void this.nextRound();
    }
    this.broadcastState();
    this.services.raceOver(this);
  }

  backToLobby(player: Player): void {
    this.requireHost(player);
    if (!this.race) throw new Refusal('wrong-phase');
    this.endRace();
  }

  /** Puts the race away, finished or not. */
  private endRace(): void {
    const { id, thread, end } = this.race!;
    thread.stop();
    if (!end) this.services.races.abandon(id, thread.tick);
    this.race = null;
    this.setPhase('lobby');
    this.broadcastState();
  }

  /** The server is shutting down. */
  stop(): void {
    this.stopped = true;
    if (this.race && !this.race.end) this.endRace();
  }

  /** Gives the tick the command takes effect on, or why it won't. */
  async command(
    player: Player,
    car: number,
    body: CommandBody,
  ): Promise<{ tick: number } | { reason: RejectReason }> {
    if (!this.race || this.race.end) return { reason: 'no-race' };
    const { id, setup, thread } = this.race;
    const entry = setup.entries[car];
    if (!entry) return { reason: 'no-such-car' };
    if (!this.mayCommand(player, entry)) return { reason: 'not-your-car' };
    const command = await thread.command(car, body);
    if (!command) return { reason: 'no-race' };
    this.services.races.log(id, player.id, command);
    if (body.type === 'strategy') this.planChanged(entry, body.value);
    return { tick: command.tick };
  }

  private planChanged({ driverId, strategy }: RaceEntry, stops: Strategy['stops'] | null): void {
    const { plans } = this.race!;
    if (stops) plans.set(driverId, { start: strategy?.start ?? 'medium', stops });
    else plans.delete(driverId);
    this.tellTeam(driverId);
  }

  /** Drivers command their own car. Principals cover for a team driver who is AI or away. */
  private mayCommand(player: Player, entry: { driverId: string; teamId: string }): boolean {
    const driving = this.seats.find((s) => s.driverId === entry.driverId)?.playerId;
    if (driving === player.id) return true;
    if (driving && this.players.get(driving)!.connections.size > 0) return false;
    return this.seats.some((s) => s.role === 'principal' && s.teamId === entry.teamId && s.playerId === player.id);
  }

  private setPhase(phase: RoomPhase): void {
    this.phase = phase;
    this.store.setPhase(this.id, phase);
  }

  private requireHost(player: Player): void {
    if (player.id !== this.hostId) throw new Refusal('host-only');
  }
}

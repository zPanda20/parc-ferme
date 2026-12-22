/** One room while anyone is in it. The database holds everything that has to outlive the server. */
import type { RaceSim } from '../../../shared/liveRace';
import {
  TEAMS_IN_RACE,
  type ErrorCode,
  type RejectReason,
  type RoomPhase,
  type RoomState,
  type ServerMessage,
  type TeamInfo,
} from '../../../shared/protocol';
import type { CarResult, CommandBody, RaceSetup } from '../../../shared/race';
import type { Seat } from '../../../shared/roles';
import { DEFAULT_TRACK, isTrack } from '../../../shared/track';
import type { RaceStore } from '../db/raceStore';
import { racingField, type PlayerRow, type RoomRow, type RoomStore, type SeasonData, type TeamRow } from '../db/roomStore';
import { RaceThread } from '../race/raceThread';
import { newRaceSetup } from '../race/setup';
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
  thread: RaceThread;
  /** Once it has finished. */
  end: { tick: number; results: CarResult[] } | null;
}

const teamInfo = (t: TeamRow): TeamInfo => ({ id: t.id, name: t.name, short: t.short, colours: [t.colour1, t.colour2] });

export class Room {
  readonly id: number;
  readonly code: string;
  /** With every team, also those that don't race. */
  private season: SeasonData;
  private seats: Seat[];
  private phase: RoomPhase;
  /** In the order they joined. */
  private readonly players = new Map<string, Player>();
  /** The race that is on, or whose results are showing. */
  private race: CurrentRace | null = null;
  private starting = false;
  private stopped = false;
  private trackId = DEFAULT_TRACK;
  /** The server prepares the default track before it opens. */
  private trackReady = true;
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
      roster: this.season.teams.map(teamInfo),
      trackId: this.trackId,
      trackReady: this.trackReady,
    };
  }

  broadcast(message: ServerMessage): void {
    for (const p of this.players.values()) for (const c of p.connections) c.send(message);
  }

  private broadcastState(): void {
    this.broadcast({ type: 'room', room: this.state() });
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
      const { id, setup, thread, end } = this.race;
      connection.send({ type: 'raceStart', raceId: id, setup, info: thread.info, past: thread.past });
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

  async pickTrack(player: Player, trackId: string): Promise<void> {
    this.requireHost(player);
    if (this.phase === 'racing' || this.starting) throw new Refusal('wrong-phase');
    if (!isTrack(trackId)) throw new Refusal('no-such-track');
    this.trackId = trackId;
    this.trackReady = false;
    this.broadcastState();
    try {
      await this.services.sim.prepare(trackId);
      if (this.trackId === trackId) this.trackReady = true;
    } catch (error) {
      if (this.trackId !== trackId) return;
      this.trackId = DEFAULT_TRACK;
      this.trackReady = true;
      throw error;
    } finally {
      this.broadcastState();
    }
  }

  /** Who sat at a team that no longer races becomes a spectator. Everyone else keeps their seat. */
  pickTeams(player: Player, teamIds: string[]): void {
    this.requireHost(player);
    if (this.phase !== 'lobby' || this.starting) throw new Refusal('wrong-phase');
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
      const setup = newRaceSetup(this.field, this.trackId, laps);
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
      races.begin(id, this.season.id, sim.id, setup);
      this.race = { id, setup, thread, end: null };
      this.setPhase('racing');
      this.broadcast({ type: 'raceStart', raceId: id, setup, info: thread.info, past: thread.past });
      thread.start();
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
    return { tick: command.tick };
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

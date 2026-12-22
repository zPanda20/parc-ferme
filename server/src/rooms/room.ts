/** One room while anyone is in it. The database holds everything that has to outlive the server. */
import type { ErrorCode, RoomPhase, RoomState, ServerMessage } from '../../../shared/protocol';
import type { Seat } from '../../../shared/roles';
import type { PlayerRow, RoomRow, RoomStore, SeasonData } from '../db/roomStore';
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

export class Room {
  readonly id: number;
  readonly code: string;
  readonly season: SeasonData;
  readonly seats: Seat[];
  private phase: RoomPhase;
  /** In the order they joined. */
  private readonly players = new Map<string, Player>();

  constructor(
    private readonly store: RoomStore,
    row: RoomRow,
  ) {
    this.id = row.id;
    this.code = row.code;
    this.phase = row.phase;
    this.season = store.currentSeason(row.id);
    this.seats = seatsFor(this.season);
    for (const p of store.players(row.id)) {
      this.players.set(p.id, new Player(p.id, p.name, p.tokenHash));
      const seat = this.seats.find((s) => s.id === p.seatId);
      if (seat) seat.playerId = p.id;
    }
  }

  get empty(): boolean {
    return ![...this.players.values()].some((p) => p.connections.size > 0);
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
      teams: this.season.teams.map((t) => ({
        id: t.id,
        name: t.name,
        short: t.short,
        colours: [t.colour1, t.colour2],
      })),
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

  requireHost(player: Player): void {
    if (player.id !== this.hostId) throw new Refusal('host-only');
  }
}

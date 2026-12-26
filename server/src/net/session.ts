/** One connection: turns its messages into calls on its room. */
import { parseClientMessage } from '../../../shared/parse';
import type { ClientMessage, ServerMessage } from '../../../shared/protocol';
import { cleanName } from '../rooms/identity';
import type { RoomRegistry } from '../rooms/registry';
import { Refusal, type Connection, type Player, type Room } from '../rooms/room';
import { RateLimit } from './rateLimit';

export class Session implements Connection {
  private place: { room: Room; player: Player } | null = null;
  private readonly limit = new RateLimit(20, 10);

  constructor(
    private readonly rooms: RoomRegistry,
    private readonly write: (message: ServerMessage) => void,
  ) {}

  send(message: ServerMessage): void {
    // Removed from the room: this connection may create or join another.
    if (message.type === 'left') this.place = null;
    this.write(message);
  }

  /** Never rejects. */
  async receive(raw: string): Promise<void> {
    try {
      if (!this.limit.take()) throw new Refusal('too-fast');
      const message = parseClientMessage(raw);
      if (!message) throw new Refusal('bad-message');
      await this.handle(message);
    } catch (error) {
      if (!(error instanceof Refusal)) console.error(error);
      this.send({ type: 'error', code: error instanceof Refusal ? error.code : 'server-error' });
    }
  }

  private async handle(m: ClientMessage): Promise<void> {
    switch (m.type) {
      case 'createRoom':
        this.requireOutside();
        if (!cleanName(m.name)) throw new Refusal('bad-name');
        return this.enter(this.rooms.create(), (room) => room.join(this, m.name));
      case 'joinRoom':
        this.requireOutside();
        return this.enter(this.rooms.find(m.code), (room) => room.join(this, m.name));
      case 'rejoin':
        this.requireOutside();
        return this.enter(this.rooms.find(m.code), (room) => room.rejoin(this, m.token));
    }
    if (!this.place) throw new Refusal('not-in-room');
    const { room, player } = this.place;
    switch (m.type) {
      case 'pickSeat':
        return room.pickSeat(player, m.seat);
      case 'removePlayer':
        room.removeOther(player, m.playerId);
        return;
      case 'leaveRoom':
        room.remove(player);
        return this.rooms.releaseIfIdle(room);
      case 'pickTrack':
        return room.pickTrack(player, m.trackId, m.cars);
      case 'pickWeather':
        return room.pickWeather(player, m.weather);
      case 'pickTeams':
        return room.pickTeams(player, m.teams);
      case 'pickLaps':
        return room.pickLaps(player, m.laps);
      case 'setStrategy':
        return room.setStrategy(player, m.driverId, m.strategy);
      case 'pickCar':
        return room.pickCar(player, m.car);
      case 'startRace':
        return room.startRace(player, m.laps);
      case 'startSeason':
        return room.startSeason(player, m.races, m.laps);
      case 'endSeason':
        return room.endSeason(player);
      case 'backToLobby':
        return room.backToLobby(player);
      case 'command': {
        const answer = await room.command(player, m.car, m.command);
        return this.send(
          'tick' in answer
            ? { type: 'commandResult', ref: m.ref, ok: true, tick: answer.tick }
            : { type: 'commandResult', ref: m.ref, ok: false, reason: answer.reason },
        );
      }
    }
  }

  private requireOutside(): void {
    if (this.place) throw new Refusal('already-in-room');
  }

  private enter(room: Room, how: (room: Room) => Player): void {
    try {
      this.place = { room, player: how(room) };
    } finally {
      this.rooms.releaseIfIdle(room);
    }
  }

  close(): void {
    if (!this.place) return;
    const { room, player } = this.place;
    this.place = null;
    room.disconnect(this, player);
    this.rooms.releaseIfIdle(room);
  }
}

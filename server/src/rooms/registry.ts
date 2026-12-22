/** The rooms in use, loaded from the database when someone comes in and dropped when everyone has gone. */
import { newRoomCode } from './identity';
import { Refusal, Room, type RoomServices } from './room';

export class RoomRegistry {
  private readonly rooms = new Map<string, Room>();

  private readonly services: RoomServices;

  constructor(services: Omit<RoomServices, 'raceOver'>) {
    this.services = { ...services, raceOver: (room) => this.releaseIfIdle(room) };
  }

  create(): Room {
    for (;;) {
      const row = this.services.store.createRoom(newRoomCode());
      if (!row) continue;
      const room = new Room(this.services, row);
      this.rooms.set(room.code, room);
      return room;
    }
  }

  find(rawCode: string): Room {
    const code = rawCode.trim().toUpperCase();
    let room = this.rooms.get(code);
    if (!room) {
      const row = this.services.store.findRoom(code);
      if (!row) throw new Refusal('no-such-room');
      room = new Room(this.services, row);
      this.rooms.set(code, room);
    }
    return room;
  }

  /** Call after someone leaves or fails to get in. */
  releaseIfIdle(room: Room): void {
    if (room.idle) this.rooms.delete(room.code);
  }

  stop(): void {
    for (const room of this.rooms.values()) room.stop();
  }
}

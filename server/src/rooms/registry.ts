/** The rooms in use, loaded from the database when someone comes in and dropped when everyone has gone. */
import type { RoomStore } from '../db/roomStore';
import { newRoomCode } from './identity';
import { Refusal, Room } from './room';

export class RoomRegistry {
  private readonly rooms = new Map<string, Room>();

  constructor(private readonly store: RoomStore) {}

  create(): Room {
    for (;;) {
      const row = this.store.createRoom(newRoomCode());
      if (!row) continue;
      const room = new Room(this.store, row);
      this.rooms.set(room.code, room);
      return room;
    }
  }

  find(rawCode: string): Room {
    const code = rawCode.trim().toUpperCase();
    let room = this.rooms.get(code);
    if (!room) {
      const row = this.store.findRoom(code);
      if (!row) throw new Refusal('no-such-room');
      room = new Room(this.store, row);
      this.rooms.set(code, room);
    }
    return room;
  }

  /** Call after someone leaves or fails to get in. */
  releaseIfEmpty(room: Room): void {
    if (room.empty) this.rooms.delete(room.code);
  }
}

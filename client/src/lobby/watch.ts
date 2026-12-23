/** Watching on your own: a room is made, the track prepared and the race started without stopping in the lobby. */
import type { ClientMessage, RoomState } from '../../../shared/protocol';

export interface Watch {
  trackId: string;
  laps: number;
}

/** The name in the room of someone who didn't type one. */
export const WATCHER = 'Spectator';

export class WatchStart {
  private asked = false;
  private started = false;

  constructor(readonly watch: Watch) {}

  /** What to send now that the room looks like this. */
  next(room: RoomState): ClientMessage | null {
    const { trackId, laps } = this.watch;
    if (room.trackId !== trackId) {
      if (this.asked) return null;
      this.asked = true;
      return { type: 'pickTrack', trackId };
    }
    if (!room.trackReady || this.started) return null;
    this.started = true;
    return { type: 'startRace', laps };
  }
}

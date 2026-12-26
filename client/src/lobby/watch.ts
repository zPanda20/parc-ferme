/** Watching on your own: a room is made, the track prepared and the race (or the season's first) started without stopping in the lobby. */
import type { CarType } from '../../../shared/carSetup';
import type { Weather } from '../../../shared/weather';
import type { ClientMessage, RoomState } from '../../../shared/protocol';
import type { SeasonRaces } from '../../../shared/season';

export type Watch = { laps: number; weather: Weather } & ({ trackId: string; cars?: CarType } | { races: SeasonRaces });

/** The name in the room of someone who didn't type one. */
export const WATCHER = 'Spectator';

export class WatchStart {
  private askedWeather = false;
  private asked = false;
  private started = false;

  constructor(readonly watch: Watch) {}

  /** What to send now that the room looks like this. */
  next(room: RoomState): ClientMessage | null {
    const { watch } = this;
    const { laps, weather } = watch;
    if (room.weather.choice !== weather) {
      if (this.askedWeather) return null;
      this.askedWeather = true;
      return { type: 'pickWeather', weather };
    }
    if ('races' in watch ? !room.season : room.trackId !== watch.trackId || (watch.cars && room.cars !== watch.cars)) {
      if (this.asked) return null;
      this.asked = true;
      return 'races' in watch
        ? { type: 'startSeason', races: watch.races, laps }
        : { type: 'pickTrack', trackId: watch.trackId, ...(watch.cars && { cars: watch.cars }) };
    }
    if (!room.trackReady || this.started) return null;
    this.started = true;
    return { type: 'startRace', laps };
  }
}

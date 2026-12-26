/** What the page tells the offline game's worker. The worker answers with the server's own messages. */
import type { ClientMessage } from '../../../shared/protocol';
import type { CarSetup, CarType } from '../../../shared/carSetup';
import type { Weather } from '../../../shared/weather';
import type { Strategy } from '../../../shared/strategy';

/** The first message to the worker. */
export interface OfflineStart {
  type: 'offlineStart';
  trackId: string;
  laps: number;
  /** What they race with. Default: open-wheel. */
  cars?: CarType;
  weather: Weather;
  /** Whose car the player drives; null to watch. */
  driverId: string | null;
  /** The plan for that car. Without one the crew makes its own. */
  strategy?: Strategy;
  /** The chassis and engine of the player's team. Without them it gets some of the mix, like the others. */
  car?: CarSetup;
  /** Where the track's racing lines are (scripts/offlineLines.ts). null: work them out here. */
  linesUrl: string | null;
  /** Default: a new race every time. */
  seed?: number;
  /** Default: 1, real time. */
  speed?: number;
}

export type OfflineCommand = Extract<ClientMessage, { type: 'command' }>;
export type ToOffline = OfflineStart | OfflineCommand;

/** The player's id in the room that the race view is shown. */
export const OFFLINE_PLAYER = 'you';

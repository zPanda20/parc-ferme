/** Watching alone: from an empty room to a race on the chosen track, driven like the client does it. */
import { expect, it } from 'vitest';
import { WatchStart } from '../client/src/lobby/watch';
import type { RoomState } from '../shared/protocol';
import { DEFAULT_TRACK } from '../shared/track';

const room = (trackId: string, trackReady: boolean) => ({ trackId, trackReady }) as RoomState;

it('picks the track once, waits for it, then starts once', () => {
  const start = new WatchStart({ trackId: 'spa', laps: 2 });
  expect(start.next(room(DEFAULT_TRACK, true))).toEqual({ type: 'pickTrack', trackId: 'spa' });
  expect(start.next(room(DEFAULT_TRACK, true))).toBeNull();
  expect(start.next(room('spa', false))).toBeNull();
  expect(start.next(room('spa', true))).toEqual({ type: 'startRace', laps: 2 });
  expect(start.next(room('spa', true))).toBeNull();
});

it('starts at once on the track the room already has', () => {
  expect(new WatchStart({ trackId: DEFAULT_TRACK, laps: 1 }).next(room(DEFAULT_TRACK, true))).toEqual({
    type: 'startRace',
    laps: 1,
  });
});

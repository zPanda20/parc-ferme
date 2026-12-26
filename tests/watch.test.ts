/** Watching alone: from an empty room to a race on the chosen track, driven like the client does it. */
import { expect, it } from 'vitest';
import { WatchStart } from '../client/src/lobby/watch';
import type { RoomState } from '../shared/protocol';
import { DEFAULT_TRACK } from '../shared/track';

const room = (trackId: string, trackReady: boolean, season: unknown = null) =>
  ({ trackId, trackReady, season, weather: { choice: 'any', forecast: [] } }) as unknown as RoomState;

it('picks the track once, waits for it, then starts once', () => {
  const start = new WatchStart({ trackId: 'spa', laps: 2, weather: 'any' });
  expect(start.next(room(DEFAULT_TRACK, true))).toEqual({ type: 'pickTrack', trackId: 'spa' });
  expect(start.next(room(DEFAULT_TRACK, true))).toBeNull();
  expect(start.next(room('spa', false))).toBeNull();
  expect(start.next(room('spa', true))).toEqual({ type: 'startRace', laps: 2 });
  expect(start.next(room('spa', true))).toBeNull();
});

it('starts at once on the track the room already has', () => {
  expect(new WatchStart({ trackId: DEFAULT_TRACK, laps: 1, weather: 'any' }).next(room(DEFAULT_TRACK, true))).toEqual({
    type: 'startRace',
    laps: 1,
  });
});

it('starts a season once, waits for its first circuit, then starts the race', () => {
  const start = new WatchStart({ races: 4, laps: 2, weather: 'any' });
  expect(start.next(room(DEFAULT_TRACK, true))).toEqual({ type: 'startSeason', races: 4, laps: 2 });
  expect(start.next(room(DEFAULT_TRACK, true))).toBeNull();
  expect(start.next(room('monza', false, {}))).toBeNull();
  expect(start.next(room('monza', true, {}))).toEqual({ type: 'startRace', laps: 2 });
});

it('starts a speedway championship', () => {
  const start = new WatchStart({ races: 'speedways', laps: 15, weather: 'any' });
  expect(start.next(room(DEFAULT_TRACK, true))).toEqual({ type: 'startSeason', races: 'speedways', laps: 15 });
  expect(start.next(room('michigan-oval', true, {}))).toEqual({ type: 'startRace', laps: 15 });
});

it('asks for the weather first, once', () => {
  const start = new WatchStart({ trackId: DEFAULT_TRACK, laps: 1, weather: 'wet' });
  expect(start.next(room(DEFAULT_TRACK, true))).toEqual({ type: 'pickWeather', weather: 'wet' });
  expect(start.next(room(DEFAULT_TRACK, true))).toBeNull();
});

import { BASE_STRIDE } from 'race-manager-3d-engine';
import { expect, test } from 'vitest';
import { parseClientMessage } from '../shared/parse';
import { TEAMS_IN_RACE } from '../shared/protocol';
import { decodeFrame, encodeFrame, F } from '../shared/race';

const parse = (m: unknown) => parseClientMessage(JSON.stringify(m));

test('valid messages pass, without unknown fields', () => {
  expect(parse({ type: 'joinRoom', code: 'ABCD', name: 'Luke', admin: true })).toEqual({
    type: 'joinRoom',
    code: 'ABCD',
    name: 'Luke',
  });
  const command = { type: 'command', ref: 1, car: 3, command: { type: 'mode', value: 'push' } };
  expect(parse(command)).toEqual(command);
  expect(parse({ type: 'pickTrack', trackId: 'spa' })).toEqual({ type: 'pickTrack', trackId: 'spa' });
  expect(parse({ type: 'startSeason', races: 8, laps: 3 })).toEqual({ type: 'startSeason', races: 8, laps: 3 });
  expect(parse({ type: 'startSeason', races: 'stock', laps: 15 })).toEqual({ type: 'startSeason', races: 'stock', laps: 15 });
  expect(parse({ type: 'startSeason', races: 'speedways', laps: 15 })).toEqual({ type: 'startSeason', races: 'speedways', laps: 15 });
  const teams = Array.from({ length: TEAMS_IN_RACE }, (_, i) => `team-${i}`);
  expect(parse({ type: 'pickTeams', teams })).toEqual({ type: 'pickTeams', teams });
  expect(parse({ type: 'pickLaps', laps: 12 })).toEqual({ type: 'pickLaps', laps: 12 });
  const strategy = { start: 'soft', stops: [{ lap: 5, tyre: 'hard' }] };
  expect(parse({ type: 'setStrategy', driverId: 'a', strategy: { ...strategy, fuel: 3 } })).toEqual({ type: 'setStrategy', driverId: 'a', strategy });
  expect(parse({ type: 'setStrategy', driverId: 'a', strategy: null })).toEqual({ type: 'setStrategy', driverId: 'a', strategy: null });
  const car = { chassis: 'low-downforce', engine: 'v10' };
  expect(parse({ type: 'pickCar', car: { ...car, wings: 9 } })).toEqual({ type: 'pickCar', car });
  expect(parse({ type: 'pickSeat', seat: null })).toEqual({ type: 'pickSeat', seat: null });
});

test('anything else is turned down', () => {
  expect(parseClientMessage('{nope')).toBeNull();
  for (const bad of [
    null,
    [],
    {},
    { type: 'toString' },
    { type: 'joinRoom', code: 5, name: 'Luke' },
    { type: 'pickTrack' },
    { type: 'pickCar' },
    { type: 'pickCar', car: { chassis: 'low-downforce', engine: 'v8' } },
    { type: 'pickTeams', teams: ['one'] },
    { type: 'pickTeams', teams: Array(TEAMS_IN_RACE).fill(1) },
    { type: 'startSeason', races: 1, laps: 3 },
    { type: 'startSeason', races: 8 },
    { type: 'startSeason', races: 'ovals', laps: 3 },
    { type: 'startSeason', races: 'speedways' },
    { type: 'startSeason', races: 'open-wheel', laps: 15 },
    { type: 'pickLaps', laps: 0 },
    { type: 'setStrategy', driverId: 'a' },
    { type: 'setStrategy', driverId: 'a', strategy: { start: 'soft' } },
    { type: 'setStrategy', driverId: 'a', strategy: { start: 'slick', stops: [] } },
    { type: 'setStrategy', driverId: 'a', strategy: { start: 'soft', stops: [{ lap: 1.5, tyre: 'hard' }] } },
    { type: 'setStrategy', driverId: 'a', strategy: { start: 'soft', stops: [{ lap: 3 }] } },
    { type: 'setStrategy', driverId: 'a', strategy: { start: 'soft', stops: Array(9).fill({ lap: 3, tyre: 'hard' }) } },
    { type: 'startRace', laps: 0 },
    { type: 'startRace', laps: 2.5 },
    { type: 'startRace', laps: 1000 },
    { type: 'command', ref: 1, car: -1, command: { type: 'mode', value: 'push' } },
    { type: 'command', ref: 1, car: 1, command: { type: 'mode', value: 'warp' } },
    { type: 'command', ref: 1, car: 1, command: { type: 'pit' } },
  ])
    expect(parse(bad), JSON.stringify(bad)).toBeNull();
});

test('a frame survives the wire to the millimetre', () => {
  const stride = BASE_STRIDE + 1; // One value of the rules' own.
  const frame = new Float32Array(stride * 2);
  frame[F.x] = -1234.567;
  frame[stride + F.yaw] = 3.14159;
  frame[stride + BASE_STRIDE] = 2;
  const back = decodeFrame(JSON.parse(JSON.stringify(encodeFrame(frame, stride))) as number[], stride);
  expect(back[F.x]).toBeCloseTo(-1234.567, 3);
  expect(back[stride + F.yaw]).toBeCloseTo(3.1416, 4);
  expect(back[stride + BASE_STRIDE]).toBe(2);
});

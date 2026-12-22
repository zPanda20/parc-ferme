import { expect, test } from 'vitest';
import { parseClientMessage } from '../shared/parse';
import { TEAMS_IN_RACE } from '../shared/protocol';
import { decodeFrame, encodeFrame, F, FRAME_STRIDE } from '../shared/race';

const parse = (m: unknown) => parseClientMessage(JSON.stringify(m));

test('valid messages pass, without unknown fields', () => {
  expect(parse({ type: 'joinRoom', code: 'ABCD', name: 'Luke', admin: true })).toEqual({
    type: 'joinRoom',
    code: 'ABCD',
    name: 'Luke',
  });
  const command = { type: 'command', ref: 1, car: 3, command: { type: 'mode', value: 'push' } };
  expect(parse(command)).toEqual(command);
  const teams = Array.from({ length: TEAMS_IN_RACE }, (_, i) => `team-${i}`);
  expect(parse({ type: 'pickTeams', teams })).toEqual({ type: 'pickTeams', teams });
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
    { type: 'pickTeams', teams: ['one'] },
    { type: 'pickTeams', teams: Array(TEAMS_IN_RACE).fill(1) },
    { type: 'startRace', laps: 0 },
    { type: 'startRace', laps: 2.5 },
    { type: 'startRace', laps: 1000 },
    { type: 'command', ref: 1, car: -1, command: { type: 'mode', value: 'push' } },
    { type: 'command', ref: 1, car: 1, command: { type: 'mode', value: 'warp' } },
    { type: 'command', ref: 1, car: 1, command: { type: 'pit' } },
  ])
    expect(parse(bad), JSON.stringify(bad)).toBeNull();
});

test('a frame survives the wire to the centimetre', () => {
  const frame = new Float32Array(FRAME_STRIDE * 2);
  frame[F.x] = -1234.567;
  frame[FRAME_STRIDE + F.yaw] = 3.14159;
  frame[FRAME_STRIDE + F.mode] = 2;
  const back = decodeFrame(JSON.parse(JSON.stringify(encodeFrame(frame))) as number[]);
  expect(back[F.x]).toBeCloseTo(-1234.57, 2);
  expect(back[FRAME_STRIDE + F.yaw]).toBeCloseTo(3.142, 3);
  expect(back[FRAME_STRIDE + F.mode]).toBe(2);
});

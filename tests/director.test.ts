import { BASE_STRIDE, TimelineBuffer, Track } from 'race-manager-3d-engine';
import { LiveDirector } from 'race-manager-3d-engine/director';
import { expect, test } from 'vitest';
import { TV } from '../client/src/race/directorConfig';
import { F } from '../shared/race';
import { DEFAULT_TRACK, trackDef } from '../shared/track';

const CARS = 20;
const SPEED = 50;
const track = new Track(trackDef(DEFAULT_TRACK));

/** What the director shows when the cars in these places are this close (s) to the car ahead, and all others are 2 s apart. */
function shown(gaps: Record<number, number>) {
  const info = {
    trackId: DEFAULT_TRACK,
    rules: 'none',
    seed: 1,
    laps: 5,
    weather: 'dry' as const,
    carCount: CARS,
    frameDt: 1 / 30,
    frameTicks: 2,
    stride: BASE_STRIDE,
    channels: [],
    routes: ['main'],
    startTime: 0,
    splitStep: 10,
  };
  const buffer = new TimelineBuffer(info, 4);
  for (let tick = 0; tick <= 60 * 60; tick += 4) {
    const frame = new Float32Array(CARS * BASE_STRIDE);
    let behind = 0;
    for (let car = 0; car < CARS; car++) {
      if (car > 0) behind += gaps[car + 1] ?? 2;
      frame[car * BASE_STRIDE + F.progress] = 2000 + (tick / 60 - behind) * SPEED;
      frame[car * BASE_STRIDE + F.speed] = SPEED;
    }
    buffer.addFrame(tick, frame);
  }
  const director = new LiveDirector(buffer, track, [], [], TV);
  const { moment } = director.update(50, 10);
  return { kind: moment.kind, place: moment.car + 1 };
}

test('of two equal fights, the TV director shows the one nearer the front', () => {
  expect(shown({ 5: 0.3, 16: 0.3 })).toEqual({ kind: 'battle', place: 4 });
});

test('a much closer fight at the back still beats a loose one further up', () => {
  expect(shown({ 5: 0.4, 16: 0.05 })).toEqual({ kind: 'battle', place: 15 });
});

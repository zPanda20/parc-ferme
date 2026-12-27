import { BASE_STRIDE, sampleCar } from 'race-manager-3d-engine';
import { expect, test } from 'vitest';
import { DELAY_TICKS, Playback } from '../client/src/race/playback';
import { encodeFrame, F, type RaceEvent, type RacePast, type TimelineInfo } from '../shared/race';

const INFO: TimelineInfo = {
  trackId: 'circle',
  rules: 'none',
  seed: 1,
  laps: 1,
  weather: 'dry',
  carCount: 1,
  frameDt: 1 / 30,
  frameTicks: 2,
  stride: BASE_STRIDE,
  channels: [],
  routes: ['main'],
  startTime: 0,
  splitStep: 10,
};
const NOTHING: RacePast = { events: [], firstReach: [] };

/** One car driving in a circle of radius 100 at 50 m/s. */
function wire(tick: number): number[] {
  const angle = ((tick / 60) * 50) / 100;
  const frame = new Float32Array(BASE_STRIDE);
  frame[F.x] = 100 * Math.cos(angle);
  frame[F.z] = 100 * Math.sin(angle);
  frame[F.yaw] = Math.atan2(-Math.sin(angle), Math.cos(angle));
  frame[F.speed] = 50;
  return encodeFrame(frame, BASE_STRIDE);
}

/** Plays `seconds` at 60 pictures a second, over a network that delays each snapshot by `lag(tick)` ms. */
function play(seconds: number, lag: (tick: number) => number, events: RaceEvent[] = []) {
  const playback = new Playback(INFO, NOTHING);
  playback.addEvents(events);
  const inbox: { tick: number; at: number }[] = [];
  for (let tick = 0; tick <= seconds * 60; tick += 4) inbox.push({ tick, at: 1000 + (tick / 60) * 1000 + lag(tick) });
  // One connection: a late message holds up those behind it.
  for (let i = 1; i < inbox.length; i++) inbox[i]!.at = Math.max(inbox[i]!.at, inbox[i - 1]!.at);
  const pictures: { live: number; tick: number; x: number; z: number; due: RaceEvent[] }[] = [];
  for (let now = 1000; now < 1000 + seconds * 1000; now += 1000 / 60) {
    while (inbox[0] && inbox[0].at <= now) playback.addSnapshot(inbox[0].tick, wire(inbox.shift()!.tick), now);
    const due = playback.advance(now);
    if (playback.tick < 0) continue;
    const { x, z } = sampleCar(playback.buffer, playback.time, 0);
    pictures.push({ live: ((now - 1000) / 1000) * 60, tick: playback.tick, x, z, due });
  }
  return pictures;
}

test('plays about 1.5 s behind, smoothly, on a shaky network', () => {
  const pictures = play(20, (tick) => 40 + ((tick * 7919) % 120) + (tick === 600 ? 700 : 0));
  const settled = pictures.filter((p) => p.live > 240);
  for (const p of settled) {
    expect(p.live - p.tick).toBeGreaterThan(DELAY_TICKS - 2);
    expect(p.live - p.tick).toBeLessThan(DELAY_TICKS + 12);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(100, 1);
  }
  // Never stops, jumps or goes backwards, even when a snapshot is 0.7 s late.
  for (let i = 1; i < settled.length; i++) {
    const moved = settled[i]!.tick - settled[i - 1]!.tick;
    expect(moved).toBeGreaterThan(0.9);
    expect(moved).toBeLessThan(1.1);
  }
});

test('events come due when playback reaches their tick, once', () => {
  const event = { t: 301 / 60, tick: 301, type: 'command', cars: [0] };
  const pictures = play(10, () => 30, [event]);
  const shown = pictures.filter((p) => p.due.length > 0);
  expect(shown).toHaveLength(1);
  expect(shown[0]!.due).toEqual([event]);
  expect(shown[0]!.tick).toBeGreaterThanOrEqual(301);
  expect(shown[0]!.tick).toBeLessThan(302.1);
});

test('someone joining late starts 1.5 s behind at once, and a repeat after reconnecting changes nothing', () => {
  const early = { t: 5, tick: 300, type: 'spin', cars: [0] };
  const late = { t: 950 / 60, tick: 950, type: 'lap', cars: [0] };
  const playback = new Playback(INFO, { events: [early, late], firstReach: [] });
  const catchUp = () => {
    for (let tick = 820; tick <= 1000; tick += 4) playback.addSnapshot(tick, wire(tick), 5000);
    playback.addEvents([late]);
  };
  catchUp();
  expect(playback.advance(5000)).toEqual([early]);
  expect(playback.tick).toBe(1000 - DELAY_TICKS);
  catchUp();
  expect(playback.advance(5100)).toHaveLength(0);
  playback.end([]);
  expect(playback.ended).toBe(false);
  const due = playback.advance(7000);
  expect(due).toEqual([late]);
  expect(playback.buffer.events).toEqual([early, late]);
  expect([playback.tick, playback.ended]).toEqual([1000, true]);
});

test('cars go round a turn in a curve, not in straight lines from snapshot to snapshot', () => {
  const settled = play(20, () => 40).filter((p) => p.live > 240);
  // Straight lines cut the corner by 14 mm.
  for (const p of settled) expect(Math.abs(Math.hypot(p.x, p.z) - 100)).toBeLessThan(0.006);
});

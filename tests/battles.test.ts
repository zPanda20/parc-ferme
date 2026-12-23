import { createRace, createRaceContext, initPhysics, step, Track, type Race, type RaceContext, type RaceEvent } from 'race-manager-3d-engine';
import { beforeAll, expect, test } from 'vitest';
import { BATTLES } from '../config/battles';
import { openWheel, type OpenWheelCar, type OpenWheelRace } from '../rules/openwheel';
import { findBattles } from '../rules/openwheel/battles';
import { BattleFinder, bendsOf } from '../scripts/battles';
import { trackDef } from '../shared/track';

type R = Race<OpenWheelCar, OpenWheelRace>;
let context: RaceContext;
beforeAll(async () => {
  await initPhysics();
  context = createRaceContext(new Track(trackDef('test-circuit')), openWheel);
}, 60_000);

/** Everybody drives equally well. `skills` are for the second car. */
function newRace(cars: number, seed: number, skills = {}): R {
  const ratings = { pace: 75, racecraft: 75, aggression: 60, consistency: 75, starts: 75 };
  const entries = Array.from({ length: cars }, (_, i) => ({
    driver: { id: `d${i}`, team: 't', name: `D${i}`, code: `D${i}`, number: i, ratings: { ...ratings, ...(i === 1 && skills) } },
    calls: null,
  }));
  return createRace(context, { seed, laps: 3, entries }, { frames: 'latest' }) as R;
}

/** Put the second car right beside the first, on its left or right (-1 or 1). */
function putBeside(race: R, side: number): void {
  const [a, b] = race.cars as [R['cars'][0], R['cars'][0]];
  const middle = race.pathOf(a).sample(a.s);
  const place = (car: typeof a, d: number) =>
    Object.assign(car, { path: 'main', state: 'drive', s: a.s, d, i: a.i, tx: a.tx, tz: a.tz, x: middle.x - a.tz * d, z: middle.z + a.tx * d, yaw: a.yaw, v: a.v, lap: a.lap, dDot: 0, progress: a.progress, passSide: 0, mistakeTimer: 0 });
  place(a, -side * 1.6);
  place(b, side * 1.6);
}

test('two cars go through bends side by side without touching', () => {
  const longest: number[] = [];
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const race = newRace(2, seed);
    while (race.t < 14) step(race);
    putBeside(race, seed % 2 ? 1 : -1);
    const events: RaceEvent[] = [];
    let beside = 0;
    for (let tick = 0; tick < 60 * 30; tick++) {
      events.push(...step(race).events);
      const [a, b] = race.cars;
      if (a!.ext.battle.left + a!.ext.battle.right === 0) break;
      beside += 1 / 60;
      expect(Math.abs(a!.d - b!.d)).toBeGreaterThan(openWheel.vehicle.width);
    }
    expect(events.filter((e) => e.type === 'contact')).toEqual([]);
    longest.push(beside);
  }
  // Not every battle lasts, and none of them is told to.
  expect(Math.max(...longest)).toBeGreaterThan(6);
  expect(Math.min(...longest)).toBeLessThan(Math.max(...longest));
});

test('only a car across the road from another is beside it, not one behind or in the pit lane', () => {
  const race = newRace(2, 1);
  const beside = (along: number, across: number, path = 'main') => {
    race.cars.forEach((car, i) => Object.assign(car, { path: i ? path : 'main', state: 'drive', s: 100 + i * along, d: i * across }));
    findBattles(race);
    const { left, right } = race.cars[0]!.ext.battle;
    return [left, right];
  };
  expect(beside(2, 3)).toEqual([0, 1]);
  expect(beside(2, -3)).toEqual([1, 0]);
  expect(beside(5.5, 0.5)).toEqual([0, 0]);
  expect(beside(BATTLES.alongside + 0.1, 3)).toEqual([0, 0]);
  expect(beside(2, 3, 'pit')).toEqual([0, 0]);
});

test('whoever loses the fight wants the place back, and an eager driver for longer', () => {
  const wants = (aggression: number) => {
    const race = newRace(2, 1, { aggression });
    const [a, b] = race.cars;
    const at = (car: typeof a, s: number, d: number) => Object.assign(car!, { path: 'main', state: 'drive', s, d, progress: s });
    at(a, 102, 2);
    at(b, 100, -2);
    findBattles(race);
    at(a, 110, 2);
    findBattles(race);
    expect(b!.ext.battle.rival).toBe(0);
    expect(a!.ext.battle.answerUntil).toBe(0);
    return b!.ext.battle.answerUntil - race.t;
  };
  expect(wants(60)).toBeCloseTo(BATTLES.answerFor, 9);
  expect(wants(90)).toBeGreaterThan(wants(60));
});

test('the battle counter counts bends, places changed and touches', () => {
  const race = newRace(2, 1);
  const info = race.info();
  const lap = race.lapLength;
  const bends = bendsOf(context.lines.main!);
  expect(bends.length).toBeGreaterThan(2);
  const finder = new BattleFinder(info, lap, bends);
  const frame = race.writeFrame();
  const speed = 40;
  let t = 0;
  for (let s = 10; s < lap; s += speed * 0.1, t += 0.1) {
    race.cars.forEach((car, i) => {
      // Progress and speed, as in a frame: the lead changes half way round.
      frame[i * info.stride + 4] = speed;
      frame[i * info.stride + 7] = s + (i ? (s < lap / 2 ? 2 : -2) : 0);
      expect(car.idx).toBe(i);
    });
    finder.frame(t, 0.1, frame);
  }
  const [battle, ...more] = finder.finish([{ t: 5, tick: 300, type: 'contact', cars: [1, 0] }]);
  expect(more).toEqual([]);
  expect(battle).toMatchObject({ cars: [0, 1], swaps: 1, touched: true });
  expect(battle!.bends).toBe(bends.filter((b) => b > 10).length);
  race.dispose();
});

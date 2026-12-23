import { createRace, createRaceContext, initPhysics, step, Track, type Command, type RaceContext } from 'race-manager-3d-engine';
import { beforeAll, expect, test } from 'vitest';
import { openWheel, type OpenWheelCar, type OpenWheelRace } from '../rules/openwheel';
import { breakPart } from '../rules/openwheel/damage';
import { LIMPING } from '../rules/openwheel/limping';
import { decodePlan } from '../shared/race';
import type { DamagePart } from '../shared/damage';
import { trackDef } from '../shared/track';

let context: RaceContext;
beforeAll(async () => {
  await initPhysics();
  context = createRaceContext(new Track(trackDef('norisring')), openWheel);
}, 120_000);

function newRace(laps: number, cars = 4, seed = 5) {
  const entries = Array.from({ length: cars }, (_, i) => {
    const ratings = { pace: 80 - i, racecraft: 75, aggression: 60, consistency: 75, starts: 75 };
    return { driver: { id: `d${i}`, team: `t${Math.floor(i / 2)}`, name: `D${i}`, code: `D${i}`, number: i, ratings }, calls: null };
  });
  return createRace<OpenWheelCar, OpenWheelRace>(context, { seed, laps, entries }, { frames: 'none' });
}
type TestRace = ReturnType<typeof newRace>;
type TestCar = TestRace['cars'][number];

function run(race: TestRace, until: () => boolean, commands: Command[] = []): void {
  while (!race.finished && !until()) step(race, commands.splice(0));
}
const onLapOne = (race: TestRace, car: TestCar) => run(race, () => car.lap === 1 && car.s > 300);

test('a bent wing races on, a broken one comes in and is put right', () => {
  const race = newRace(5);
  const [bent, broken] = [race.cars[0]!, race.cars[2]!];
  onLapOne(race, bent);
  breakPart(race, bent, 'frontWingLeft', 1);
  breakPart(race, broken, 'frontWingLeft', 2);
  run(race, () => broken.path === 'pit');
  expect(broken.lap).toBe(1);
  let longest = 0;
  run(race, () => ((longest = Math.max(longest, broken.ext.pit.work ?? 0)), broken.ext.pit.stops === 1));
  expect(longest).toBeGreaterThan(5);
  expect(longest).toBeLessThan(7);
  expect(broken.ext.damage.frontWingLeft).toBe(0);
  expect(bent.ext.limp).toBe(1);
  expect(bent.ext.pit.stops).toBe(0);
}, 60_000);

test('a car with broken suspension drives to its garage and retires there', () => {
  const race = newRace(5);
  const car = race.cars[1]!;
  onLapOne(race, car);
  breakPart(race, car, 'suspensionFL', 2);
  expect(car.state).toBe('drive');
  run(race, () => car.state === 'retired');
  expect(car.path).toBe('pit');
  expect(Math.abs(car.s - race.state.pits!.boxes[car.entry.driver.team]!)).toBeLessThan(1.5);
  const from = race.t;
  run(race, () => race.t > from + 15);
  // Clear of the lane and the box, so the other car of the team can stop there.
  expect(Math.abs(car.d)).toBeGreaterThan(race.pathOf(car).width / 2 + 5);
  expect(car.ext.pit.stops).toBe(0);
}, 60_000);

test('it comes in on the last lap too, where a car with a broken wing limps to the finish', () => {
  const race = newRace(2);
  const [wreck, wing] = [race.cars[3]!, race.cars[2]!];
  run(race, () => wreck.lap === 2 && wreck.s > 200);
  breakPart(race, wreck, 'suspensionRR', 2);
  breakPart(race, wing, 'rearWing', 2);
  run(race, () => false);
  expect(wreck.path).toBe('pit');
  expect(wing.finished).toBe(true);
  expect(wing.ext.pit.stops).toBe(0);
}, 60_000);

test.each<DamagePart>(['frontWingRight', 'rearWing', 'tyreRL', 'suspensionFR'])('a limping car (%s) keeps to the side, and others go past without touching it', (part) => {
  const race = newRace(4, 8);
  const car = race.cars[0]!;
  onLapOne(race, car);
  breakPart(race, car, part, 2);
  const from = race.t;
  const places: number[] = [];
  let nearest = Infinity;
  run(race, () => {
    if (car.path !== 'main' || car.ext.limp === 1) return true;
    if (race.t < from + 6) return false;
    places.push((car.d * race.state.pits!.entrySide) / (race.pathOf(car).width / 2 - LIMPING.edge));
    for (const other of race.cars) if (other !== car && other.path === 'main' && Math.abs(other.s - car.s) < 4) nearest = Math.min(nearest, Math.abs(other.d - car.d));
    return false;
  });
  expect(Math.min(...places)).toBeGreaterThan(0.8);
  expect(nearest).toBeGreaterThan(2.5);
  expect(race.events.filter((e) => e.t > from + 6 && (e.type === 'contact' || e.type === 'dive') && e.cars.includes(car.idx))).toEqual([]);
}, 60_000);

test('a player can keep a broken car out for a while, but not a wreck', () => {
  const race = newRace(8);
  const car = race.cars[1]!;
  onLapOne(race, car);
  breakPart(race, car, 'frontWingLeft', 2);
  step(race, []);
  expect(decodePlan(openWheel.channelValues!(race, car)[5]!)?.lap).toBe(1);
  const stay = () => step(race, [{ car: 1, type: 'pit', value: 'stay' }]).rejected.map((r) => r.reason);
  expect(stay()).toEqual([]);
  run(race, () => car.lap === 4 || car.path === 'pit');
  expect(car.lap).toBe(4);
  run(race, () => car.ext.pit.stops === 1 || car.lap === 6);
  expect(car.ext.pit.stops).toBe(1);
  breakPart(race, car, 'suspensionRL', 2);
  run(race, () => car.path === 'main');
  expect(stay()).toEqual(['the car is beyond repair']);
}, 60_000);

test('a bent front wing runs wide and a bent rear wing steps out, far more often than a healthy car', () => {
  const count = (part: DamagePart | null) => {
    const race = newRace(8, 1);
    const car = race.cars[0]!;
    onLapOne(race, car);
    let [slides, last] = [0, 0];
    run(race, () => {
      if (part) car.ext.damage[part] = 1;
      if (part === 'frontWingLeft') car.ext.damage.frontWingRight = 1;
      car.ext.pit.plan = null;
      car.ext.stayUntil = 99;
      if (car.snapT > last) slides++;
      last = car.snapT;
      return car.lap === 7 || car.path === 'pit';
    });
    return { slides, wide: race.events.filter((e) => e.type === 'mistake' && e.note === 'understeer').length };
  };
  expect(count(null)).toEqual({ slides: 0, wide: 0 });
  expect(count('rearWing').slides).toBeGreaterThan(3);
  expect(count('frontWingLeft')).toMatchObject({ slides: 0, wide: expect.any(Number) });
  expect(count('frontWingLeft').wide).toBeGreaterThan(0);
}, 60_000);

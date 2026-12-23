import { createRace, createRaceContext, initPhysics, Track, type BarrierInfo, type Race, type RaceContext } from 'race-manager-3d-engine';
import { beforeAll, expect, test } from 'vitest';
import { openWheel, type OpenWheelCar } from '../rules/openwheel';
import { onBarrier, onContact, takeHit } from '../rules/openwheel/contact';
import { breakPart, damagedSpeed, damagePace, repair, repairSeconds, wearDamage } from '../rules/openwheel/damage';
import { DAMAGE_PARTS, decodeDamage, encodeDamage, noDamage, type DamagePart } from '../shared/damage';
import { decodeFrame, encodeFrame } from '../shared/race';
import { trackDef } from '../shared/track';

let context: RaceContext;
beforeAll(async () => {
  await initPhysics();
  context = createRaceContext(new Track(trackDef('test-circuit')), openWheel);
}, 60_000);

function newRace(seed = 5): Race<OpenWheelCar> {
  const ratings = { pace: 75, racecraft: 75, aggression: 60, consistency: 75, starts: 75 };
  const entries = [0, 1].map((i) => ({ driver: { id: `d${i}`, team: 't', name: `D${i}`, code: `D${i}`, number: i, ratings }, calls: null }));
  return createRace(context, { seed, laps: 2, entries }, { frames: 'none' }) as Race<OpenWheelCar>;
}
const broken = (car: { ext: OpenWheelCar }) => DAMAGE_PARTS.filter((part) => car.ext.damage[part] > 0);

test('damage survives the trip to the viewer', () => {
  const damage = noDamage();
  DAMAGE_PARTS.forEach((part, i) => (damage[part] = ((i + 2) % 3) as 0 | 1 | 2));
  damage.tyreRR = 2;
  const stride = 16;
  const frame = new Float32Array(stride);
  frame[15] = encodeDamage(damage);
  const sent = JSON.parse(JSON.stringify(encodeFrame(frame, stride))) as number[];
  expect(decodeDamage(decodeFrame(sent, stride)[15]!)).toEqual(damage);
});

test.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])('what breaks depends on where the car is hit, whatever the luck (seed %i)', (seed) => {
  const after = (along: number, across: number, speed: number) => {
    const race = newRace(seed);
    takeHit(race, race.cars[0]!, along, across, speed);
    return broken(race.cars[0]!);
  };
  const except = (parts: DamagePart[], allowed: RegExp) => parts.filter((part) => !allowed.test(part));
  expect(after(2.5, -0.95, 10)).toContain('frontWingLeft');
  expect(except(after(2.5, -0.95, 10), /Left$|FL$/)).toEqual([]);
  expect(after(2.5, 0, 20)).toEqual(expect.arrayContaining(['frontWingLeft', 'frontWingRight']));
  expect(after(-2.5, 0.1, 20)).toContain('rearWing');
  expect(after(-1.6, 1, 14)).toContain('suspensionRR');
  expect(except(after(-1.6, 1, 14), /RR$/)).toEqual([]);
  expect(after(0, 1, 14)).toEqual([]);
  expect(after(2.5, 0, 2.5)).toEqual([]);
});

test('a hit is as hard as the speed before it, and both cars feel it at their own end', () => {
  const race = newRace();
  const [a, b] = race.cars as [(typeof race.cars)[0], (typeof race.cars)[0]];
  Object.assign(a, { x: 0, z: 0, yaw: 0, cvx: 0, cvz: 60, vx: 0, vz: 48 });
  Object.assign(b, { x: 0.2, z: 4.95, yaw: 0, cvx: 0, cvz: 40, vx: 0, vz: 52 });
  // The engine only sees them moving apart again.
  onContact(race, { hitter: b, victim: a, closing: -4, kind: 'front', punt: false, across: 0 });
  expect(race.events.find((e) => e.type === 'contact')).toMatchObject({ cars: [0, 1], value: 20, note: 'rear' });
  expect(broken(a)).toEqual(expect.arrayContaining(['frontWingLeft', 'frontWingRight']));
  expect(broken(b)).toContain('rearWing');
  expect(broken(b)).not.toContain('frontWingLeft');
});

test('a hard hit breaks a car on the barrier, and brushing it does nothing', () => {
  const race = newRace();
  const [a, b] = race.cars;
  onBarrier(race, a!, { speed: 24, along: 2.5, across: 1 } as BarrierInfo);
  expect(broken(a!)).toContain('frontWingRight');
  expect(broken(a!)).not.toContain('rearWing');
  expect(a!.state).toBe('spin');
  onBarrier(race, b!, { speed: 3, along: 2.5, across: 1 } as BarrierInfo);
  expect(broken(b!)).toEqual([]);
  expect(b!.state).toBe('drive');
});

test('damage costs speed, most of it in corners, until it is repaired', () => {
  const race = newRace();
  const car = race.cars[0]!;
  expect(damagedSpeed(car, 40, 88)).toBe(40);
  breakPart(race, car, 'frontWingLeft', 2);
  breakPart(race, car, 'rearWing', 2);
  expect(damagedSpeed(car, 40, 88) / 40).toBeLessThan(0.9);
  expect(damagedSpeed(car, 88, 88) / 88).toBeGreaterThan(0.99);
  expect(damagePace(car)).toBeLessThan(0.95);
  // The rear wing takes longer than the front wing, which is done at the same time.
  expect([repairSeconds(car, 0), repairSeconds(car, 1)]).toEqual([11, 15]);
  breakPart(race, car, 'tyreFL', 2);
  expect(car.puncture).toBe(true);
  repair(race, car, ['tyreFL']);
  expect(car.puncture).toBe(false);
  expect(broken(car)).toEqual(['frontWingLeft', 'rearWing']);
  repair(race, car);
  expect(broken(car)).toEqual([]);
  expect(damagePace(car)).toBe(1);
});

test('a slow puncture ends in a flat tyre, and without pits broken suspension ends the race', () => {
  const race = newRace();
  const car = race.cars[0]!;
  breakPart(race, car, 'tyreRL', 1);
  expect(car.puncture).toBe(false);
  for (let s = 0; s < 81; s++) wearDamage(race, 1);
  expect(car.puncture).toBe(true);
  expect(car.ext.damage.tyreRL).toBe(2);
  breakPart(race, car, 'suspensionFL', 2);
  expect(car.state).toBe('retired');
});

test('repairs take as long as they should', () => {
  const range = (part: DamagePart, level: 1 | 2) => {
    const race = newRace();
    breakPart(race, race.cars[0]!, part, level);
    return [repairSeconds(race.cars[0]!, 0), repairSeconds(race.cars[0]!, 1)] as const;
  };
  for (const level of [1, 2] as const) {
    for (const [part, least, most] of [['frontWingLeft', 5, 7], ['rearWing', 9, 15]] as const) {
      expect(range(part, level)[0]).toBeGreaterThanOrEqual(least);
      expect(range(part, level)[1]).toBeLessThanOrEqual(most);
    }
  }
  expect(range('tyreFL', 1)).toEqual([0, 0]);
});

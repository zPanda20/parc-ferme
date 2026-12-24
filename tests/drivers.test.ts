import { createRace, createRaceContext, initPhysics, step, Track, type Race, type RaceContext } from 'race-manager-3d-engine';
import { beforeAll, expect, test } from 'vitest';
import { PRESSURE, TRAIT } from '../config/drivers';
import { drivers } from '../data/teams.json';
import { openWheel, type OpenWheelCar } from '../rules/openwheel';
import { newDriver, ratingsOf, wearRate } from '../rules/openwheel/drivers';
import { gridPace } from '../server/src/race/setup';
import { averageSkills, MOST_TRAITS, paceOf, SKILLS, TRAITS, type Skills, type Trait } from '../shared/drivers';
import { trackDef } from '../shared/track';

let context: RaceContext;
beforeAll(async () => {
  await initPhysics();
  context = createRaceContext(new Track(trackDef('test-circuit')), openWheel);
}, 60_000);

type Kind = [skills?: Partial<Skills>, traits?: Trait[]];

function newRace(field: Kind[], seed = 5, laps = 3): Race<OpenWheelCar> {
  const entries = field.map(([skills, traits], i) => ({
    driver: { id: `d${i}`, team: `t${i}`, name: `D${i}`, code: `D${i}`, number: i, ratings: ratingsOf({ ...averageSkills(), ...skills }, traits) },
    calls: { start: 'medium', stops: [] },
  }));
  return createRace(context, { seed, laps, entries }, { frames: 'none' }) as Race<OpenWheelCar>;
}

test('every driver has skills from 1 to 20 and at most two traits, and each trait is used', () => {
  for (const { skills, traits } of drivers) {
    expect(Object.keys(skills)).toEqual([...SKILLS]);
    for (const value of Object.values(skills)) expect(Number.isInteger(value) && value >= 1 && value <= 20).toBe(true);
    expect(traits.length).toBeLessThanOrEqual(MOST_TRAITS);
    expect(new Set(traits).size).toBe(traits.length);
    for (const trait of traits) expect(TRAITS).toContain(trait);
  }
  expect(new Set(drivers.flatMap((d) => d.traits)).size).toBe(TRAITS.length);
});

test('skills and traits get through the engine unchanged, and an average driver is average there', () => {
  const skills = { cornering: 18, braking: 12, control: 14, smoothness: 11, consistency: 17, composure: 13, aggression: 9 };
  expect(newDriver(ratingsOf(skills, ['nervous', 'rainmaster']))).toMatchObject({ skills, traits: ['nervous', 'rainmaster'] });
  expect(ratingsOf(averageSkills())).toMatchObject({ pace: 75, racecraft: 75, consistency: 75, starts: 75, attack: 75, composure: 75, aggression: 60 });
});

/** Top speed, and how long the race took. */
function alone(...kind: Kind): { time: number; top: number } {
  const race = newRace([kind], 3);
  let top = 0;
  while (!race.finished) {
    step(race);
    top = Math.max(top, race.cars[0]!.v);
  }
  return { time: race.cars[0]!.finishTime, top };
}

test('each skill for pace makes a driver quicker, but not on a straight', () => {
  const average = alone();
  for (const skill of ['cornering', 'braking', 'control', 'smoothness'] as const) {
    const [poor, good] = [alone({ [skill]: 8 }), alone({ [skill]: 20 })];
    expect(good.time, skill).toBeLessThan(average.time);
    expect(poor.time, skill).toBeGreaterThan(average.time);
    expect(good.top).toBeLessThanOrEqual(openWheel.vehicle.maxSpeed);
  }
});

test('smooth drivers and tyre whisperers save their tyres', () => {
  const worn = (...kind: Kind) => {
    const race = newRace([kind], 3);
    while (!race.finished) step(race);
    return race.cars[0]!.ext.tyre.wear;
  };
  const usual = worn();
  expect(worn({ smoothness: 20 }) / usual).toBeCloseTo(wearRate({ smoothness: 20 }, []), 2);
  expect(worn({}, ['tyre-whisperer']) / usual).toBeCloseTo(TRAIT['tyre-whisperer'].wear, 2);
});

test('drivers without composure make mistakes with a car close behind, and nobody does alone', () => {
  const rattled = (...kind: Kind) => {
    let count = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
      const race = newRace(Array<Kind>(12).fill(kind), seed);
      while (!race.finished) count += step(race).events.filter((e) => e.note === 'under pressure').length;
    }
    return count;
  };
  // Such mistakes are rare. Far more of them here, so that luck doesn't decide the comparison.
  const { chance } = PRESSURE;
  PRESSURE.chance = chance * 15;
  const [calm, average, shaky] = [rattled({ composure: 20 }), rattled(), rattled({ composure: 6 })];
  PRESSURE.chance = chance;
  expect(1 + PRESSURE.perComposure * (15 - 20)).toBe(0);
  expect(calm).toBe(0);
  expect(average).toBeGreaterThan(10);
  expect(shaky).toBeGreaterThan(average * 1.3);
  const race = newRace([[{ composure: 1 }]], 1, 5);
  const notes: (string | undefined)[] = [];
  while (!race.finished) notes.push(...step(race).events.map((e) => e.note));
  expect(notes).not.toContain('under pressure');
});

test('cautious drivers leave more room, and overtake artists attack more', () => {
  const [plain, cautious, artist] = newRace([[], [{}, ['cautious']], [{}, ['overtake-artist']]]).cars;
  expect(cautious!.style).toBe('clean');
  expect(cautious!.aggr).toBeLessThan(plain!.aggr);
  expect(artist!.aggr).toBeGreaterThan(plain!.aggr);
});

test('hotlappers start further forward, and bottlejobs further back', () => {
  const at = (traits: Trait[]) => gridPace({ skills: averageSkills(), traits });
  expect(at([])).toBe(5 * paceOf(averageSkills()));
  expect(at(['hotlapper'])).toBeGreaterThan(at([]));
  expect(at(['bottlejob'])).toBeLessThan(at([]));
});

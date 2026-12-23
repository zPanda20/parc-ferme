import { createRace, createRaceContext, initPhysics, step, Track, type Command, type RaceContext, type RaceEvent } from 'race-manager-3d-engine';
import { beforeAll, expect, test } from 'vitest';
import { openWheel, type OpenWheelCar, type OpenWheelRace } from '../rules/openwheel';
import { breakPart } from '../rules/openwheel/damage';
import { missedStop, NO_STOP_PENALTY, PIT_LIMIT } from '../rules/openwheel/pits';
import { cornerSpeed, TYRES } from '../rules/openwheel/tyres';
import { parseClientMessage } from '../shared/parse';
import { COMPOUNDS, decodePlan, DRY_COMPOUNDS, encodePlan, LAPS_WITHOUT_STOP } from '../shared/race';
import { trackDef } from '../shared/track';

let street: RaceContext;
let noPits: RaceContext;
beforeAll(async () => {
  await initPhysics();
  street = createRaceContext(new Track(trackDef('norisring')), openWheel);
  noPits = createRaceContext(new Track(trackDef('test-circuit')), openWheel);
}, 120_000);

function newRace(laps: number, cars = 8, context = street, seed = 5) {
  const entries = Array.from({ length: cars }, (_, i) => ({
    driver: {
      id: `d${i}`,
      team: `t${Math.floor(i / 2)}`,
      name: `D${i}`,
      code: `D${i}`,
      number: i,
      ratings: { pace: 80 - i, racecraft: 75, aggression: 60, consistency: 75, starts: 75 },
    },
    calls: null,
  }));
  return createRace<OpenWheelCar, OpenWheelRace>(context, { seed, laps, entries }, { frames: 'none' });
}
type TestRace = ReturnType<typeof newRace>;

/** Steps the race until it ends or `until` says so. `each` runs after every tick. */
function run(race: TestRace, until: () => boolean = () => false, commands: Command[] = []): RaceEvent[] {
  const events: RaceEvent[] = [];
  while (!race.finished && !until()) events.push(...step(race, commands.splice(0)).events);
  return events;
}

test('from 12 laps every car stops for new tyres, at its own box and within the speed limit', () => {
  const race = newRace(LAPS_WITHOUT_STOP + 1);
  let fastest = 0;
  const stoppedAt = new Map<number, number>();
  const events = run(race, () => {
    const pits = race.state.pits!;
    for (const car of race.cars) {
      if (car.path !== 'pit') continue;
      if (car.s > pits.from + 5 && car.s < pits.to - 5) fastest = Math.max(fastest, car.v);
      if (car.ext.pit.work) stoppedAt.set(car.idx, car.s);
    }
    return false;
  });
  const { boxes } = race.state.pits!;
  for (const car of race.cars) {
    if (!car.finished) continue;
    expect(car.ext.pit.stops).toBeGreaterThanOrEqual(1);
    expect(car.penalty).toBeLessThan(NO_STOP_PENALTY);
    expect(Math.abs(stoppedAt.get(car.idx)! - boxes[car.entry.driver.team]!)).toBeLessThan(1);
  }
  expect(race.cars.filter((c) => c.finished).length).toBeGreaterThan(5);
  expect(fastest).toBeLessThan(PIT_LIMIT + 1);
  expect(events.filter((e) => e.type === 'pit-stop').every((e) => DRY_COMPOUNDS.some((c) => c === e.note))).toBe(true);
}, 60_000);

test('the stop is required from 12 laps, and only where there is a pit lane', () => {
  expect(newRace(LAPS_WITHOUT_STOP).state.pits!.required).toBe(0);
  const race = newRace(LAPS_WITHOUT_STOP + 1);
  expect(race.state.pits!.required).toBe(1);
  expect(newRace(LAPS_WITHOUT_STOP + 1, 2, noPits).state.pits).toBeNull();
  const [lazy, good] = [race.cars[0]!, race.cars[1]!];
  good.ext.pit.stops = 1;
  missedStop(race, lazy);
  missedStop(race, good);
  expect([lazy.penalty - good.penalty]).toEqual([NO_STOP_PENALTY]);
});

test('a player calls a car in for the tyres they want', () => {
  const race = newRace(6, 4);
  run(race, () => race.cars[2]!.lap === 1 && race.cars[2]!.s > 300);
  expect(step(race, [{ car: 2, type: 'pit', value: 'hard' }]).rejected).toEqual([]);
  expect(decodePlan(openWheel.channelValues!(race, race.cars[2]!)[5]!)).toEqual({ lap: 1, tyre: 'hard', called: true });
  const events = run(race, () => race.cars[2]!.ext.pit.stops === 1);
  expect(events.find((e) => e.type === 'pit-stop' && e.cars[0] === 2)?.note).toBe('hard');
  expect(race.cars[2]!.lap).toBeLessThanOrEqual(2);
  expect(race.cars[2]!.ext.tyre.compound).toBe('hard');
}, 60_000);

test('a stop can be called off, and a silly call is turned down', () => {
  const race = newRace(6, 4);
  const car = race.cars[1]!;
  run(race, () => car.lap === 2);
  const ask = (value: string, context = race) => step(context, [{ car: 1, type: 'pit', value }]).rejected.map((r) => r.reason);
  expect(ask('ultrasoft')).toEqual(['no such tyres']);
  expect(ask('soft')).toEqual([]);
  expect(ask('stay')).toEqual([]);
  run(race, () => car.lap === 3);
  expect(car.ext.pit.stops).toBe(0);
  run(race, () => car.lap === 6 && car.path === 'main');
  expect(ask('soft')).toEqual(['too late to stop']);
  expect(ask('soft', newRace(3, 2, noPits))).toEqual(['no pit lane here']);
}, 60_000);

test('a stop repairs the car', () => {
  const race = newRace(6, 4);
  const car = race.cars[0]!;
  run(race, () => car.lap === 1 && car.s > 300);
  breakPart(race, car, 'frontWingLeft', 2);
  breakPart(race, car, 'tyreFL', 2);
  expect(car.puncture).toBe(true);
  // Nobody has to call it in.
  run(race, () => car.ext.pit.stops === 1 || car.lap === 4);
  expect(car.ext.pit.stops).toBe(1);
  expect(car.puncture).toBe(false);
  expect(car.ext.damage).toMatchObject({ frontWingLeft: 0, tyreFL: 0 });
}, 60_000);

const boxOfTeam = (race: TestRace, c: TestRace['cars'][number]) => race.state.pits!.boxes[c.entry.driver.team]!;
test('a car that breaks down in the pit lane does not hold up the others for good', () => {
  const race = newRace(LAPS_WITHOUT_STOP + 1);
  // It rolls to a stop just short of a car standing in its box, which used to wait for it to come past.
  run(race, () => {
    const waiting = race.cars.find((c) => c.path === 'pit' && c.ext.pit.work);
    const coming = race.cars.find((c) => c.path === 'pit' && c.v > 10 && c.ext.pit.work === null && waiting && c.s < waiting.s - 50 && c.s > waiting.s - 55 && boxOfTeam(race, c) > waiting.s + 5);
    if (!coming) return false;
    race.fail(coming, 'retired');
    return true;
  });
  expect(race.cars.filter((c) => c.state === 'retired')).toHaveLength(1);
  const from = race.t;
  run(race, () => race.t > from + 60 && !race.cars.some((c) => c.path === 'pit' && c.ext.pit.work && c.ext.pit.work > 0));
  expect(race.t - from).toBeLessThan(120);
}, 60_000);

test('softer tyres are quicker when new and slower in the end', () => {
  const worn = (laps: number) => DRY_COMPOUNDS.map((c) => cornerSpeed(c, laps / TYRES[c].life));
  const [soft, medium, hard] = worn(0);
  expect(soft).toBeGreaterThan(medium!);
  expect(medium).toBeGreaterThan(hard!);
  const [oldSoft, oldMedium, oldHard] = worn(16);
  expect(oldSoft).toBeLessThan(oldMedium!);
  expect(oldMedium).toBeLessThan(oldHard!);
});

test('the plan survives the trip to the viewer', () => {
  for (const plan of [null, { lap: 1, tyre: 'soft', called: true }, { lap: 20, tyre: 'wet', called: false }] as const)
    expect(decodePlan(encodePlan(plan))).toEqual(plan);
});

test('the server lets the pit calls through, and nothing else', () => {
  const call = (value?: unknown) => ({ type: 'command', ref: 1, car: 3, command: { type: 'pit', value } });
  for (const value of [...COMPOUNDS, 'stay']) expect(parseClientMessage(JSON.stringify(call(value)))).toEqual(call(value));
  for (const value of ['ultrasoft', 1, undefined]) expect(parseClientMessage(JSON.stringify(call(value)))).toBeNull();
});

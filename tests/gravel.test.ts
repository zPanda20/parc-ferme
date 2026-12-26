import { barriersOf, createRace, createRaceContext, initPhysics, step, Track } from 'race-manager-3d-engine';
import { beforeAll, expect, test } from 'vitest';
import { openWheel, type OpenWheelCar, type OpenWheelRace } from '../rules/openwheel';
import { GRAVEL, gravelBeside, inGravel } from '../rules/openwheel/gravel';
import { apronBeside, roomBeside } from '../rules/openwheel/runoff';
import { trackDef, TRACKS } from '../shared/track';

const imola = new Track(trackDef('imola'));

test('Imola has its gravel traps, outside the corners and never on the road', () => {
  // Tamburello, Villeneuve, Tosa, Piratella, Acque Minerali, the way out of the Variante Alta and both Rivazzas.
  for (const [s, side] of [[1060, 1], [1616, 1], [1902, 1], [2560, 1], [3054, -1], [3652, 1], [4378, 1], [4500, 1]] as const) {
    const [from, to] = gravelBeside(imola, s, side)!;
    expect(from).toBeGreaterThan(1.4); // behind the kerb
    expect(from).toBeLessThan(8);
    expect(to - from).toBeGreaterThan(3);
  }
  expect(gravelBeside(imola, 2200, 1)).toBeNull();
});

test('Dijon has its measured road, traps, tarmac and barriers', () => {
  const dijon = new Track(trackDef('dijon'));
  const { main } = dijon.paths;
  expect(main.halfAt(3600) * 2).toBeCloseTo(12, 0);
  expect(main.halfAt(2700) * 2).toBeCloseTo(8.8, 0);
  // Villeroy, the way into La Bretelle, the Parabolique, the double left and Pouas.
  for (const [s, side] of [[590, -1], [1100, -1], [1250, 1], [1620, -1], [2130, 1], [2800, -1]] as const) {
    const [from, to] = gravelBeside(dijon, s, side)!;
    expect(from).toBeCloseTo(apronBeside(dijon, s, side), 0);
    expect(to).toBeCloseTo(roomBeside(dijon, s, side), 0);
    expect(to - from).toBeGreaterThan(8);
  }
  // Tarmac all the way to the barrier inside the Sablières.
  expect(gravelBeside(dijon, 900, 1)).toBeNull();
  expect(apronBeside(dijon, 900, 1)).toBeGreaterThan(14);
  // The pit lane that leaves the road at Pouas doesn't push the barrier across it in.
  const { left } = barriersOf(dijon, openWheel.runoff!.width);
  expect(left[main.indexAt(2930)]! - main.halfAt(2930)).toBeGreaterThan(35);
});

test('a trap that runs over the start line is there on both sides of it', () => {
  for (const s of [4880, 5]) expect(gravelBeside(imola, s, -1)).not.toBeNull();
});

test('every trap in a circuit file starts before its barrier', () => {
  for (const def of TRACKS) {
    const gravel = def.data?.gravel as Record<'left' | 'right', [number, number, number][][]> | undefined;
    if (!gravel) continue;
    const track = new Track(def);
    const { main } = track.paths;
    const barriers = barriersOf(track, openWheel.runoff!.width);
    for (const side of ['left', 'right'] as const)
      for (const trap of gravel[side]) {
        for (const [, from, to] of trap) expect(to).toBeGreaterThan(from);
        expect(trap.some(([s, from]) => main.halfAt(s) + from < barriers[side][main.indexAt(s)]!), `${def.id} ${side} ${trap[0]![0]}`).toBe(true);
      }
  }
});

beforeAll(initPhysics);

/** Sends a lone car off the road beside the trap at Rivazza, driving or spinning, and says how slow it got and when it was back. */
function offAtRivazza(def: ReturnType<typeof trackDef>, spin: boolean) {
  const context = createRaceContext(new Track(def), openWheel);
  const ratings = { pace: 75, racecraft: 75, aggression: 60, consistency: 100, starts: 75 };
  const entries = [{ driver: { id: 'a', team: 't', name: 'A', code: 'A', number: 1, ratings }, calls: null }];
  const race = createRace<OpenWheelCar, OpenWheelRace>(context, { seed: 3, laps: 2, entries }, { frames: 'none' });
  const car = race.cars[0]!;
  while (car.s < 4340 || car.s > 4400) step(race, []);
  const t = race.t;
  if (spin) race.startSpin(car, 3);
  else race.runWide(car, 1, 7, 0.1);
  let [slowest, inside, still] = [Infinity, 0, 0];
  while (race.t < t + 30 && !race.finished) {
    step(race, []);
    if (inGravel(race.track, car)) inside++;
    if (car.state === 'drive') slowest = Math.min(slowest, car.v);
    if (!still && car.state === 'recover') still = race.t - t;
  }
  return { slowest, inside, finished: car.s, state: car.state, off: car.off, still };
}

test('gravel slows a car down more than grass, and it gets out again', () => {
  const def = trackDef('imola');
  const { gravel: _, ...data } = def.data!;
  const [trap, grass] = [offAtRivazza(def, false), offAtRivazza({ ...def, data }, false)];
  expect(trap.inside).toBeGreaterThan(10);
  expect(grass.inside).toBe(0);
  expect(trap.slowest).toBeLessThan(grass.slowest - 2);
  expect(trap.slowest).toBeGreaterThanOrEqual(GRAVEL.crawl - 0.5);
  expect(trap.off).toBe(0);
  expect(trap.state).toBe('drive');
});

test('Brno has deep traps outside its corners, behind the painted strips and in front of the barriers', () => {
  const brno = new Track(trackDef('brno'));
  // Turns 1, 3, 5, 8, 10, 13 and 14.
  for (const [s, side] of [[560, -1], [1480, 1], [2250, -1], [2980, 1], [3780, -1], [4900, 1], [5130, -1]] as const) {
    const [from, to] = gravelBeside(brno, s, side)!;
    expect(from).toBeGreaterThan(1.4);
    expect(to).toBeGreaterThan(18);
    expect(roomBeside(brno, s, side)).toBeGreaterThan(18);
  }
});

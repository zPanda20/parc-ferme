import { createRace, createRaceContext, initPhysics, step, Track, type RaceContext, type RaceEvent } from 'race-manager-3d-engine';
import { beforeAll, describe, expect, test } from 'vitest';
import { forecastText } from '../client/src/race/weatherText';
import { openWheel, type OpenWheelCar, type OpenWheelRace } from '../rules/openwheel';
import { TYRES, waterGrip, waterWear } from '../rules/openwheel/tyres';
import type { WeatherSetup } from '../rules/openwheel/weather';
import { racingField } from '../server/src/db/roomStore';
import { newSeason } from '../server/src/offline/offlineGame';
import { newRaceSetup, publicSetup } from '../server/src/race/setup';
import { forecastBefore, newWeather } from '../server/src/race/weather';
import { parseClientMessage } from '../shared/parse';
import { COMPOUNDS, type Compound } from '../shared/race';
import type { Strategy } from '../shared/strategy';
import { trackDef } from '../shared/track';
import { RaceWeather, rainAtShare, WEATHERS, type WeatherPlan, type WeatherReport } from '../shared/weather';

/** Dry, then pouring from 30% to the end. */
const STORM: WeatherPlan = { rain: [[0, 0], [0.3, 0], [0.33, 0.9], [1, 0.9]], water: 0, drift: 0.2 };
/** Soaked, and the rain stops soon. */
const CLEARING: WeatherPlan = { rain: [[0, 0.8], [0.15, 0.8], [0.2, 0]], water: 0.8, drift: 0 };

describe('the weather', () => {
  test('is what the host asked for', () => {
    for (let seed = 1; seed <= 200; seed++) {
      expect(newWeather('dry', seed)).toBeNull();
      const wet = newWeather('wet', seed)!;
      for (let share = 0; share <= 1; share += 0.05) expect(rainAtShare(wet, share)).toBeGreaterThan(0.3);
      const showers = newWeather('showers', seed)!;
      const rain = Array.from({ length: 51 }, (_, i) => rainAtShare(showers, i / 50));
      expect(Math.max(...rain)).toBeGreaterThan(0.2);
      expect(Math.min(...rain)).toBe(0);
      expect(showers.rain.every(([at], i) => i === 0 || at > showers.rain[i - 1]![0])).toBe(true);
    }
    const dry = Array.from({ length: 400 }, (_, i) => newWeather('any', i)).filter((w) => !w).length;
    expect(dry).toBeGreaterThan(160);
    expect(dry).toBeLessThan(280);
  });

  test('wets the road quickly and dries it slowly', () => {
    const weather = new RaceWeather({ rain: [[0, 0], [0.1, 0], [0.1001, 1], [0.5, 1], [0.5001, 0]], water: 0, drift: 0 }, 10, 100);
    expect(weather.waterAt(99)).toBe(0);
    expect(weather.waterAt(150)).toBeGreaterThan(0.5);
    expect(weather.waterAt(500)).toBeGreaterThan(0.95);
    expect(weather.waterAt(560)).toBeGreaterThan(0.6);
    expect(weather.waterAt(750)).toBe(0);
  });

  test('is forecast roughly from afar and exactly from nearby', () => {
    const weather = new RaceWeather(STORM, 20, 100);
    const starts = (now: number, from: number) => weather.forecast(now, from).find((f) => f.rain > 0)!.lap;
    expect(starts(0, 1)).toBeLessThan(7);
    expect(starts(500, 6)).toBe(7);
    expect(weather.forecast(1950, 20)).toHaveLength(1);
    expect(forecastText(0, weather.forecast(500, 6))).toBe('Rain expected around lap 7');
  });

  test('stays secret: players get the forecast only', () => {
    const setup = newRaceSetup(racingField(newSeason()), 'monza', 10, 1, undefined, STORM);
    expect(setup.weather).toEqual(STORM);
    expect(publicSetup(setup)).not.toHaveProperty('weather');
    expect(forecastBefore(STORM, 'monza', 10)).toHaveLength(10);
    expect(forecastBefore(null, 'monza', 3)).toEqual([1, 2, 3].map((lap) => ({ lap, rain: 0, water: 0 })));
  });

  test('can only be chosen from the list', () => {
    for (const weather of WEATHERS) expect(parseClientMessage(JSON.stringify({ type: 'pickWeather', weather }))).toEqual({ type: 'pickWeather', weather });
    expect(parseClientMessage('{"type":"pickWeather","weather":"snow"}')).toBeNull();
  });
});

test('each kind of tyre has its own amount of water', () => {
  const best = (water: number) => COMPOUNDS.reduce((a, b) => (waterGrip(b, water) * TYRES[b].grip > waterGrip(a, water) * TYRES[a].grip ? b : a));
  expect([0, 0.05, 0.3, 0.5, 0.75, 1].map(best)).toEqual(['soft', 'soft', 'intermediate', 'intermediate', 'wet', 'wet']);
  for (const tyre of COMPOUNDS) for (let w = 0; w < 1; w += 0.1) expect(waterGrip(tyre, w + 0.1)).toBeLessThanOrEqual(waterGrip(tyre, w));
  expect(waterWear('wet', 0)).toBeGreaterThan(waterWear('intermediate', 0));
  expect(waterWear('soft', 0)).toBe(1);
  expect(waterWear('intermediate', 0.5)).toBe(1);
});

describe('a race in the rain', () => {
  let street: RaceContext;
  beforeAll(async () => {
    await initPhysics();
    street = createRaceContext(new Track(trackDef('norisring')), openWheel);
  }, 120_000);

  function newRace(weatherPlan: WeatherPlan | null, laps: number, strategy: Strategy | null = null, cars = 8) {
    const entries = Array.from({ length: cars }, (_, i) => ({
      driver: {
        id: `d${i}`,
        team: `t${i}`,
        name: `D${i}`,
        code: `D${i}`,
        number: i,
        ratings: { pace: 80 - i, racecraft: 75, aggression: 60, consistency: 75, starts: 75 },
      },
      calls: i === 0 ? strategy : null,
    }));
    const setup: WeatherSetup = { seed: 5, laps, entries, weatherPlan };
    return createRace<OpenWheelCar, OpenWheelRace>(street, setup, { frames: 'none' });
  }
  function run(race: ReturnType<typeof newRace>, until: () => boolean = () => false): RaceEvent[] {
    const events: RaceEvent[] = [];
    while (!race.finished && !until()) events.push(...step(race, []).events);
    return events;
  }
  const onTyres = (race: ReturnType<typeof newRace>) => race.cars.filter((c) => c.finished).map((c): Compound => c.ext.tyre.compound);

  test('crews come in for wets when it pours, and everyone hears of it', () => {
    const race = newRace(STORM, 10);
    const events = run(race);
    const tyres = onTyres(race);
    expect(tyres.length).toBeGreaterThan(4);
    expect(tyres.filter((t) => t === 'wet').length).toBeGreaterThan(tyres.length / 2);
    expect(tyres.every((t) => t === 'wet' || t === 'intermediate')).toBe(true);
    const reports = events.filter((e) => e.type === 'weather').map((e) => JSON.parse(e.note!) as WeatherReport);
    expect(reports[0]).toMatchObject({ rain: 0, water: 0 });
    expect(Math.max(...reports.map((r) => r.water))).toBeGreaterThan(0.8);
  }, 60_000);

  test('crews start on wet tyres and go to slicks once the road is dry', () => {
    const race = newRace(CLEARING, 14);
    expect(race.cars.every((c) => !['soft', 'medium', 'hard'].includes(c.ext.tyre.compound))).toBe(true);
    run(race);
    expect(onTyres(race).every((t) => ['soft', 'medium', 'hard'].includes(t))).toBe(true);
  }, 60_000);

  test('a player who planned for a dry race is not left out on slicks', () => {
    const race = newRace(STORM, 10, { start: 'medium', stops: [] });
    const car = race.cars[0]!;
    run(race, () => car.ext.pit.stops > 0 || car.lap === 10);
    expect(car.ext.pit.stops).toBe(1);
    expect(car.ext.pit.later).toBeNull();
    expect(['intermediate', 'wet']).toContain(car.ext.tyre.compound);
  }, 60_000);

  test('a player who says to stay out is left alone for a while', () => {
    // On its own: a car that gets a flat tyre comes in whatever its player said.
    const race = newRace(STORM, 14, { start: 'medium', stops: [{ lap: 6, tyre: 'hard' }] }, 1);
    const car = race.cars[0]!;
    run(race, () => (car.ext.pit.plan?.lap ?? 99) <= car.lap && car.path === 'main' && car.lap > 1);
    const { lap } = car;
    expect(step(race, [{ car: 0, type: 'pit', value: 'stay' }]).rejected).toEqual([]);
    run(race, () => car.lap === lap + 2);
    expect(car.ext.pit.stops).toBe(0);
  }, 60_000);

  test('laps take longer, and a dry race is said to be dry once', () => {
    const first = (plan: WeatherPlan | null) => {
      const race = newRace(plan, 2);
      const events = run(race);
      return { time: events.find((e) => e.type === 'finish')!.t, reports: events.filter((e) => e.type === 'weather') };
    };
    const [dry, wet] = [first(null), first({ rain: [[0, 1]], water: 1, drift: 0 })];
    expect(wet.time / dry.time).toBeGreaterThan(1.1);
    expect(wet.time / dry.time).toBeLessThan(1.4);
    expect(dry.reports).toHaveLength(1);
  }, 60_000);
});

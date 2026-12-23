/**
 * The weather of a race: when it rains and how hard, how wet that makes the road, and what the
 * forecast says. The simulation works from the plan. Players only ever get the forecast.
 *
 * Runs in the simulation, so nothing here may differ between computers: plain arithmetic only.
 */

/** What the host asks for. `any` leaves it to chance. */
export const WEATHERS = ['any', 'dry', 'showers', 'wet'] as const;
export type Weather = (typeof WEATHERS)[number];

/** How the rain changes over a race, as plain data. null instead of a plan: dry all the way. */
export interface WeatherPlan {
  /** How hard it rains (0 none, 1 pouring) at moments of the race (0 the start, 1 the end), in order. In between it changes evenly. */
  rain: [share: number, amount: number][];
  /** Water on the road at the start, 0 to 1. */
  water: number;
  /** How wrong the forecast is: 0.2 has everything coming a fifth sooner than it will. It gets the near future right. */
  drift: number;
}

/** Of races with any weather: how many are dry, and how many of the others have showers. */
const DRY_SHARE = 0.55;
const SHOWERS_SHARE = 0.65;
const MAX_DRIFT = 0.25;

/** Seconds a road takes to get nearly as wet as the rain makes it, and to dry from soaked. */
const SOAK = 50;
const DRY_OUT = 200;

/** More water than this and slicks are the wrong tyres; more than the second, and so are intermediates. For words and pictures. */
export const DAMP = 0.12;
export const SOAKED = 0.6;

const mix = (a: number, b: number, f: number) => a + (b - a) * f;

/** Draws a race's weather. */
export function drawWeather(weather: Weather, rng: () => number): WeatherPlan | null {
  const kind = weather !== 'any' ? weather : rng() < DRY_SHARE ? 'dry' : rng() < SHOWERS_SHARE ? 'showers' : 'wet';
  if (kind === 'dry') return null;
  const drift = mix(-MAX_DRIFT, MAX_DRIFT, rng());
  if (kind === 'wet') {
    // It never stops, but it eases and gets worse.
    const rain: WeatherPlan['rain'] = [[0, mix(0.5, 1, rng())]];
    for (let at = mix(0.15, 0.35, rng()); at < 1; at += mix(0.2, 0.4, rng())) rain.push([at, mix(0.35, 1, rng())]);
    return { rain, water: rain[0]![1], drift };
  }
  // One in three starts on a wet road, with the rain about to stop.
  if (rng() < 1 / 3) {
    const [amount, stops] = [mix(0.4, 0.9, rng()), mix(0.05, 0.3, rng())];
    return { rain: [[0, amount], [stops, amount * 0.6], [stops + 0.06, 0]], water: amount, drift };
  }
  const rain: WeatherPlan['rain'] = [[0, 0]];
  let from = mix(0.1, 0.55, rng());
  do {
    const [amount, lasts] = [mix(0.3, 1, rng()), mix(0.12, 0.35, rng())];
    rain.push([from, 0], [from + 0.04, amount], [from + 0.04 + lasts, amount * mix(0.5, 1, rng())], [from + 0.1 + lasts, 0]);
    from += 0.1 + lasts + mix(0.15, 0.4, rng());
  } while (from < 0.8 && rng() < 0.5);
  return { rain, water: 0, drift };
}

/** How hard it rains at this share of the race. */
export function rainAtShare({ rain }: WeatherPlan, share: number): number {
  const next = rain.findIndex(([at]) => at > share);
  if (next === 0) return rain[0]![1];
  if (next < 0) return rain.at(-1)![1];
  const [[a, from], [b, to]] = [rain[next - 1]!, rain[next]!];
  return mix(from, to, (share - a) / (b - a));
}

/** What the forecast at `now` says about the rain at `share`. */
const forecastRain = (plan: WeatherPlan, now: number, share: number): number =>
  rainAtShare(plan, now + Math.max(0, share - now) * (1 + plan.drift));

const round = (v: number) => Math.round(v * 100) / 100;

/** The road gets as wet as it rains, and dries more slowly. */
function soak(water: number, rain: number, seconds: number): number {
  if (rain > water) return water + (rain - water) * Math.min(1, seconds / SOAK);
  return Math.max(rain, water - seconds / DRY_OUT);
}

export const DRY: WeatherPlan = { rain: [[0, 0]], water: 0, drift: 0 };

/** A plan at work in one race. Times are in seconds from the start of the simulation. */
export class RaceWeather {
  /** Water on the road at each second, as far as anyone has asked. */
  private readonly water: number[];

  constructor(
    readonly plan: WeatherPlan,
    private readonly laps: number,
    private readonly lapSeconds: number,
    private readonly raceSeconds = laps * lapSeconds,
  ) {
    this.water = [plan.water];
  }

  rainAt(t: number): number {
    return rainAtShare(this.plan, t / this.raceSeconds);
  }

  waterAt(t: number): number {
    const second = Math.floor(Math.max(0, t));
    const { water } = this;
    while (water.length <= second) water.push(soak(water.at(-1)!, this.rainAt(water.length), 1));
    return water[second]!;
  }

  /** How wet the forecast at `now` expects the road to be, on average, in each of the coming `laps` laps. */
  forecastWater(now: number, laps: number): number[] {
    const steps = 6;
    const step = this.lapSeconds / steps;
    let water = this.waterAt(now);
    return Array.from({ length: laps }, (_, lap) => {
      let sum = 0;
      for (let i = 1; i <= steps; i++) {
        water = soak(water, forecastRain(this.plan, now / this.raceSeconds, (now + (lap * steps + i) * step) / this.raceSeconds), step);
        sum += water;
      }
      return sum / steps;
    });
  }

  /** What the forecast at `now`, in lap `from`, says about that lap and the others to come. */
  forecast(now: number, from: number): ForecastLap[] {
    const left = Math.max(0, this.laps - from + 1);
    return this.forecastWater(now, left).map((water, i) => ({
      lap: from + i,
      rain: round(forecastRain(this.plan, now / this.raceSeconds, (now + (i + 0.5) * this.lapSeconds) / this.raceSeconds)),
      water: round(water),
    }));
  }

  /** What everyone may know at `now`, with the leader in this lap. */
  report(now: number, lap: number): WeatherReport {
    return { rain: round(this.rainAt(now)), water: round(this.waterAt(now)), forecast: this.forecast(now, lap) };
  }
}

/** One lap of a forecast: how hard it will rain and how wet the road will be, from 0 to 1. */
export interface ForecastLap {
  lap: number;
  rain: number;
  water: number;
}

/** The `note` of a 'weather' event, as JSON: the weather now, and the forecast from this lap on. */
export interface WeatherReport {
  rain: number;
  water: number;
  forecast: ForecastLap[];
}

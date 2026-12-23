/** The weather in words. */
import type { ForecastLap, Weather, WeatherReport } from '../../../shared/weather';

export const WEATHER_NAMES: Record<Weather, string> = {
  any: 'Any weather',
  dry: 'Dry',
  showers: 'Showers',
  wet: 'Rain all race',
};

/** Less rain than this is none. */
const SOME = 0.03;

export const rainText = (rain: number) => (rain < SOME ? 'No rain' : rain < 0.4 ? 'Light rain' : rain < 0.75 ? 'Rain' : 'Heavy rain');
export const roadText = (water: number) => (water < 0.03 ? 'dry road' : water < 0.3 ? 'damp road' : water < 0.6 ? 'wet road' : 'soaked road');

export const weatherNow = ({ rain, water }: WeatherReport): string => `${rainText(rain)}, ${roadText(water)}`;

/** When it changes next, by the forecast. `rain`: how hard it rains now. */
export function forecastText(rain: number, forecast: readonly ForecastLap[]): string {
  if (rain < SOME) {
    const next = forecast.find((f) => f.rain >= SOME);
    return next ? `Rain expected around lap ${next.lap}` : 'No rain expected';
  }
  const dry = forecast.find((f) => f.rain < SOME);
  return dry ? `Rain should stop around lap ${dry.lap}` : 'Rain to the end';
}

/** Before the start. */
export function forecastBefore(forecast: readonly ForecastLap[]): string {
  const first = forecast[0];
  if (!first || first.rain < SOME) return `${first && first.water >= SOME ? 'A wet road at the start. ' : ''}${forecastText(0, forecast)}`;
  return `${rainText(first.rain)} at the start. ${forecastText(first.rain, forecast)}`;
}

/** Is there any use for wet tyres, now or as far as anyone can tell? */
export const wetAhead = ({ rain, water, forecast }: WeatherReport): boolean =>
  rain > 0 || water > 0 || forecast.some((f) => f.rain > 0 || f.water > 0);

/** What to tell when the weather goes from one report to the next, if anything. */
export function weatherNews(before: WeatherReport | null, now: WeatherReport): string | null {
  if (!before) return now.rain >= SOME ? `The race starts in the ${now.rain < 0.4 ? 'light rain' : 'rain'}` : now.water >= SOME ? 'The race starts on a wet road' : null;
  if (before.rain < SOME && now.rain >= SOME) return 'It starts to rain';
  if (before.rain >= SOME && now.rain < SOME) return 'The rain stops';
  if (before.rain < 0.75 && now.rain >= 0.75) return 'It is pouring now';
  if (before.water >= SOME && now.water < SOME) return 'The road is dry again';
  return null;
}

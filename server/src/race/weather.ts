/** The weather and the forecast of the next race. The offline game's page uses this too, so nothing of the database in here. */
import { Track } from 'race-manager-3d-engine';
import { lapSecondsOf } from '../../../rules/openwheel/weather';
import { createRng } from '../../../shared/rng';
import { trackDef } from '../../../shared/track';
import { DRY, drawWeather, RaceWeather, type ForecastLap, type Weather, type WeatherPlan } from '../../../shared/weather';

/** From the web's own `crypto`, which Node has too: the offline game makes its races in the browser. */
export const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]!;

export const newWeather = (weather: Weather, seed = randomSeed()): WeatherPlan | null => drawWeather(weather, createRng(seed));

const lapSeconds = new Map<string, number>();
/** What the forecast says before the start of a race, lap by lap. */
export function forecastBefore(plan: WeatherPlan | null, trackId: string, laps: number): ForecastLap[] {
  let seconds = lapSeconds.get(trackId);
  if (seconds === undefined) lapSeconds.set(trackId, (seconds = lapSecondsOf(new Track(trackDef(trackId)))));
  return new RaceWeather(plan ?? DRY, laps, seconds).forecast(0, 1);
}

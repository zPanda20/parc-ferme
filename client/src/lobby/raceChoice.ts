/** The fields for choosing a race: on the home screen and in the lobby. */
import { LAPS } from '../../../shared/protocol';
import { SEASON_RACES, SPEEDWAY_LAPS } from '../../../shared/season';
import { SPEEDWAYS, TRACKS } from '../../../shared/track';
import { WEATHERS, type Weather } from '../../../shared/weather';
import { h } from '../dom';
import { WEATHER_NAMES } from '../race/weatherText';

export function trackSelect(trackId: string, changed: (trackId: string) => void): HTMLSelectElement {
  const select = h(
    'select',
    { id: 'track', onchange: () => changed(select.value) },
    ...TRACKS.map(({ id, name }) => h('option', { value: id, selected: id === trackId }, name)),
  );
  return select;
}

export function weatherSelect(weather: Weather, changed: (weather: Weather) => void): HTMLSelectElement {
  const select = h(
    'select',
    { id: 'weather', onchange: () => changed(select.value as Weather) },
    ...WEATHERS.map((w) => h('option', { value: w, selected: w === weather }, WEATHER_NAMES[w])),
  );
  return select;
}

/** `changed` only hears numbers that are allowed. */
function numberInput(
  id: string,
  { min, max }: { min: number; max: number },
  value: number,
  changed: (value: number) => void,
): HTMLInputElement {
  const input = h('input', {
    id,
    type: 'number',
    min: String(min),
    max: String(max),
    required: true,
    value: String(value),
    oninput: () => {
      if (input.checkValidity()) changed(input.valueAsNumber);
    },
  });
  return input;
}

export const lapsInput = (laps: number, changed: (laps: number) => void) => numberInput('laps', LAPS, laps, changed);

/** How many races a season has. */
export const racesInput = (races: number, changed: (races: number) => void) =>
  numberInput('races', SEASON_RACES, races, changed);

export const SPEEDWAY_HINT = `Every speedway once, ${SPEEDWAYS.length} races, ending at Indianapolis. A tank lasts about 12 laps, so longer races need a fuel stop.`;

export function circuitsSelect(speedways: boolean, changed: (speedways: boolean) => void): HTMLSelectElement {
  const select = h(
    'select',
    { id: 'circuits', onchange: () => changed(select.value === 'speedways') },
    h('option', { value: 'all', selected: !speedways }, 'All, drawn at random'),
    h('option', { value: 'speedways', selected: speedways }, 'Speedways only'),
  );
  return select;
}

/** The laps to go on with after changing the kind of season: the new kind's usual number, unless the player chose another. */
export function lapsAfterSwitch(laps: number, speedways: boolean): number {
  const [before, after] = speedways ? [LAPS.default, SPEEDWAY_LAPS] : [SPEEDWAY_LAPS, LAPS.default];
  return laps === before ? after : laps;
}

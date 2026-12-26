/** The fields for choosing a race: on the home screen and in the lobby. */
import { LAPS } from '../../../shared/protocol';
import { SEASON_RACES, SPEEDWAY_LAPS, type Championship } from '../../../shared/season';
import { CAR_TYPES, type CarType } from '../../../shared/carSetup';
import { mayRace, SPEEDWAYS, TRACKS } from '../../../shared/track';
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

const CAR_NAMES: Record<CarType, string> = { 'open-wheel': 'Open-wheel cars', stock: 'Stock cars' };

/** Off the ovals there is only one kind to choose. */
export function carsSelect(cars: CarType, trackId: string, changed: (cars: CarType) => void): HTMLSelectElement {
  const select = h(
    'select',
    { id: 'cars', onchange: () => changed(select.value as CarType) },
    ...CAR_TYPES.map((c) => h('option', { value: c, selected: c === cars, disabled: !mayRace(c, trackId) }, mayRace(c, trackId) ? CAR_NAMES[c] : `${CAR_NAMES[c]} (ovals only)`)),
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

/** A season on circuits drawn from all of them, or one of the championships. */
export type SeasonKind = 'all' | Championship;

const SEASON_KINDS: Record<SeasonKind, string> = {
  all: 'Random circuits',
  speedways: 'Speedways only',
  stock: 'Stock Car series',
};

export function seasonSelect(kind: SeasonKind, changed: (kind: SeasonKind) => void): HTMLSelectElement {
  const select = h(
    'select',
    { id: 'season', onchange: () => changed(select.value as SeasonKind) },
    ...Object.entries(SEASON_KINDS).map(([value, label]) => h('option', { value, selected: value === kind }, label)),
  );
  return select;
}

/** The laps to go on with after changing the kind of season: the new kind's usual number, unless the player chose another. */
export function lapsAfterSwitch(laps: number, kind: SeasonKind): number {
  const [before, after] = kind === 'all' ? [SPEEDWAY_LAPS, LAPS.default] : [LAPS.default, SPEEDWAY_LAPS];
  return laps === before ? after : laps;
}

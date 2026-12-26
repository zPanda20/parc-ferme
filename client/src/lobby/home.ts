/** The first screen: create a room, join one, or go back to one. */
import { LAPS, NAME_MAX, ROOM_CODE_LENGTH } from '../../../shared/protocol';
import { SEASON_RACES } from '../../../shared/season';
import { DEFAULT_TRACK, mayRace } from '../../../shared/track';
import type { CarType } from '../../../shared/carSetup';
import type { Weather } from '../../../shared/weather';
import { h } from '../dom';
import { credits } from './credits';
import type { Place } from '../net/places';
import { carsSelect, lapsAfterSwitch, lapsInput, racesInput, seasonSelect, SPEEDWAY_HINT, trackSelect, weatherSelect, type SeasonKind } from './raceChoice';
import type { Watch } from './watch';

export interface HomeActions {
  create(name: string): void;
  join(code: string, name: string): void;
  rejoin(place: Place): void;
  /** On your own, with the AI in every seat. The name may be empty. */
  watch(watch: Watch, name: string): void;
}

/** Kept for the next time this screen shows. */
const choice = { trackId: DEFAULT_TRACK, cars: 'open-wheel' as CarType, laps: LAPS.default as number, races: SEASON_RACES.default as number, season: 'all' as SeasonKind, weather: 'any' as Weather };

export function homeScreen(places: Place[], inviteCode: string, actions: HomeActions): HTMLElement {
  const name = h('input', {
    id: 'name',
    maxLength: NAME_MAX,
    autocomplete: 'username',
    required: true,
    value: places[0]?.name ?? '',
  });
  const code = h('input', {
    id: 'code',
    className: 'code-input',
    maxLength: ROOM_CODE_LENGTH,
    autocomplete: 'off',
    spellcheck: false,
    value: inviteCode,
  });

  const form = h(
    'form',
    { className: 'home-form', noValidate: true },
    h('label', { htmlFor: 'name' }, 'Your name'),
    name,
    h('label', { htmlFor: 'code' }, 'Room code'),
    h('div', { className: 'home-join' }, code, h('button', { className: 'primary', type: 'submit' }, 'Join room')),
    h(
      'button',
      { type: 'button', className: 'home-create', onclick: () => actions.create(name.value) },
      'Create a new room',
    ),
  );
  form.onsubmit = (e) => {
    e.preventDefault();
    actions.join(code.value, name.value);
  };

  const laps = lapsInput(choice.laps, (n) => (choice.laps = n));
  const races = racesInput(choice.races, (n) => (choice.races = n));
  const watchSeason = () => {
    if (laps.reportValidity() && (choice.season !== 'all' || races.reportValidity()))
      actions.watch({ laps: choice.laps, weather: choice.weather, races: choice.season === 'all' ? choice.races : choice.season }, name.value);
  };
  const racesField = h('div', { className: 'home-races' }, h('label', { htmlFor: 'races' }, 'Races in a season'), races);
  const hint = h('p', { className: 'small' }, SPEEDWAY_HINT);
  const showKind = () => {
    racesField.hidden = choice.season !== 'all';
    hint.hidden = choice.season === 'all';
  };
  const season = seasonSelect(choice.season, (kind) => {
    choice.season = kind;
    if (laps.checkValidity()) laps.value = String((choice.laps = lapsAfterSwitch(choice.laps, kind)));
    showKind();
  });
  showKind();
  const cars = h('div', { className: 'home-cars' });
  const showCars = () => {
    if (!mayRace(choice.cars, choice.trackId)) choice.cars = 'open-wheel';
    cars.replaceChildren(h('label', { htmlFor: 'cars' }, 'Cars'), carsSelect(choice.cars, choice.trackId, (picked) => (choice.cars = picked)));
  };
  showCars();
  const watch = h(
    'form',
    { className: 'home-watch' },
    h('h2', {}, 'Watch on your own'),
    h('p', { className: 'small' }, 'The AI fills every seat. Nobody else has to be here.'),
    h('label', { htmlFor: 'laps' }, 'Laps in a race'),
    laps,
    h('label', { htmlFor: 'weather' }, 'Weather'),
    weatherSelect(choice.weather, (weather) => (choice.weather = weather)),
    h('label', { htmlFor: 'track' }, 'Track'),
    h(
      'div',
      { className: 'home-join' },
      trackSelect(choice.trackId, (trackId) => {
        choice.trackId = trackId;
        showCars();
      }),
      h('button', { type: 'submit' }, 'Watch a race'),
    ),
    cars,
    h('label', { htmlFor: 'season' }, 'Season'),
    h('div', { className: 'home-join' }, season, h('button', { type: 'button', onclick: watchSeason }, 'Watch a season')),
    racesField,
    hint,
  );
  // Each button only minds its own fields.
  watch.noValidate = true;
  watch.onsubmit = (e) => {
    e.preventDefault();
    if (laps.reportValidity()) actions.watch({ laps: choice.laps, weather: choice.weather, trackId: choice.trackId, cars: choice.cars }, name.value);
  };

  return h(
    'main',
    { className: 'home' },
    h('h1', {}, 'Parc Fermé'),
    h('p', { className: 'home-intro' }, 'Race night with friends. Run a team, drive, sponsor, bet or make the rules.'),
    form,
    watch,
    places.length > 0 &&
      h(
        'section',
        { className: 'home-places' },
        h('h2', {}, 'Your rooms'),
        ...places.map((p) =>
          h('button', { onclick: () => actions.rejoin(p) }, h('b', {}, p.code), h('span', {}, `as ${p.name}`)),
        ),
      ),
    credits(),
  );
}

/** While a race to watch alone is on its way. */
export const waitingScreen = (title: string, leave: () => void): HTMLElement =>
  h(
    'main',
    { className: 'home' },
    h('h1', {}, title),
    h(
      'p',
      { className: 'home-intro', role: 'status' },
      'Getting the race ready. The first time at a circuit this can take a minute or two.',
    ),
    h('button', { onclick: leave }, 'Cancel'),
  );

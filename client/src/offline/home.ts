/** The offline game's first screen: watch a race, or drive in one. */
import teamsFile from '../../../data/teams.json';
import { LAPS } from '../../../shared/protocol';
import { DEFAULT_TRACK } from '../../../shared/track';
import type { Weather } from '../../../shared/weather';
import { h } from '../dom';
import { credits } from '../lobby/credits';
import { lapsInput, trackSelect, weatherSelect } from '../lobby/raceChoice';

export interface OfflineChoice {
  trackId: string;
  laps: number;
  weather: Weather;
  /** null: only watch. */
  driverId: string | null;
}

const TEAMS = teamsFile.teams.filter((t) => teamsFile.startingTeams.includes(t.id));
const driversOf = (teamId: string) => teamsFile.drivers.filter((d) => d.team === teamId);

/** Kept for the next time this screen shows. */
const choice = { trackId: DEFAULT_TRACK, laps: LAPS.default as number, weather: 'any' as Weather, driverId: driversOf(TEAMS[0]!.id)[0]!.id };

export function offlineHome(start: (choice: OfflineChoice) => void): HTMLElement {
  const driver = h(
    'select',
    { id: 'driver', onchange: () => (choice.driverId = driver.value) },
    ...TEAMS.map((team) =>
      h(
        'optgroup',
        { label: team.name },
        ...driversOf(team.id).map((d) =>
          h('option', { value: d.id, selected: d.id === choice.driverId }, `${d.name}, number ${d.number}`),
        ),
      ),
    ),
  );
  const drive = () => {
    if (form.reportValidity()) start({ ...choice });
  };
  const form = h(
    'form',
    { className: 'home-watch' },
    h('label', { htmlFor: 'track' }, 'Track'),
    trackSelect(choice.trackId, (trackId) => (choice.trackId = trackId)),
    h('label', { htmlFor: 'laps' }, 'Laps'),
    lapsInput(choice.laps, (laps) => (choice.laps = laps)),
    h('label', { htmlFor: 'weather' }, 'Weather'),
    weatherSelect(choice.weather, (weather) => (choice.weather = weather)),
    h('button', { className: 'primary', type: 'submit' }, 'Watch a race'),
    h('h2', { className: 'offline-drive' }, 'Or drive in it'),
    h('p', { className: 'small' }, 'Pick a driver. During the race you tell the car to push, stay balanced or save, and when to stop for tyres.'),
    h('label', { htmlFor: 'driver' }, 'Driver'),
    h('div', { className: 'home-join' }, driver, h('button', { type: 'button', onclick: drive }, 'Drive')),
  );
  form.onsubmit = (e) => {
    e.preventDefault();
    start({ ...choice, driverId: null });
  };
  return h(
    'main',
    { className: 'home' },
    h('h1', {}, 'Parc Fermé'),
    h('p', { className: 'home-intro' }, 'A test version for one. The race runs in your browser, and the AI drives every other car.'),
    form,
    credits(),
  );
}

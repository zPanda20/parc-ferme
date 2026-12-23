/** The offline game's first screen: watch a race, or drive in one. */
import teamsFile from '../../../data/teams.json';
import { LAPS } from '../../../shared/protocol';
import type { Strategy } from '../../../shared/strategy';
import { forecastBefore, newWeather, randomSeed } from '../../../server/src/race/weather';
import { DEFAULT_TRACK } from '../../../shared/track';
import type { Weather } from '../../../shared/weather';
import { h } from '../dom';
import { credits } from '../lobby/credits';
import { Planner, type PlannerRace } from '../strategy/planner';
import { lapsInput, trackSelect, weatherSelect } from '../lobby/raceChoice';

export interface OfflineChoice {
  trackId: string;
  laps: number;
  weather: Weather;
  /** Decides the race, and with it the weather. */
  seed: number;
  /** null: only watch. */
  driverId: string | null;
  /** Without one the crew makes its own. */
  strategy?: Strategy;
}

const TEAMS = teamsFile.teams.filter((t) => teamsFile.startingTeams.includes(t.id));
const driversOf = (teamId: string) => teamsFile.drivers.filter((d) => d.team === teamId);

/** Kept for the next time this screen shows, but for the seed. */
const choice = { trackId: DEFAULT_TRACK, laps: LAPS.default as number, weather: 'any' as Weather, seed: randomSeed(), driverId: driversOf(TEAMS[0]!.id)[0]!.id };

/** The plan made for a race, which is forgotten when anything about that race changes. */
let plan: { race: string; strategy: Strategy } | null = null;
const raceName = () => [choice.trackId, choice.laps, choice.weather, choice.seed, choice.driverId].join(' ');

function planning(): PlannerRace {
  const { trackId, laps, weather, seed, driverId } = choice;
  const driver = teamsFile.drivers.find((d) => d.id === driverId)!;
  const team = TEAMS.find((t) => t.id === driver.team)!;
  return {
    trackId,
    laps,
    forecast: forecastBefore(newWeather(weather, seed), trackId, laps),
    cars: [{ driverId, name: driver.name, team: team.name, colours: [team.colours[0]!, team.colours[1]!] }],
    strategies: plan?.race === raceName() ? { [driverId]: plan.strategy } : {},
  };
}

function openPlanner(): void {
  const planner = new Planner(planning(), {
    choose: (_, strategy) => (plan = strategy && { race: raceName(), strategy }),
    closed: () => undefined,
  });
  planner.open();
}

export function offlineHome(start: (choice: OfflineChoice) => void): HTMLElement {
  choice.seed = randomSeed();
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
    if (form.reportValidity()) start({ ...choice, ...(plan?.race === raceName() && { strategy: plan.strategy }) });
  };
  const planIt = () => {
    if (form.reportValidity()) openPlanner();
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
    h('p', { className: 'small' }, 'Pick a driver. During the race you tell the car to push, stay balanced or save, when to dive past the car ahead, and when to stop for tyres.'),
    h('label', { htmlFor: 'driver' }, 'Driver'),
    h('div', { className: 'home-join' }, driver, h('button', { type: 'button', onclick: drive }, 'Drive')),
    h('button', { type: 'button', onclick: planIt }, 'Plan your race strategy'),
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

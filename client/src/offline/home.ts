/** The offline game's first screen: watch a race, or drive in one. */
import teamsFile from '../../../data/teams.json';
import { LAPS } from '../../../shared/protocol';
import type { Strategy } from '../../../shared/strategy';
import { forecastBefore, newWeather, randomSeed } from '../../../server/src/race/weather';
import { DEFAULT_TRACK, mayRace } from '../../../shared/track';
import type { Trait } from '../../../shared/drivers';
import type { DriverInfo } from '../../../shared/protocol';
import type { CarSetup, CarType } from '../../../shared/carSetup';
import type { Weather } from '../../../shared/weather';
import { h } from '../dom';
import { credits } from '../lobby/credits';
import { carChoice } from '../roles/principal/carChoice';
import { driverCard, openDrivers } from '../drivers/drivers';
import { Planner, type PlannerRace } from '../strategy/planner';
import { carsSelect, lapsInput, trackSelect, weatherSelect } from '../lobby/raceChoice';

export interface OfflineChoice {
  trackId: string;
  laps: number;
  cars: CarType;
  weather: Weather;
  /** Decides the race, and with it the weather. */
  seed: number;
  /** null: only watch. */
  driverId: string | null;
  /** Without one the crew makes its own. */
  strategy?: Strategy;
  /** The team's chassis and engine. */
  car?: CarSetup;
}

const TEAMS = teamsFile.teams.filter((t) => teamsFile.startingTeams.includes(t.id));
const DRIVERS = teamsFile.drivers.map(({ team, ...d }): DriverInfo => ({ ...d, teamId: team, traits: d.traits as Trait[] }));
const driversOf = (teamId: string) => DRIVERS.filter((d) => d.teamId === teamId);

/** Kept for the next time this screen shows, but for the seed. */
const choice = { trackId: DEFAULT_TRACK, cars: 'open-wheel' as CarType, laps: LAPS.default as number, weather: 'any' as Weather, seed: randomSeed(), driverId: driversOf(TEAMS[0]!.id)[0]!.id };

let car: CarSetup = { chassis: 'high-downforce', engine: 'v12' };

/** The plan made for a race, which is forgotten when anything about that race changes. */
let plan: { race: string; strategy: Strategy } | null = null;
const raceName = () => [choice.trackId, choice.cars, choice.laps, choice.weather, choice.seed, choice.driverId, car.engine].join(' ');

function planning(): PlannerRace {
  const { trackId, laps, weather, seed, driverId } = choice;
  const driver = DRIVERS.find((d) => d.id === driverId)!;
  const team = TEAMS.find((t) => t.id === driver.teamId)!;
  return {
    trackId,
    laps,
    forecast: forecastBefore(newWeather(weather, seed), trackId, laps),
    cars: [{ driverId, name: driver.name, team: team.name, teamId: team.id, colours: [team.colours[0]!, team.colours[1]!], skills: driver.skills, traits: driver.traits, ...(choice.cars === 'open-wheel' && { engine: car.engine }) }],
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
  const card = h('div', { className: 'offline-card' });
  const showCard = () => card.replaceChildren(driverCard(DRIVERS.find((d) => d.id === choice.driverId)!));
  showCard();
  const setup = h('div', {});
  const showSetup = () =>
    setup.replaceChildren(
      carChoice(car, DRIVERS.find((d) => d.id === choice.driverId)!.teamId, (picked) => {
        car = picked;
        showSetup();
      }),
    );
  showSetup();
  const kind = h('div', { className: 'home-cars' });
  const own = h('div', {}, h('p', { className: 'small offline-car' }, 'Your team’s chassis and engine. The other teams get a random mix.'), setup);
  const showKind = () => {
    if (!mayRace(choice.cars, choice.trackId)) choice.cars = 'open-wheel';
    // Stock cars are all the same.
    own.hidden = choice.cars === 'stock';
    kind.replaceChildren(
      h('label', { htmlFor: 'cars' }, 'Cars'),
      carsSelect(choice.cars, choice.trackId, (picked) => {
        choice.cars = picked;
        showKind();
      }),
    );
  };
  showKind();
  const racing = TEAMS.flatMap((t) => driversOf(t.id));
  const compare = () => openDrivers(racing, (id) => TEAMS.find((t) => t.id === id)!.name, [choice.driverId]);
  choice.seed = randomSeed();
  const driver = h(
    'select',
    {
      id: 'driver',
      onchange: () => {
        choice.driverId = driver.value;
        showCard();
        showSetup();
      },
    },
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
    if (form.reportValidity()) start({ ...choice, ...(choice.cars === 'open-wheel' && { car }), ...(plan?.race === raceName() && { strategy: plan.strategy }) });
  };
  const planIt = () => {
    if (form.reportValidity()) openPlanner();
  };
  const form = h(
    'form',
    { className: 'home-watch' },
    h('label', { htmlFor: 'track' }, 'Track'),
    trackSelect(choice.trackId, (trackId) => {
      choice.trackId = trackId;
      showKind();
    }),
    kind,
    h('label', { htmlFor: 'laps' }, 'Laps'),
    lapsInput(choice.laps, (laps) => (choice.laps = laps)),
    h('label', { htmlFor: 'weather' }, 'Weather'),
    weatherSelect(choice.weather, (weather) => (choice.weather = weather)),
    h('button', { className: 'primary', type: 'submit' }, 'Watch a race'),
    h('h2', { className: 'offline-drive' }, 'Or drive in it'),
    h('p', { className: 'small' }, 'Pick a driver. During the race you tell the car to push, stay balanced or save, when to dive past the car ahead, and when to stop for tyres.'),
    h('label', { htmlFor: 'driver' }, 'Driver'),
    h('div', { className: 'home-join' }, driver, h('button', { type: 'button', onclick: drive }, 'Drive')),
    card,
    h('button', { type: 'button', onclick: compare }, 'Compare all drivers'),
    own,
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

/** Who is in the room, and which seat each of them has. */
import type { RoomState, TeamInfo } from '../../../shared/protocol';
import { SEASON_RACES, type SeasonRaces, type SeasonState } from '../../../shared/season';
import { trackDef } from '../../../shared/track';
import { ROLE_NAMES, type Role, type Seat } from '../../../shared/roles';
import type { CarSetup, CarType } from '../../../shared/carSetup';
import type { Weather } from '../../../shared/weather';
import { h } from '../dom';
import { type Look, lookFor } from '../theme/theme';
import { forecastBefore } from '../race/weatherText';
import { driverCard, openDrivers } from '../drivers/drivers';
import { teamLogo } from '../teams/teamLogo';
import { carNames, carPanel, stockCarNames } from '../roles/principal/carChoice';
import { plannedCars } from '../strategy/planner';
import { heroPictures, teamPicture } from './carPictures';
import { championText, roundText, seasonPanel } from './season';
import { carsSelect, lapsAfterSwitch, lapsInput, racesInput, seasonSelect, SPEEDWAY_HINT, trackSelect, weatherSelect, type SeasonKind } from './raceChoice';
import { teamColours, teamPicker } from './teamPicker';
import './modern.css';
import './club.css';
import './retro.css';
import './glam.css';

export interface LobbyActions {
  pickSeat(seat: string | null): void;
  removePlayer(playerId: string): void;
  pickTrack(trackId: string, cars?: CarType): void;
  pickTeams(teams: string[]): void;
  pickLaps(laps: number): void;
  pickWeather(weather: Weather): void;
  pickCar(car: CarSetup): void;
  planStrategy(): void;
  startRace(laps: number): void;
  startSeason(races: SeasonRaces, laps: number): void;
  endSeason(): void;
  leave(): void;
}

const PADDOCK: Exclude<Role, 'spectator'>[] = ['governing', 'sponsor', 'gambler', 'wag'];

/** Kept while the lobby is redrawn around it. */
let races: number = SEASON_RACES.default;
let seasonKind: SeasonKind = 'all';

export function lobbyScreen(room: RoomState, me: string, actions: LobbyActions): HTMLElement {
  const nameOf = (id: string) => room.players.find((p) => p.id === id)?.name ?? '';
  const seatOf = (id: string) => room.seats.find((s) => s.playerId === id);
  const isHost = room.hostId === me;
  const track = trackDef(room.trackId).name;
  const seasonOn = room.season && !room.season.over ? room.season : null;

  const seatButton = (seat: Seat, label: string) => {
    const mine = seat.playerId === me;
    const taken = seat.playerId !== null && !mine;
    return h(
      'button',
      {
        className: `seat${mine ? ' mine' : taken ? ' taken' : ' free'}`,
        disabled: taken,
        title: mine ? 'Click to give up this seat' : '',
        onclick: () => actions.pickSeat(mine ? null : seat.id),
      },
      h('span', { className: 'seat-label' }, label),
      h('span', { className: 'seat-who' }, seat.playerId ? nameOf(seat.playerId) : 'AI'),
    );
  };

  const mySeat = seatOf(me);
  const look = lookFor(mySeat?.role);

  const teamCard = (team: TeamInfo) =>
    h(
      'section',
      { className: `team${team.id === mySeat?.teamId ? ' my-team' : ''}`, style: teamColours(team) },
      teamPicture(look, team),
      h('h3', { title: team.name }, teamLogo(team.id, look === 'plain' ? 'badge' : 'bare'), look === 'plain' || look === 'club' ? team.name : team.short),
      room.cars === 'stock' ? stockCarNames(team.id) : carNames(team),
      ...room.seats
        .filter((s) => s.teamId === team.id)
        .map((s) => seatButton(s, s.role === 'principal' ? ROLE_NAMES.principal : s.label)),
    );

  /** The drivers this player drives as, or runs. */
  const myDrivers = room.drivers.filter((d) => d.id === mySeat?.driverId || (mySeat?.role === 'principal' && d.teamId === mySeat.teamId));
  const compare = () => openDrivers(room.drivers, (id) => room.teams.find((t) => t.id === id)!.name, myDrivers.map((d) => d.id));
  const teams = teamPicker(room, isHost && !seasonOn, () => room.teams.map(teamCard), actions.pickTeams);
  // The glam look opens with its own guests.
  const paddock = [
    h('h2', {}, 'Paddock'),
    h(
      'div',
      { className: 'teams paddock' },
      ...(look === 'glam' ? PADDOCK.toReversed() : PADDOCK).map((role) =>
        h('section', { className: `team role-${role}` }, h('h3', {}, ROLE_NAMES[role]), ...room.seats.filter((s) => s.role === role).map((s) => seatButton(s, s.label))),
      ),
    ),
  ];
  const invite = `${location.origin}${location.pathname}#${room.code}`;
  const copy = h('button', {}, 'Copy invite link');
  copy.onclick = () =>
    navigator.clipboard.writeText(invite).then(
      () => (copy.textContent = 'Copied'),
      () => (copy.textContent = invite),
    );

  return h(
    'main',
    { className: 'lobby' },
    h(
      'header',
      { className: 'lobby-top' },
      h('p', { className: 'lobby-code' }, 'Room code ', h('b', {}, room.code)),
      copy,
      h('button', { className: 'quiet', onclick: actions.leave }, 'Leave room'),
    ),
    h(
      'section',
      { className: 'lobby-race' },
      ...hero(look, room, mySeat),
      h('h1', { style: { '--letters': String(track.length) } }, track),
      room.season && h('p', { className: 'lobby-round' }, room.season.over ? championText(room.season) : roundText(room.season)),
      isHost
        ? seasonOn
          ? seasonControls(room, seasonOn, actions)
          : startControls(room, actions)
        : h('p', { className: 'lobby-wait' }, room.trackReady ? `${room.laps} laps${room.cars === 'stock' ? ' in stock cars' : ''}. Waiting for ${nameOf(room.hostId)} to start the race.` : preparing(room)),
      h('p', { className: 'lobby-hint' }, h('b', {}, 'Forecast: '), forecastBefore(room.weather.forecast)),
      plannedCars(room, me).length > 0 && h('button', { className: 'plan-open', onclick: actions.planStrategy }, 'Plan your race strategy'),
    ),
    h(
      'aside',
      { className: 'lobby-people' },
      h('h2', {}, `In the room (${room.players.length})`),
      h(
        'ul',
        {},
        ...room.players.map((p) => {
          const seat = seatOf(p.id);
          return h(
            'li',
            { className: p.connected ? '' : 'away' },
            h(
              'div',
              {},
              h('b', {}, p.name),
              p.id === me && ' (you)',
              p.id === room.hostId && h('span', { className: 'tag' }, 'Host'),
              !p.connected && h('span', { className: 'tag' }, 'Away'),
            ),
            h(
              'div',
              { className: 'small with-logo' },
              teamLogo(seat?.teamId),
              !seat
                ? ROLE_NAMES.spectator
                : seat.label.startsWith(ROLE_NAMES[seat.role])
                  ? seat.label
                  : `${ROLE_NAMES[seat.role]}, ${seat.label}`,
            ),
            isHost &&
              p.id !== me &&
              h('button', { className: 'quiet remove', onclick: () => actions.removePlayer(p.id) }, 'Remove'),
          );
        }),
      ),
    ),
    h(
      'div',
      { className: 'lobby-seats' },
      h(
        'p',
        { className: 'lobby-hint' },
        mySeat
          ? `You are ${mySeat.role === 'driver' ? 'driving as' : 'at'} ${mySeat.label}. Click another seat to move, or yours to give it up.`
          : 'Pick a seat, or stay a spectator. The AI runs every seat nobody takes.',
      ),
      carPanel(room, me, actions.pickCar),
      ...(look === 'glam' ? [...paddock, teams] : [teams, ...paddock]),
      h(
        'div',
        { className: 'teams-head' },
        h('h2', {}, myDrivers.length > 1 ? 'Your drivers' : myDrivers.length ? 'Your driver' : 'Drivers'),
        h('button', { onclick: compare }, 'Compare all drivers'),
      ),
      myDrivers.length > 0 && h('div', { className: 'lobby-drivers' }, ...myDrivers.map(driverCard)),
      room.season && seasonPanel(room, room.season),
    ),
  );
}

/** The player's own car, or else the first team's, for the looks that have a picture of it. */
function hero(look: Look, room: RoomState, seat: Seat | undefined): (HTMLElement | null)[] {
  return heroPictures(look, room.teams.find((t) => t.id === seat?.teamId) ?? room.teams[0]!);
}

/** The first time a track is used on a server. */
const preparing = (room: RoomState) => `Preparing ${trackDef(room.trackId).name}. This can take a minute or two the first time.`;

const field = (label: string, input: HTMLInputElement | HTMLSelectElement) =>
  h('div', { className: `field field-${input.id}` }, h('label', { htmlFor: input.id }, label), input);

const weatherField = (room: RoomState, actions: LobbyActions) => field('Weather', weatherSelect(room.weather.choice, actions.pickWeather));

function seasonControls(room: RoomState, season: SeasonState, actions: LobbyActions): HTMLElement {
  return h(
    'div',
    { className: 'start-race' },
    weatherField(room, actions),
    h(
      'button',
      { className: 'primary', disabled: !room.trackReady, onclick: () => actions.startRace(season.laps) },
      'Start race',
    ),
    h('button', { onclick: actions.endSeason }, 'End season'),
    room.trackReady ? '' : h('span', { className: 'small', role: 'status' }, preparing(room)),
  );
}

function startControls(room: RoomState, actions: LobbyActions): HTMLElement {
  const input = lapsInput(room.laps, actions.pickLaps);
  const form = h(
    'form',
    { className: 'start-race' },
    field('Track', trackSelect(room.trackId, (trackId) => actions.pickTrack(trackId))),
    field('Cars', carsSelect(room.cars, room.trackId, (cars) => actions.pickTrack(room.trackId, cars))),
    field('Laps', input),
    weatherField(room, actions),
    h('button', { className: 'primary', type: 'submit', disabled: !room.trackReady }, 'Start race'),
    room.trackReady ? '' : h('span', { className: 'small', role: 'status' }, preparing(room)),
  );
  form.onsubmit = (e) => {
    e.preventDefault();
    actions.startRace(input.valueAsNumber);
  };
  const racesField = field('Races', racesInput(races, (n) => (races = n)));
  const hint = h('span', { className: 'small' }, SPEEDWAY_HINT);
  const showKind = () => {
    racesField.hidden = seasonKind !== 'all';
    hint.hidden = seasonKind === 'all';
  };
  const kinds = seasonSelect(seasonKind, (kind) => {
    seasonKind = kind;
    showKind();
    if (!input.checkValidity()) return;
    // The lobby isn't drawn again when only the laps change.
    const laps = lapsAfterSwitch(input.valueAsNumber, kind);
    if (laps === input.valueAsNumber) return;
    input.value = String(laps);
    actions.pickLaps(laps);
  });
  showKind();
  const seasonForm = h(
    'form',
    { className: 'start-race' },
    field('Season', kinds),
    racesField,
    h('button', { type: 'submit' }, 'Start a season'),
    hint,
  );
  seasonForm.onsubmit = (e) => {
    e.preventDefault();
    if (input.reportValidity()) actions.startSeason(seasonKind === 'all' ? races : seasonKind, input.valueAsNumber);
  };
  return h('div', { className: 'start-choices' }, form, seasonForm);
}

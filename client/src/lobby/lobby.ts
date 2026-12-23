/** Who is in the room, and which seat each of them has. */
import type { RoomState, TeamInfo } from '../../../shared/protocol';
import { SEASON_RACES, type SeasonState } from '../../../shared/season';
import { trackDef } from '../../../shared/track';
import { ROLE_NAMES, type Role, type Seat } from '../../../shared/roles';
import type { Weather } from '../../../shared/weather';
import { h } from '../dom';
import { forecastBefore } from '../race/weatherText';
import { driverCard, openDrivers } from '../drivers/drivers';
import { teamLogo } from '../teams/teamLogo';
import { plannedCars } from '../strategy/planner';
import { nextRaceText, seasonPanel } from './season';
import { lapsInput, racesInput, trackSelect, weatherSelect } from './raceChoice';
import { teamColours, teamPicker } from './teamPicker';

export interface LobbyActions {
  pickSeat(seat: string | null): void;
  removePlayer(playerId: string): void;
  pickTrack(trackId: string): void;
  pickTeams(teams: string[]): void;
  pickLaps(laps: number): void;
  pickWeather(weather: Weather): void;
  planStrategy(): void;
  startRace(laps: number): void;
  startSeason(races: number, laps: number): void;
  endSeason(): void;
  leave(): void;
}

const PADDOCK: Exclude<Role, 'spectator'>[] = ['governing', 'sponsor', 'gambler', 'wag'];

/** Kept while the lobby is redrawn around it. */
let races: number = SEASON_RACES.default;

export function lobbyScreen(room: RoomState, me: string, actions: LobbyActions): HTMLElement {
  const nameOf = (id: string) => room.players.find((p) => p.id === id)?.name ?? '';
  const seatOf = (id: string) => room.seats.find((s) => s.playerId === id);
  const isHost = room.hostId === me;
  const seasonOn = room.season && !room.season.over ? room.season : null;

  const seatButton = (seat: Seat, label: string) => {
    const mine = seat.playerId === me;
    const taken = seat.playerId !== null && !mine;
    return h(
      'button',
      {
        className: `seat${mine ? ' mine' : ''}${taken ? ' taken' : ''}`,
        disabled: taken,
        title: mine ? 'Click to give up this seat' : '',
        onclick: () => actions.pickSeat(mine ? null : seat.id),
      },
      h('span', { className: 'seat-label' }, label),
      h('span', { className: 'seat-who' }, seat.playerId ? nameOf(seat.playerId) : 'AI'),
    );
  };

  const teamCard = (team: TeamInfo) =>
    h(
      'section',
      { className: 'team', style: teamColours(team) },
      h('h3', {}, teamLogo(team.id, 'badge'), team.name),
      ...room.seats
        .filter((s) => s.teamId === team.id)
        .map((s) => seatButton(s, s.role === 'principal' ? ROLE_NAMES.principal : s.label)),
    );

  const mySeat = seatOf(me);
  /** The drivers this player drives as, or runs. */
  const myDrivers = room.drivers.filter((d) => d.id === mySeat?.driverId || (mySeat?.role === 'principal' && d.teamId === mySeat.teamId));
  const compare = () => openDrivers(room.drivers, (id) => room.teams.find((t) => t.id === id)!.name, myDrivers.map((d) => d.id));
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
      h('div', {}, h('span', { className: 'small' }, 'Room code'), h('h1', { className: 'code' }, room.code)),
      copy,
      isHost
        ? seasonOn
          ? seasonControls(room, seasonOn, actions)
          : startControls(room, actions)
        : h(
            'span',
            { className: 'small' },
            room.trackReady
              ? `${seasonOn ? nextRaceText(seasonOn) : `Next race: ${trackDef(room.trackId).name}`}. Waiting for ${nameOf(room.hostId)} to start it`
              : preparing(room),
          ),
      h('button', { className: 'quiet', onclick: actions.leave }, 'Leave room'),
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
      room.season && seasonPanel(room, room.season),
      h('p', { className: 'lobby-hint' }, h('b', {}, 'Forecast for the next race: '), forecastBefore(room.weather.forecast)),
      plannedCars(room, me).length > 0 &&
        h('button', { className: 'plan-open', onclick: actions.planStrategy }, 'Plan your race strategy'),
      h(
        'p',
        { className: 'lobby-hint' },
        mySeat
          ? `You are ${mySeat.role === 'driver' ? 'driving as' : 'at'} ${mySeat.label}. Click another seat to move, or yours to give it up.`
          : 'Pick a seat, or stay a spectator. The AI runs every seat nobody takes.',
      ),
      myDrivers.length > 0 && h('div', { className: 'lobby-drivers' }, ...myDrivers.map(driverCard)),
      h('button', { className: 'plan-open', onclick: compare }, 'Compare all drivers'),
      teamPicker(room, isHost && !seasonOn, () => room.teams.map(teamCard), actions.pickTeams),
      h('h2', {}, 'Paddock'),
      h(
        'div',
        { className: 'teams' },
        ...PADDOCK.map((role) =>
          h(
            'section',
            { className: 'team' },
            h('h3', {}, ROLE_NAMES[role]),
            ...room.seats.filter((s) => s.role === role).map((s) => seatButton(s, s.label)),
          ),
        ),
      ),
    ),
  );
}

/** The first time a track is used on a server. */
const preparing = (room: RoomState) => `Preparing ${trackDef(room.trackId).name}. This can take a minute or two the first time.`;

const weatherChoice = (room: RoomState, actions: LobbyActions) => [
  h('label', { htmlFor: 'weather' }, 'Weather'),
  weatherSelect(room.weather.choice, actions.pickWeather),
];

function seasonControls(room: RoomState, season: SeasonState, actions: LobbyActions): HTMLElement {
  return h(
    'div',
    { className: 'start-race' },
    h('b', {}, nextRaceText(season)),
    ...weatherChoice(room, actions),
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
  const track = trackSelect(room.trackId, actions.pickTrack);
  const form = h(
    'form',
    { className: 'start-race' },
    h('label', { htmlFor: 'track' }, 'Track'),
    track,
    h('label', { htmlFor: 'laps' }, 'Laps'),
    input,
    ...weatherChoice(room, actions),
    h('button', { className: 'primary', type: 'submit', disabled: !room.trackReady }, 'Start race'),
    room.trackReady ? '' : h('span', { className: 'small', role: 'status' }, preparing(room)),
  );
  form.onsubmit = (e) => {
    e.preventDefault();
    actions.startRace(input.valueAsNumber);
  };
  const seasonForm = h(
    'form',
    { className: 'start-race' },
    h('label', { htmlFor: 'races' }, 'Races'),
    racesInput(races, (n) => (races = n)),
    h('button', { type: 'submit' }, 'Start a season'),
  );
  seasonForm.onsubmit = (e) => {
    e.preventDefault();
    if (input.reportValidity()) actions.startSeason(races, input.valueAsNumber);
  };
  return h('div', { className: 'start-choices' }, form, seasonForm);
}

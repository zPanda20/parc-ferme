/** Who is in the room, and which seat each of them has. */
import { LAPS, type RoomState, type TeamInfo } from '../../../shared/protocol';
import { TRACKS, trackDef } from '../../../shared/track';
import { ROLE_NAMES, type Role, type Seat } from '../../../shared/roles';
import { h } from '../dom';
import { teamColours, teamPicker } from './teamPicker';

export interface LobbyActions {
  pickSeat(seat: string | null): void;
  removePlayer(playerId: string): void;
  pickTrack(trackId: string): void;
  pickTeams(teams: string[]): void;
  startRace(laps: number): void;
  leave(): void;
}

const PADDOCK: Exclude<Role, 'spectator'>[] = ['governing', 'sponsor', 'gambler', 'wag'];

/** Kept while the lobby is redrawn around it. */
let laps: number = LAPS.default;

export function lobbyScreen(room: RoomState, me: string, actions: LobbyActions): HTMLElement {
  const nameOf = (id: string) => room.players.find((p) => p.id === id)?.name ?? '';
  const seatOf = (id: string) => room.seats.find((s) => s.playerId === id);
  const isHost = room.hostId === me;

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
      h('h3', {}, team.name),
      ...room.seats
        .filter((s) => s.teamId === team.id)
        .map((s) => seatButton(s, s.role === 'principal' ? ROLE_NAMES.principal : s.label)),
    );

  const mySeat = seatOf(me);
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
        ? startControls(room, actions)
        : h(
            'span',
            { className: 'small' },
            room.trackReady
              ? `Next race: ${trackDef(room.trackId).name}. Waiting for ${nameOf(room.hostId)} to start it`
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
              { className: 'small' },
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
      teamPicker(room, isHost, () => room.teams.map(teamCard), actions.pickTeams),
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

function startControls(room: RoomState, actions: LobbyActions): HTMLElement {
  const input = h('input', {
    id: 'laps',
    type: 'number',
    min: String(LAPS.min),
    max: String(LAPS.max),
    required: true,
    value: String(laps),
    oninput: () => {
      if (input.checkValidity()) laps = input.valueAsNumber;
    },
  });
  const track = h(
    'select',
    { id: 'track', onchange: () => actions.pickTrack(track.value) },
    ...TRACKS.map(({ id, name }) => h('option', { value: id, selected: id === room.trackId }, name)),
  );
  const form = h(
    'form',
    { className: 'start-race' },
    h('label', { htmlFor: 'track' }, 'Track'),
    track,
    h('label', { htmlFor: 'laps' }, 'Laps'),
    input,
    h('button', { className: 'primary', type: 'submit', disabled: !room.trackReady }, 'Start race'),
    room.trackReady ? '' : h('span', { className: 'small', role: 'status' }, preparing(room)),
  );
  form.onsubmit = (e) => {
    e.preventDefault();
    actions.startRace(input.valueAsNumber);
  };
  return form;
}

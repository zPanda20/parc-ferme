/** Who is in the room, and which seat each of them has. */
import { LAPS, type RoomState, type TeamInfo } from '../../../shared/protocol';
import { ROLE_NAMES, type Role, type Seat } from '../../../shared/roles';
import { h, inkOn } from '../dom';

export interface LobbyActions {
  pickSeat(seat: string | null): void;
  removePlayer(playerId: string): void;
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
      { className: 'team', style: { '--team': team.colours[0], '--team-2': team.colours[1], '--ink': inkOn(team.colours[0]) } },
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
      isHost ? startControls(actions) : h('span', { className: 'small' }, `Waiting for ${nameOf(room.hostId)} to start the race`),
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
      h('h2', {}, 'Teams'),
      h('div', { className: 'teams' }, ...room.teams.map(teamCard)),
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

function startControls(actions: LobbyActions): HTMLElement {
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
  const form = h(
    'form',
    { className: 'start-race' },
    h('label', { htmlFor: 'laps' }, 'Laps'),
    input,
    h('button', { className: 'primary', type: 'submit' }, 'Start race'),
  );
  form.onsubmit = (e) => {
    e.preventDefault();
    actions.startRace(input.valueAsNumber);
  };
  return form;
}

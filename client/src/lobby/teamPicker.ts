/** The teams that race, with their seats, and for the host the choice of which ones they are. */
import { TEAMS_IN_RACE, type RoomState, type TeamInfo } from '../../../shared/protocol';
import { h, inkOn } from '../dom';
import { teamLogo } from '../teams/teamLogo';

/** The host's choice so far. Kept while the lobby is redrawn around it. */
let draft: { code: string; teams: Set<string> } | null = null;

export const teamColours = ({ colours: [first, second] }: TeamInfo) => ({
  '--team': first,
  '--team-2': second,
  '--ink': inkOn(first),
});

export function teamPicker(
  room: RoomState,
  isHost: boolean,
  cards: () => HTMLElement[],
  pick: (teams: string[]) => void,
): HTMLElement {
  const section = h('section', {});
  const mayPick = isHost && room.roster.length > TEAMS_IN_RACE;
  if (!mayPick || draft?.code !== room.code) draft = null;

  const open = (teams: Set<string> | null) => {
    draft = teams && { code: room.code, teams };
    draw();
    section.querySelector('button')?.focus();
  };

  const showTeams = () =>
    section.replaceChildren(
      h(
        'div',
        { className: 'teams-head' },
        h('h2', {}, 'Teams'),
        mayPick &&
          h(
            'button',
            { onclick: () => open(new Set(room.teams.map((t) => t.id))) },
            `Choose from ${room.roster.length} teams`,
          ),
      ),
      h('div', { className: 'teams' }, ...cards()),
    );

  const showChoice = (chosen: Set<string>) => {
    const count = h('span', { role: 'status' });
    const use = h('button', { className: 'primary' }, 'Race with these');
    use.onclick = () => {
      draft = null;
      pick([...chosen]);
      showTeams();
    };
    const recount = () => {
      const over = chosen.size - TEAMS_IN_RACE;
      const left = over > 0 ? `take out ${over}` : over < 0 ? `add ${-over}` : 'ready';
      count.textContent = `${chosen.size} of ${TEAMS_IN_RACE} chosen, ${left}`;
      use.disabled = over !== 0;
    };
    const option = (team: TeamInfo) => {
      const here = room.seats
        .filter((s) => s.teamId === team.id && s.playerId)
        .map((s) => room.players.find((p) => p.id === s.playerId)?.name);
      const button = h(
        'button',
        { className: 'team-option', style: teamColours(team) },
        teamLogo(team.id, 'badge'),
        h('span', {}, team.name),
        here.length > 0 && h('span', { className: 'small' }, here.join(', ')),
      );
      const mark = () => button.setAttribute('aria-pressed', String(chosen.has(team.id)));
      button.onclick = () => {
        if (!chosen.delete(team.id)) chosen.add(team.id);
        mark();
        recount();
      };
      mark();
      return button;
    };
    recount();
    section.replaceChildren(
      h(
        'div',
        { className: 'teams-head choosing' },
        h('h2', {}, 'Which teams race?'),
        count,
        h('button', { className: 'quiet', onclick: () => open(null) }, 'Cancel'),
        use,
      ),
      h('p', { className: 'lobby-hint' }, 'Anyone seated at a team you take out becomes a spectator and can pick a new seat.'),
      h('div', { className: 'team-options' }, ...room.roster.map(option)),
    );
  };

  const draw = () => (draft ? showChoice(draft.teams) : showTeams());
  draw();
  return section;
}

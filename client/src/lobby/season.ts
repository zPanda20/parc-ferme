/** How the season stands: used in the lobby and on the results screen. */
import { stockTeamOf } from '../../../liveries/stock-car/teams';
import type { RoomState } from '../../../shared/protocol';
import type { SeasonState, Standing } from '../../../shared/season';
import { trackDef } from '../../../shared/track';
import { h } from '../dom';
import { teamLogo } from '../teams/teamLogo';
import './season.css';

/** "Race 3 of 8" */
export const roundText = ({ raced, rounds }: SeasonState): string => `Race ${raced + 1} of ${rounds.length}`;

/** "Race 3 of 8: Monza" */
export const nextRaceText = (season: SeasonState): string =>
  `${roundText(season)}: ${trackDef(season.rounds[season.raced]!.trackId).name}`;

const kindOf = ({ cars, speedways }: SeasonState): string => (cars === 'stock' ? 'Stock Car championship' : speedways ? 'Speedway championship' : 'Season');

export function championText(season: SeasonState): string {
  const { speedways, cars, raced, rounds, drivers } = season;
  const name = drivers[0]!.name;
  return raced === rounds.length
    ? `${name} is the ${cars === 'stock' ? 'Stock Car ' : speedways ? 'speedway ' : ''}champion`
    : `${kindOf(season)} ended after ${raced} of ${rounds.length} races, with ${name} in the lead`;
}

export function standingsTable(room: RoomState, rows: readonly Standing[]): HTMLElement {
  const stock = room.season?.cars === 'stock';
  const colour = (teamId: string) => (stock ? stockTeamOf(teamId).colours[0] : room.roster.find((t) => t.id === teamId)?.colours[0]) ?? 'transparent';
  return h(
    'table',
    { className: 'standings' },
    h('thead', {}, h('tr', {}, ...['', 'Name', 'Wins', 'Points'].map((t) => h('th', {}, t)))),
    h(
      'tbody',
      {},
      ...rows.map((s, i) =>
        h(
          'tr',
          {},
          h('td', {}, String(i + 1)),
          h('td', { className: 'standings-name', style: { '--team': colour(s.teamId) } }, h('span', { className: 'with-logo' }, teamLogo(stock ? stockTeamOf(s.teamId).id : s.teamId), stock && s.id === s.teamId ? stockTeamOf(s.teamId).name : s.name)),
          h('td', {}, s.wins ? String(s.wins) : ''),
          h('td', {}, String(s.points)),
        ),
      ),
    ),
  );
}

export function seasonPanel(room: RoomState, season: SeasonState): HTMLElement {
  return h(
    'section',
    { className: 'season' },
    h('h2', {}, season.over ? championText(season) : `${kindOf(season)}: ${season.raced} of ${season.rounds.length} races done`),
    h(
      'div',
      { className: 'season-parts' },
      h(
        'div',
        {},
        h('h3', {}, 'Calendar'),
        h(
          'ol',
          { className: 'calendar' },
          ...season.rounds.map(({ trackId, winner }, i) =>
            h(
              'li',
              { className: i === season.raced && !season.over ? 'next' : '' },
              trackDef(trackId).name,
              h('div', { className: 'small' }, winner ? `Won by ${winner}` : i === season.raced && !season.over ? 'Next' : ''),
            ),
          ),
        ),
      ),
      h('div', {}, h('h3', {}, 'Drivers'), standingsTable(room, season.drivers)),
      h('div', {}, h('h3', {}, 'Teams'), standingsTable(room, season.teams)),
    ),
  );
}

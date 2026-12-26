/** How the season stands: used in the lobby and on the results screen. */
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

export function championText({ speedways, raced, rounds, drivers }: SeasonState): string {
  const name = drivers[0]!.name;
  const what = speedways ? 'Speedway championship' : 'Season';
  return raced === rounds.length
    ? `${name} is the ${speedways ? 'speedway ' : ''}champion`
    : `${what} ended after ${raced} of ${rounds.length} races, with ${name} in the lead`;
}

export function standingsTable(room: RoomState, rows: readonly Standing[]): HTMLElement {
  const colour = (teamId: string) => room.roster.find((t) => t.id === teamId)?.colours[0] ?? 'transparent';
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
          h('td', { className: 'standings-name', style: { '--team': colour(s.teamId) } }, h('span', { className: 'with-logo' }, teamLogo(s.teamId), s.name)),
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
    h('h2', {}, season.over ? championText(season) : `${season.speedways ? 'Speedway championship' : 'Season'}: ${season.raced} of ${season.rounds.length} races done`),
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

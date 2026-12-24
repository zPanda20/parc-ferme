/** Pictures of the teams' cars. `npm run car-pictures` takes them. */
import type { TeamInfo } from '../../../shared/protocol';
import { h } from '../dom';
import type { Look } from '../theme/theme';

const files = import.meta.glob<string>('../../../liveries/pictures/*/*.webp', { eager: true, query: '?url', import: 'default' });

/** `shot`: a folder in liveries/pictures, `name`: a file in it. Without a file there is no picture. */
function picture(shot: string, name: string, className: string, width: number, height: number): HTMLImageElement | null {
  const src = files[`../../../liveries/pictures/${shot}/${name}.webp`];
  // The size keeps its place on the page until the picture is there.
  return src ? h('img', { className, src, width, height, alt: '' }) : null;
}

/** Which pictures a look has: of the car at the top of the lobby, and of every team's car in the list. */
const SHOTS: Partial<Record<Look, { hero: string; team?: string }>> = {
  modern: { hero: 'modern', team: 'top' },
  club: { hero: 'club', team: 'side' },
  retro: { hero: 'grid' },
};

export function heroPicture(look: Look, team: TeamInfo): HTMLImageElement | null {
  const shot = SHOTS[look]?.hero;
  return shot ? picture(shot, shot === 'grid' ? 'start' : team.id, 'lobby-car', 1920, 1000) : null;
}

export function teamPicture(look: Look, team: TeamInfo): HTMLImageElement | null {
  const shot = SHOTS[look]?.team;
  if (!shot) return null;
  return shot === 'top' ? picture(shot, team.id, 'team-car', 200, 507) : picture(shot, team.id, 'team-car', 520, 135);
}

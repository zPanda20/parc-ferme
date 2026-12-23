/** Pictures of the teams' cars. `npm run car-pictures` takes them. */
import type { TeamInfo } from '../../../shared/protocol';
import { h } from '../dom';
import type { Look } from '../theme/theme';

const files = import.meta.glob<string>('../../../liveries/pictures/*/*.webp', { eager: true, query: '?url', import: 'default' });

/** `shot`: a folder in liveries/pictures. A team without a picture gets none. */
function picture(shot: string, team: TeamInfo, className: string, width: number, height: number): HTMLImageElement | null {
  const src = files[`../../../liveries/pictures/${shot}/${team.id}.webp`];
  // The size keeps its place on the page until the picture is there.
  return src ? h('img', { className, src, width, height, alt: '' }) : null;
}

export const carFromAbove = (team: TeamInfo) => picture('top', team, 'car-above', 200, 507);

/** The car as the look shows it. */
export const carPicture = (look: Look, team: TeamInfo) => picture(look, team, 'lobby-car', 1920, 827);

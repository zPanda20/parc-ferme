/** Pictures of the teams' cars. `npm run car-pictures` takes them. */
import type { TeamInfo } from '../../../shared/protocol';
import type { Chassis } from '../../../shared/carSetup';
import { h } from '../dom';
import type { Look } from '../theme/theme';

const files = import.meta.glob<string>('../../../liveries/pictures/**/*.webp', { eager: true, query: '?url', import: 'default' });

/** `shot`: a folder in liveries/pictures, `name`: a file in it. Without a file there is no picture. */
function picture(shot: string, name: string, className: string, width: number, height: number): HTMLImageElement | null {
  const src = files[`../../../liveries/pictures/${shot}/${name}.webp`];
  // The size keeps its place on the page until the picture is there.
  return src ? h('img', { className, src, width, height, alt: '' }) : null;
}

/** Which pictures a look has: of the car at the top of the lobby, of only that car to lay over the title, and of every team's car in the list. */
const SHOTS: Partial<Record<Look, { hero: string; over?: string; team?: string }>> = {
  modern: { hero: 'modern', team: 'top' },
  club: { hero: 'club', team: 'side' },
  retro: { hero: 'grid' },
  glam: { hero: 'glam', over: 'glam-car' },
};

/** The folder with a shot of a chassis. The first ones are of the high downforce car. */
const shotOf = (shot: string, { chassis }: { chassis: Chassis }) => (chassis === 'low-downforce' ? `${shot}/low-downforce` : shot);

/** One of the two cars from the side, in a team's livery, whatever the team drives now. */
export const chassisPicture = (teamId: string, chassis: Chassis): HTMLImageElement | null =>
  picture(shotOf('side', { chassis }), teamId, 'chassis-picture', 520, 135);

export function heroPictures(look: Look, team: TeamInfo): (HTMLImageElement | null)[] {
  const shots = SHOTS[look];
  if (!shots) return [];
  const { hero, over } = shots;
  return [
    hero === 'grid' ? picture(hero, 'start', 'lobby-car', 1920, 1000) : picture(shotOf(hero, team), team.id, 'lobby-car', 1920, 1000),
    over ? picture(shotOf(over, team), team.id, 'lobby-car over', 1920, 1000) : null,
  ];
}

export function teamPicture(look: Look, team: TeamInfo): HTMLImageElement | null {
  const shot = SHOTS[look]?.team;
  if (!shot) return null;
  const [width, height] = shot === 'top' ? [200, 507] : [520, 135];
  return picture(shotOf(shot, team), team.id, 'team-car', width, height);
}

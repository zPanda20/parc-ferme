/** A team's logo. Every screen and every look uses this one, and `teamLogo.css` picks the version for the background. */
import { h } from '../dom';
import './teamLogo.css';

const files = import.meta.glob<string>('../../../liveries/logos/*.svg', { eager: true, query: '?url', import: 'default' });
const fileOf = (teamId: string, on: 'dark' | 'light') => files[`../../../liveries/logos/${teamId}-on-${on}.svg`];

/**
 * The logo, or null for a team without one. The name is always next to it, so screen readers skip it.
 * Set its size with `--logo-size` in the screen's CSS. A look with a light background sets `--logos-on-light`.
 * `badge` puts it on a dark square, for places painted in the team's own colours.
 */
export function teamLogo(teamId: string | null | undefined, style: 'bare' | 'badge' = 'bare'): HTMLElement | null {
  const dark = teamId ? fileOf(teamId, 'dark') : undefined;
  if (!teamId || !dark) return null;
  return h('i', {
    className: `team-logo${style === 'badge' ? ' badge' : ''}`,
    ariaHidden: 'true',
    style: { '--logo-on-dark': `url("${dark}")`, '--logo-on-light': `url("${fileOf(teamId, 'light') ?? dark}")` },
  });
}

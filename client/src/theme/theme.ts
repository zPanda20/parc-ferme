/**
 * Which look each role gets. A look is a class on the screen's root element: its colours, type and
 * shapes are the variables in `looks.css`, and a screen may lay itself out differently for it.
 */
import type { Role } from '../../../shared/roles';
import './looks.css';

/** `plain` is the game's first look, until a role has its own. */
export type Look = 'plain' | 'modern';

const LOOKS: Record<Role, Look> = {
  principal: 'modern',
  driver: 'modern',
  sponsor: 'plain',
  gambler: 'plain',
  governing: 'plain',
  wag: 'plain',
  spectator: 'plain',
};

export const lookFor = (role: Role | undefined): Look => LOOKS[role ?? 'spectator'];
export const lookClass = (look: Look): string => `look-${look}`;

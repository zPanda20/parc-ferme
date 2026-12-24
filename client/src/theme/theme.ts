/**
 * Which look each role gets. A look is a class on the screen's root element: its colours, type and
 * shapes are the variables in `looks.css`, and a screen may lay itself out differently for it.
 */
import type { Role } from '../../../shared/roles';
import './looks.css';

/** `plain` is the game's first look, until a role has its own. `club` is old money, `retro` the old Formula 1 broadcasts. */
export type Look = 'plain' | 'modern' | 'club' | 'retro';

const LOOKS: Record<Role, Look> = {
  principal: 'modern',
  driver: 'modern',
  sponsor: 'club',
  gambler: 'retro',
  governing: 'club',
  wag: 'plain',
  spectator: 'retro',
};

export const lookFor = (role: Role | undefined): Look => LOOKS[role ?? 'spectator'];
export const lookClass = (look: Look): string => `look-${look}`;

/** Looks that keep the race's edges free: one button for all the cameras, and surnames in the order. */
export const isSpare = (look: Look): boolean => look !== 'plain' && look !== 'modern';

/** The seven v1 roles, and the seats people sit in. */

export const ROLES = ['principal', 'driver', 'sponsor', 'gambler', 'governing', 'wag', 'spectator'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_NAMES: Record<Role, string> = {
  principal: 'Team principal',
  driver: 'Driver',
  sponsor: 'Sponsor',
  gambler: 'Gambler',
  governing: 'Governing body',
  wag: 'WAG',
  spectator: 'Spectator',
};

/**
 * One place in the game world. An empty seat is run by the AI.
 * Spectators have no seat: anyone in the room without a seat is a spectator.
 */
export interface Seat {
  /** Stable id: `driver:<driverId>`, `principal:<teamId>`, `sponsor:1`... */
  id: string;
  role: Exclude<Role, 'spectator'>;
  /** What to show: the driver's, team's or sponsor's name. */
  label: string;
  teamId?: string;
  driverId?: string;
  /** Who sits here; null means AI. */
  playerId: string | null;
}

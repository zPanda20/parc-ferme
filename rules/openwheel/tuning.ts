/**
 * The numbers that differ between the kinds of car that race on these rules. The open-wheel cars use
 * them as they stand in config/, and rules/stock brings its own.
 */
import type { Race } from 'race-manager-3d-engine';
import { BATTLES } from '../../config/battles';
import { CONTACT } from '../../config/contact';
import { OVAL_GRIP } from '../../config/ovals';
import { SLIPSTREAM } from '../../config/overtaking';
import { SPACING } from '../../config/spacing';

export interface Tuning {
  battles: typeof BATTLES;
  contact: typeof CONTACT;
  ovalGrip: typeof OVAL_GRIP;
  slipstream: typeof SLIPSTREAM;
  spacing: typeof SPACING;
}

const OPEN_WHEEL: Tuning = { battles: BATTLES, contact: CONTACT, ovalGrip: OVAL_GRIP, slipstream: SLIPSTREAM, spacing: SPACING };

/** Rules that bring numbers of their own have them in `tuning`. */
export const tuningOf = (race: Race): Tuning => (race.rules as { tuning?: Tuning }).tuning ?? OPEN_WHEEL;

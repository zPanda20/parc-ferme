/** How our TV director differs from the engine's: more from high up, and nothing from on board. */
import { DIRECTOR, type DirectorConfig, type KindTuning } from 'race-manager-3d-engine/director';

/** Added to the helicopter's score, and what the view from straight above gets of that. */
const HELI_BONUS = 0.15;
const TOP_SHARE = 0.85;

function fromAbove({ cams, ...kind }: KindTuning): KindTuning {
  const { roof: _roof, ...rest } = cams;
  if (rest.heli === undefined) return { ...kind, cams: rest };
  const heli = rest.heli + HELI_BONUS;
  return { ...kind, cams: { ...rest, heli, top: heli * TOP_SHARE } };
}

export const TV: DirectorConfig = {
  ...DIRECTOR,
  moments: Object.fromEntries(Object.entries(DIRECTOR.moments).map(([name, kind]) => [name, fromAbove(kind)])),
};

/** How our TV director differs from the engine's: more from high up, nothing from on board, a stronger liking for the front, and it knows our own events. */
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

/** A dive bomb: from the braking point until it has worked or not. */
const DIVE: KindTuning = { score: 6, lead: 1, tail: 5, cams: { trackside: 1, heli: 0.9, top: 0.7, chase: 0.6 } };
/** A stop is worth a look, but not more than a fight on the track. */
const PIT_STOP: KindTuning = { score: 4, lead: 2, tail: 4, cams: { pit: 1, chase: 0.6, heli: 0.5 } };

/**
 * Everything counts for more near the front: x (1 + this / position). The engine has 0.6. From about 1.5
 * any fight for the lead beats every fight at the back, however close that one is.
 */
const FRONT_BONUS = 1.2;

export const TV: DirectorConfig = {
  ...DIRECTOR,
  shots: { ...DIRECTOR.shots, frontBonus: FRONT_BONUS },
  moments: {
    ...Object.fromEntries(Object.entries({ ...DIRECTOR.moments, 'pit-stop': PIT_STOP }).map(([name, kind]) => [name, fromAbove(kind)])),
    dive: DIVE,
  },
  events: {
    ...DIRECTOR.events,
    dive: (event, add) => add('dive', event.t, event.cars[0]!, { rival: event.cars[1]!, ahead: event.cars[1]!, behind: event.cars[0]! }),
    'pit-stop': (event, add) => add('pit-stop', event.t, event.cars[0]!),
  },
};

/**
 * What a team's choice of chassis and engine does: every number to tune is here. Change one, run
 * `npm run cars` before and after, and raise `version` in rules/openwheel/index.ts, because the same
 * race now comes out differently. No car should be the best everywhere, and over all the circuits but
 * the ovals they should come out about even. Luke wants the ovals lopsided: they are nearly all top speed.
 *
 * Everything is a share, next to a car in between.
 */
import type { Chassis, Engine } from '../shared/carSetup';

export const CHASSIS_EFFECT: Record<Chassis, ChassisEffect> = {
  'high-downforce': { slow: 0.004, fast: 0.013, top: -0.012, tow: 0.05 },
  'low-downforce': { slow: -0.004, fast: -0.013, top: 0.012, tow: -0.05 },
};

export const ENGINE_EFFECT: Record<Engine, EngineEffect> = {
  v10: { push: 0.021, top: -0.008, wear: -0.04 },
  v12: { push: -0.021, top: 0.008, wear: 0.04 },
};

/**
 * Until there is qualifying, the grid reckons with the car too: roughly what a chassis or an engine gains
 * over a lap of 90 s, from the share of the lap that is corners. `fixed` is on a circuit without any, and
 * `corners` is added to it on one with nothing else (s). The low-downforce chassis and the V12 lose as much.
 * Both are fitted to the lap times of `npm run cars`, so do that again after changing anything above.
 */
export const GRID = {
  'high-downforce': { fixed: -0.8, corners: 1.6 },
  v10: { fixed: -0.39, corners: 0.75 },
  /**
   * What a second is worth, in points of a driver's pace out of 100. Luck is worth up to 20. A second from
   * the driver is worth about 20, but with that here the wrong car would never score on a twisty circuit.
   */
  perSecond: 6,
};

interface ChassisEffect {
  /** Speed in slow corners, and in the fastest ones, where the air presses harder. In between it changes evenly. */
  slow: number;
  fast: number;
  /** Top speed. */
  top: number;
  /** How strong a tow it gives the cars behind it: more drag, a bigger hole in the air. */
  tow: number;
}

interface EngineEffect {
  /** How hard it accelerates. Weight counts here too. */
  push: number;
  top: number;
  /** How fast the tyres wear: a heavier car wears them faster. */
  wear: number;
}

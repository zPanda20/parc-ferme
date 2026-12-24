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

/** How open-wheel drivers keep clear of the car ahead: see rules/openwheel/spacing.ts. */
export const SPACING = {
  /** How far ahead a driver judges it (s). Shorter means more contact. */
  lookAhead: 0.5,
  /** Room they try to keep, nose to tail and side to side (m). */
  tail: 0.8,
  side: 0.25,
  /** How hard they count on braking on a dry road (m/s²), before downforce: the faster a car goes, the harder it can brake. */
  brake: 12,
  /** How much slower than a car alongside they go when the two are closing in (m/s). */
  yield: 2.5,
};

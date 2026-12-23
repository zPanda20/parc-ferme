/**
 * How drivers race side by side: every number to tune is here. Change one, run `npm run drama` before
 * and after, and raise `version` in rules/openwheel/index.ts, because the same race now comes out differently.
 */
export const BATTLES = {
  /** Two cars this near, middle to middle along the road, are side by side (m). A car is 5 m long. */
  alongside: 6,
  /** Room each driver leaves the other: from the middle of one car to the middle of the other (m). A car is 2 m wide. */
  room: 3,
  /** Extra room from a careful driver (m). */
  cleanRoom: 0.2,
  /**
   * The inside of a bend is the shorter way round, but the tighter one. This share of what the inside
   * car would gain is lost to its slower corner. 1: neither side gains. Less: the inside wins ground.
   */
  tighter: 0.8,
  /** How much a driver's speed through a bend differs from one battle bend to the next (share, about the most). */
  nerve: 0.02,
  /** A driver who is this far behind (m) when the braking starts backs out, lifting by this share, and tucks in. */
  beaten: 3.6,
  lift: 0.06,
  /** A driver who loses a place, or backs out, tries to answer for this long (s), from this close behind (m). */
  answerFor: 15,
  answerFrom: 16,
};

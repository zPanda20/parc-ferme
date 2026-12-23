/** What drivers are good at, and what makes them different. Everybody may see it. */

/** From 1 to 20. 15 is an average driver, except for aggression, where 12 is. */
export const SKILLS = ['cornering', 'braking', 'control', 'smoothness', 'consistency', 'composure', 'aggression'] as const;
export type Skill = (typeof SKILLS)[number];
export type Skills = Record<Skill, number>;

export const TRAITS = ['hotlapper', 'bottlejob', 'tyre-whisperer', 'overtake-artist', 'cautious', 'crash-happy', 'nervous', 'rainmaster'] as const;
export type Trait = (typeof TRAITS)[number];
/** The most one driver can have. */
export const MOST_TRAITS = 2;

/** How much each skill counts for a driver's pace. */
const PACE: Partial<Skills> = { cornering: 0.35, braking: 0.25, control: 0.25, smoothness: 0.15 };

/** How quick a driver is over a lap, from 1 to 20. */
export const paceOf = (skills: Skills): number => SKILLS.reduce((sum, skill) => sum + (PACE[skill] ?? 0) * skills[skill], 0);

/** The skills of a driver who is nothing special. */
export const averageSkills = (pace = 15, consistency = 15): Skills => ({
  cornering: pace,
  braking: pace,
  control: pace,
  smoothness: pace,
  consistency,
  composure: 15,
  aggression: 12,
});

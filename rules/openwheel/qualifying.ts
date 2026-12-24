/**
 * One-shot qualifying: every car drives an out lap and one flying lap, alone on the road, and the
 * flying laps make the grid. It runs before the race, on the same simulation.
 */
import { Track } from 'race-manager-3d-engine';
import { TRAIT } from '../../config/drivers';
import { COMPOUNDS, F, TICK_RATE, type Compound, type RaceEntry, type RaceSetup } from '../../shared/race';
import type { RaceSim } from '../../shared/liveRace';
import type { Skill, Skills } from '../../shared/drivers';
import { trackDef } from '../../shared/track';
import { rainAtShare } from '../../shared/weather';
import { TYRES, waterGrip } from './tyres';

/** Lap 1 is the out lap, from the grid. This one counts. */
const FLYING = 2;
/** Each car has luck of its own: seeds this far apart. */
const NEXT_SEED = 0x9e3779b9;

/** The skills that make a lap quick. */
const PACE_SKILLS = ['cornering', 'braking', 'control', 'smoothness'] as const satisfies readonly Skill[];

/** The quickest tyres for one lap with this much water on the road. */
export const oneLapTyre = (water: number): Compound => {
  const grip = (c: Compound) => TYRES[c].grip * Math.sqrt(waterGrip(c, water));
  return COMPOUNDS.reduce((a, b) => (grip(b) > grip(a) ? b : a));
};

/** Hotlappers find something extra when one lap counts, and bottlejobs lose it. In the race they are themselves again. */
export function oneLapSkills({ skills, traits }: Pick<RaceEntry, 'skills' | 'traits'>): Skills {
  const extra = (traits.includes('hotlapper') ? TRAIT.hotlapper.oneLap : 0) + (traits.includes('bottlejob') ? TRAIT.bottlejob.oneLap : 0);
  if (!extra) return skills;
  return { ...skills, ...Object.fromEntries(PACE_SKILLS.map((skill) => [skill, Math.max(1, skills[skill] + extra)])) };
}

/** Its flying lap (s), or null if it never finished one. */
async function flyingLap(sim: RaceSim, setup: RaceSetup, entry: RaceEntry, seed: number, lapLength: number): Promise<number | null> {
  const { trackId, weather } = setup;
  const water = weather?.water ?? 0;
  const race = await sim.create({
    seed,
    trackId,
    // It never gets to the end of the last one.
    laps: FLYING + 1,
    // The road is as wet for everyone as it is at the start of the race.
    weather: weather ? { rain: [[0, rainAtShare(weather, 0)]], water, drift: 0 } : null,
    entries: [{ ...entry, skills: oneLapSkills(entry), strategy: { start: oneLapTyre(water), stops: [] } }],
  });
  const frame = new Float32Array(race.info.stride);
  /** When it began its flying lap, and the one after. */
  const crossed: number[] = [];
  while (crossed.length < 2 && !race.finished) {
    race.step([]);
    // Frames are up to date on even ticks.
    if (race.tick % 2) continue;
    race.writeFrame(frame);
    if (frame[F.lap]! < FLYING + crossed.length) continue;
    // It crossed the line a moment ago: a lap counts to the thousandth, not to the tick.
    const past = frame[F.progress]! - (frame[F.lap]! - 1) * lapLength;
    crossed.push(race.tick / TICK_RATE - past / Math.max(1, frame[F.speed]!));
  }
  race.dispose();
  return crossed.length < 2 ? null : Math.round((crossed[1]! - crossed[0]!) * 1000) / 1000;
}

/**
 * The same race with its grid: quickest first, each entry with its time. `setup.entries` is the order
 * in which they go out. Whoever set a time first keeps the place from someone who only equals it, and
 * cars without a time start at the back.
 */
export async function qualify(sim: RaceSim, setup: RaceSetup): Promise<RaceSetup> {
  const entries: RaceEntry[] = [];
  const { lapLength } = new Track(trackDef(setup.trackId));
  for (const [i, entry] of setup.entries.entries())
    entries.push({ ...entry, qualifying: await flyingLap(sim, setup, entry, (setup.seed + (i + 1) * NEXT_SEED) >>> 0, lapLength) });
  return { ...setup, entries: entries.sort((a, b) => (a.qualifying ?? Infinity) - (b.qualifying ?? Infinity) || 0) };
}

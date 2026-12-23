/** Tyres and pit stops in words. */
import { COMPOUNDS, TYRE_CHANNEL, WEAR_CHANNEL, type Compound, type PitPlan } from '../../../shared/race';
import { sampleChannel, type TimelineView } from 'race-manager-3d-engine';

export const TYRE_NAMES: Record<Compound, string> = {
  soft: 'Soft',
  medium: 'Medium',
  hard: 'Hard',
  intermediate: 'Intermediate',
  wet: 'Wet',
};

export const tyreOf = (race: TimelineView, time: number, car: number): Compound =>
  COMPOUNDS[sampleChannel(race, time, car, TYRE_CHANNEL)]!;

export function wearText(race: TimelineView, time: number, car: number): string {
  const wear = sampleChannel(race, time, car, WEAR_CHANNEL);
  return wear >= 1 ? 'worn out' : `${Math.round(wear * 100)}% worn`;
}

/** `lap`: the one the car is on. */
export function planText(plan: PitPlan | null, lap: number): string {
  if (!plan) return 'No stop planned';
  const when = plan.lap <= lap ? 'this lap' : `lap ${plan.lap}`;
  return `${plan.called ? 'Called in' : 'Crew plans a stop'} ${when}: ${TYRE_NAMES[plan.tyre].toLowerCase()}`;
}

/** The latest news of the race, newest first. */
import type { Compound, RaceEvent, RaceSetup } from '../../../shared/race';
import type { DamagePart } from '../../../shared/damage';
import { h } from '../dom';
import { teamLogo } from '../teams/teamLogo';
import { damageNews } from './damageText';
import { TYRE_NAMES } from './tyreText';

const KEEP = 7;
/** Contact slower than this (m/s) isn't news. */
const HARD_HIT = 5;

export const lapTime = (seconds: number): string => {
  const ms = Math.round(seconds * 1000);
  const rest = ((ms % 60_000) / 1000).toFixed(3);
  return ms >= 60_000 ? `${Math.floor(ms / 60_000)}:${rest.padStart(6, '0')}` : rest;
};

const FAILURES: Record<string, string> = { puncture: 'puncture', engine: 'engine trouble', retired: 'out of the race' };

/** What to say about an event, or null for nothing. */
function describe(event: RaceEvent, setup: RaceSetup): string | null {
  const name = (i: number) => setup.entries[event.cars[i]!]?.name ?? '';
  switch (event.type) {
    case 'lights-out':
      return 'Lights out!';
    case 'spin':
      return `${name(0)} spins`;
    case 'off':
      return `${name(0)} goes off`;
    case 'barrier':
      return (event.value ?? 0) >= HARD_HIT ? `${name(0)} hits the barrier` : null;
    case 'contact':
      return (event.value ?? 0) >= HARD_HIT ? `${name(0)} hits ${name(1)}` : null;
    case 'damage': {
      const news = damageNews(event.note as DamagePart, event.value ?? 0);
      return news && `${name(0)}: ${news}`;
    }
    case 'failure':
      return `${name(0)}: ${FAILURES[event.note ?? ''] ?? 'trouble'}`;
    case 'penalty':
      return `${name(0)}: ${event.value} s penalty${event.note ? `, ${event.note}` : ''}`;
    case 'jump-start':
      return `${name(0)} jumps the start: ${event.value} s penalty`;
    case 'stall':
      return `${name(0)} stalls on the grid`;
    case 'overtake':
      return `${name(0)} passes ${name(1)} for P${event.value}`;
    case 'dive':
      return `${name(0)} dives up the inside of ${name(1)}!`;
    case 'fastest-lap':
      return `Fastest lap: ${name(0)}, ${lapTime(event.value ?? 0)}`;
    case 'finish':
      return event.value === 1 ? `${name(0)} wins!` : null;
    case 'pit-stop': {
      const tyres = TYRE_NAMES[event.note as Compound].toLowerCase();
      return `${name(0)} stops for ${event.value!.toFixed(1)} s: ${tyres} tyres`;
    }
    case 'command':
      if (event.command?.type === 'dive') return event.command.value === 'next' ? `${name(0)} is told to dive at the next chance` : null;
      if (event.command?.type === 'pit') {
        const { value } = event.command;
        return value === 'stay' ? `${name(0)} is told to stay out` : `${name(0)} is called in for ${value} tyres`;
      }
      return `${name(0)} switches to ${event.command?.value}`;
    default:
      return null;
  }
}

export class Feed {
  readonly element = h('ol', { className: 'feed' });

  constructor(private readonly setup: RaceSetup) {}

  add(event: RaceEvent): void {
    const text = describe(event, this.setup);
    if (text) this.tell(event, text);
  }

  /** News in someone else's words. */
  tell(event: RaceEvent, text: string): void {
    const item = h('li', { className: `feed-${event.type}` }, teamLogo(this.setup.entries[event.cars[0]!]?.teamId), h('span', { className: 'feed-text' }, text), h('span', { className: 'small' }, `tick ${event.tick}`));
    this.element.prepend(item);
    while (this.element.children.length > KEEP) this.element.lastElementChild!.remove();
  }
}

/** The captions of the retro broadcast look: the fight in the picture, and the fastest lap. */
import type { RaceEvent, Standing } from 'race-manager-3d-engine';
import type { RaceSetup } from '../../../shared/race';
import { h } from '../dom';
import { teamLogo } from '../teams/teamLogo';
import { lapTime } from './feed';
import { battleOf } from './gaps';

/** A gap larger than this (s) is no fight. */
const CLOSE = 2;

/** "C. Venn" */
const initialed = (name: string) => name.replace(/^(\S)\S* /, '$1. ');

export class Captions {
  readonly battle = h('ol', { className: 'battle', hidden: true });
  readonly fastest = h('div', { className: 'fastest', hidden: true });
  private shown = '';

  constructor(private readonly setup: RaceSetup) {}

  /** `followed`: the car in the picture. */
  update(order: readonly Standing[], followed: number): void {
    const fight = battleOf(order, followed, CLOSE);
    this.battle.hidden = !fight;
    if (!fight) return;
    const { ahead, behind } = fight;
    const gap = `+${fight.gap.toFixed(1)}`;
    const now = [ahead.car, ahead.position, behind.car, behind.position, gap].join();
    if (now === this.shown) return;
    this.shown = now;
    const line = ({ car, position }: Standing, ...more: HTMLElement[]) => {
      const { name, teamId } = this.setup.entries[car]!;
      return h('li', {}, h('i', {}, String(position)), h('span', { className: 'battle-name' }, teamLogo(teamId), initialed(name)), ...more);
    };
    this.battle.replaceChildren(line(ahead), line(behind, h('b', {}, gap)));
  }

  /** Any event of the race; only fastest laps change something. */
  add({ type, cars, value }: RaceEvent): void {
    if (type !== 'fastest-lap' || !value) return;
    this.fastest.replaceChildren(h('p', {}, 'Fastest lap'), h('p', {}, h('span', {}, initialed(this.setup.entries[cars[0]!]!.name)), ` ${lapTime(value)}`));
    this.fastest.hidden = false;
  }
}

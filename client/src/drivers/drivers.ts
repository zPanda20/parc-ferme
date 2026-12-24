/** Drivers' skills and traits: a card for one driver, and a table of everyone in the race. */
import { paceOf, SKILLS, type Skill, type Trait } from '../../../shared/drivers';
import type { DriverInfo } from '../../../shared/protocol';
import { h } from '../dom';
import { teamLogo } from '../teams/teamLogo';
import './drivers.css';

/** What each skill does, for someone who hovers over it. */
const SKILL_TEXT: Record<Skill, [name: string, does: string]> = {
  cornering: ['Cornering', 'Speed through the middle of slow and medium corners'],
  braking: ['Braking', 'Brakes later into corners, and attacks better'],
  control: ['Control', 'Gets out of corners faster, spins less, and is better in the rain'],
  smoothness: ['Smoothness', 'Speed through fast bends, and tyres that last longer'],
  consistency: ['Consistency', 'Every lap about as fast as the last, with fewer mistakes'],
  composure: ['Composure', 'Stays calm with another car close behind'],
  aggression: ['Aggression', 'Tries more passes and defends harder, but makes more mistakes. Neither high nor low is better'],
};

const TRAIT_TEXT: Record<Trait, [name: string, does: string]> = {
  hotlapper: ['Hotlapper', 'Quicker when one lap counts: in qualifying'],
  bottlejob: ['Bottlejob', 'Slower when one lap counts: in qualifying'],
  'tyre-whisperer': ['Tyre whisperer', 'Tyres last about 10% longer'],
  'overtake-artist': ['Overtake artist', 'Brakes later with a car to pass, and tries more passes'],
  cautious: ['Cautious', 'Leaves more room and makes fewer mistakes, but attacks less'],
  'crash-happy': ['Crash happy', 'Makes more mistakes close to other cars'],
  nervous: ['Nervous', 'Slower and more easily rattled while leading'],
  rainmaster: ['Rainmaster', 'Faster on a wet road'],
};

const MOST = 20;

const traitTags = (traits: readonly Trait[]) =>
  traits.map((trait) => h('span', { className: 'trait', title: TRAIT_TEXT[trait][1] }, TRAIT_TEXT[trait][0]));

export function driverCard({ name, teamId, skills, traits }: Pick<DriverInfo, 'name' | 'teamId' | 'skills' | 'traits'>): HTMLElement {
  return h(
    'section',
    { className: 'driver-card' },
    h('h3', { className: 'with-logo' }, teamLogo(teamId), name),
    h(
      'dl',
      {},
      ...SKILLS.map((skill) =>
        h(
          'div',
          { title: SKILL_TEXT[skill][1] },
          h('dt', {}, SKILL_TEXT[skill][0]),
          h('dd', {}, h('span', { className: 'skill-bar' }, h('i', { style: { width: `${(100 * skills[skill]) / MOST}%` } })), h('b', {}, String(skills[skill]))),
        ),
      ),
    ),
    traits.length > 0 &&
      h('ul', {}, ...traits.map((trait) => h('li', {}, h('b', {}, TRAIT_TEXT[trait][0]), ` ${TRAIT_TEXT[trait][1]}.`))),
  );
}

/** Everyone in the race side by side, the quickest first. `mine`: the driver ids to mark. */
export function openDrivers(drivers: readonly DriverInfo[], teamName: (teamId: string) => string, mine: readonly string[] = []): void {
  const pace = (d: DriverInfo) => paceOf(d.skills);
  const head = (text: string, title: string) => h('th', { scope: 'col', title }, text);
  const dialog = h(
    'dialog',
    { className: 'drivers' },
    h('header', {}, h('h2', {}, 'Drivers'), h('button', { className: 'primary', onclick: () => dialog.close() }, 'Done')),
    h('p', { className: 'small' }, 'Skills go from 1 to 20. 15 is average, and for aggression 12 is.'),
    h(
      'div',
      { className: 'drivers-table' },
      h(
        'table',
        {},
        h(
          'thead',
          {},
          h(
            'tr',
            {},
            h('th', { scope: 'col' }, 'Driver'),
            head('Pace', 'How quick they are over a lap: cornering, braking, control and smoothness together'),
            ...SKILLS.map((skill) => head(...SKILL_TEXT[skill])),
            h('th', { scope: 'col' }, 'Traits'),
          ),
        ),
        h(
          'tbody',
          {},
          ...[...drivers]
            .sort((a, b) => pace(b) - pace(a))
            .map((d) =>
              h(
                'tr',
                { className: mine.includes(d.id) ? 'mine' : '' },
                h('th', { scope: 'row' }, teamLogo(d.teamId), d.name, h('span', { className: 'small' }, teamName(d.teamId))),
                h('td', {}, h('b', {}, pace(d).toFixed(1))),
                ...SKILLS.map((skill) => h('td', {}, String(d.skills[skill]))),
                h('td', { className: 'drivers-traits' }, ...traitTags(d.traits)),
              ),
            ),
        ),
      ),
    ),
  );
  dialog.setAttribute('aria-label', 'Drivers');
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
}

/** The short running order: every car on a line, as far apart as the gaps between them in seconds. */
import type { Standing } from 'race-manager-3d-engine';
import type { RaceSetup } from '../../../shared/race';
import { h } from '../dom';
import { teamLogo } from '../teams/teamLogo';
import { placeMarks } from './gaps';

export class GapRibbon {
  readonly element: HTMLElement;
  private readonly line = h('div', { className: 'gap-line' });
  private readonly marks: HTMLElement[];
  private readonly ticks = [0.25, 0.5, 0.75, 1].map((at) => h('span', { className: 'gap-tick', style: { left: `${at * 100}%` } }));
  private readonly rest = h('span', { className: 'gap-rest small' });

  constructor(
    setup: RaceSetup,
    colours: readonly (readonly [string, string])[],
    private readonly mine: ReadonlySet<number>,
    follow: (car: number) => void,
  ) {
    this.marks = setup.entries.map((entry, car) =>
      h(
        'button',
        { className: `gap-mark${mine.has(car) ? ' mine' : ''}`, title: `Follow ${entry.name}`, style: { '--team': colours[car]![0] }, onclick: () => follow(car) },
        teamLogo(entry.teamId),
        h('span', {}, entry.code),
      ),
    );
    this.line.append(...this.ticks, ...this.marks);
    this.element = h('div', { className: 'gap-ribbon' }, this.line, this.rest);
  }

  update(order: readonly Standing[]): void {
    const width = this.line.clientWidth;
    if (!width) return; // Switched off, or a look without it.
    const { span, marks, behind } = placeMarks(order, width, this.mine);
    const shown = new Set(marks.map((m) => m.car));
    this.marks.forEach((mark, car) => (mark.hidden = !shown.has(car)));
    for (const { car, at, row } of marks) {
      const mark = this.marks[car]!;
      mark.style.left = `${(at * 100).toFixed(2)}%`;
      mark.dataset.row = String(row ?? 'none');
    }
    this.ticks.forEach((tick, i) => (tick.textContent = `${(span * (i + 1)) / 4} s`));
    this.rest.textContent = behind ? `${behind} further back` : '';
  }
}

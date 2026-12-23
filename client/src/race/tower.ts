/** The timing tower: everyone in race order. Click a car to follow it. */
import { sampleChannel, standingsAt, type Standing, type TimelineView } from 'race-manager-3d-engine';
import { DAMAGE_CHANNEL, decodeDamage } from '../../../shared/damage';
import { MODE_CHANNEL, MODES, type Mode, type RaceSetup } from '../../../shared/race';
import { h } from '../dom';
import { brokenParts } from './damageText';

const MODE_LETTER: Record<Mode, string> = { push: 'P', balanced: 'B', save: 'S' };

interface Row {
  row: HTMLElement;
  place: HTMLElement;
  gap: HTMLElement;
  damage: HTMLElement;
  mode: HTMLElement;
}

export class Tower {
  readonly element: HTMLElement;
  private readonly rows: Row[];

  constructor(
    setup: RaceSetup,
    colours: readonly (readonly [string, string])[],
    mine: ReadonlySet<number>,
    follow: (car: number) => void,
  ) {
    this.rows = setup.entries.map((entry, car) => {
      const place = h('span', { className: 'place' });
      const gap = h('span', { className: 'gap' });
      const damage = h('span', { className: 'damage' });
      const mode = h('span', { className: 'mode' });
      const row = h(
        'button',
        {
          className: `tower-row${mine.has(car) ? ' mine' : ''}`,
          title: `Follow ${entry.name}`,
          style: { '--team': colours[car]![0] },
          onclick: () => follow(car),
        },
        place,
        h('b', {}, entry.code),
        damage,
        gap,
        mode,
      );
      row.dataset.driver = entry.driverId;
      return { row, place, gap, damage, mode };
    });
    this.element = h('div', { className: 'tower' }, ...this.rows.map((r) => r.row));
  }

  update(race: TimelineView, time: number, followed: number): void {
    standingsAt(race, time).forEach((standing, i) => {
      const { car } = standing;
      const { row, place, gap, damage, mode } = this.rows[car]!;
      const current = MODES[sampleChannel(race, time, car, MODE_CHANNEL)]!;
      row.style.order = String(i);
      row.classList.toggle('followed', car === followed);
      row.classList.toggle('out', standing.retired);
      place.textContent = String(i + 1);
      gap.textContent = gapText(standing);
      const { worst, text } = brokenParts(decodeDamage(sampleChannel(race, time, car, DAMAGE_CHANNEL)));
      damage.dataset.level = String(worst);
      damage.title = text;
      mode.textContent = MODE_LETTER[current];
      mode.title = current;
      mode.dataset.mode = current;
    });
  }
}

function gapText({ position, finished, retired, gap }: Standing): string {
  if (retired) return 'Out';
  if (position === 1) return finished ? 'Winner' : 'Leader';
  if (gap !== null) return `+${gap.toFixed(1)}`;
  return finished ? 'Finished' : '';
}

/** The timing tower: everyone in race order. Click a car to follow it. */
import { sampleChannel, type Standing, type TimelineView } from 'race-manager-3d-engine';
import { TYRE_COLOURS } from '../../../assets/cars/tyres';
import { DAMAGE_CHANNEL, decodeDamage } from '../../../shared/damage';
import { MODE_CHANNEL, MODES, type Mode, type RaceSetup } from '../../../shared/race';
import { h } from '../dom';
import { teamLogo } from '../teams/teamLogo';
import { brokenParts } from './damageText';
import { TYRE_NAMES, tyreOf, wearText } from './tyreText';

/** The short order has this many cars, and the player's own. */
const SHORT = 6;

const MODE_LETTER: Record<Mode, string> = { push: 'P', balanced: 'B', save: 'S' };

interface Row {
  row: HTMLElement;
  place: HTMLElement;
  gap: HTMLElement;
  damage: HTMLElement;
  mode: HTMLElement;
  tyre: HTMLElement;
}

export class Tower {
  readonly element: HTMLElement;
  private readonly rows: Row[];

  constructor(
    setup: RaceSetup,
    colours: readonly (readonly [string, string])[],
    private readonly mine: ReadonlySet<number>,
    follow: (car: number) => void,
    /** Surnames instead of three letters. */
    surnames = false,
  ) {
    this.rows = setup.entries.map((entry, car) => {
      const place = h('span', { className: 'place' });
      const gap = h('span', { className: 'gap' });
      const damage = h('span', { className: 'damage' });
      const mode = h('span', { className: 'mode' });
      const tyre = h('span', { className: 'tyre' });
      const row = h(
        'button',
        {
          className: `tower-row${mine.has(car) ? ' mine' : ''}`,
          title: `Follow ${entry.name}`,
          style: { '--team': colours[car]![0] },
          onclick: () => follow(car),
        },
        place,
        teamLogo(entry.teamId),
        h('b', {}, surnames ? entry.name.slice(entry.name.lastIndexOf(' ') + 1) : entry.code),
        damage,
        gap,
        tyre,
        mode,
      );
      row.dataset.driver = entry.driverId;
      return { row, place, gap, damage, mode, tyre };
    });
    this.element = h('div', { className: 'tower' }, ...this.rows.map((r) => r.row));
  }

  update(race: TimelineView, time: number, order: readonly Standing[], followed: number): void {
    order.forEach((standing, i) => {
      const { car } = standing;
      const { row, place, gap, damage, mode, tyre } = this.rows[car]!;
      const current = MODES[sampleChannel(race, time, car, MODE_CHANNEL)]!;
      row.style.order = String(i);
      row.classList.toggle('followed', car === followed);
      row.classList.toggle('out', standing.retired);
      row.classList.toggle('far', i >= SHORT && !this.mine.has(car));
      // The shortest order of all: only the three leaders.
      row.classList.toggle('off-podium', i >= 3);
      place.textContent = String(i + 1);
      gap.textContent = gapText(standing);
      const { worst, text } = brokenParts(decodeDamage(sampleChannel(race, time, car, DAMAGE_CHANNEL)));
      damage.dataset.level = String(worst);
      damage.title = text;
      const compound = tyreOf(race, time, car);
      tyre.textContent = TYRE_NAMES[compound][0]!;
      tyre.title = `${TYRE_NAMES[compound]} tyres, ${wearText(race, time, car)}`;
      tyre.style.setProperty('--tyre', TYRE_COLOURS[compound]);
      mode.textContent = MODE_LETTER[current];
      mode.title = current;
      mode.dataset.mode = current;
    });
  }
}

function gapText({ position, finished, retired, gap, onBranch }: Standing): string {
  if (retired) return 'Out';
  if (onBranch) return 'Pits';
  if (position === 1) return finished ? 'Winner' : 'Leader';
  if (gap !== null) return `+${gap.toFixed(1)}`;
  return finished ? 'Finished' : '';
}

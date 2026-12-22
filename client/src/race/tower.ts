/** The timing tower: everyone in race order. Click a car to follow it. */
import { F, FRAME_STRIDE, MODES, type Mode, type RaceSetup } from '../../../shared/race';
import { h } from '../dom';

const MODE_LETTER: Record<Mode, string> = { push: 'P', balanced: 'B', save: 'S' };

interface Row {
  row: HTMLElement;
  place: HTMLElement;
  gap: HTMLElement;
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
        gap,
        mode,
      );
      row.dataset.driver = entry.driverId;
      return { row, place, gap, mode };
    });
    this.element = h('div', { className: 'tower' }, ...this.rows.map((r) => r.row));
  }

  update(frame: Float32Array, order: readonly number[], finishers: readonly number[], followed: number): void {
    const progress = (car: number) => frame[car * FRAME_STRIDE + F.progress]!;
    const leader = order[0]!;
    order.forEach((car, i) => {
      const { row, place, gap, mode } = this.rows[car]!;
      const speed = Math.max(20, frame[car * FRAME_STRIDE + F.speed]!);
      const current = MODES[frame[car * FRAME_STRIDE + F.mode]!]!;
      row.style.order = String(i);
      row.classList.toggle('followed', car === followed);
      place.textContent = String(i + 1);
      gap.textContent = finishers.includes(car)
        ? 'Finished'
        : i === 0
          ? 'Leader'
          : `+${Math.max(0, (progress(leader) - progress(car)) / speed).toFixed(1)}`;
      mode.textContent = MODE_LETTER[current];
      mode.title = current;
      mode.dataset.mode = current;
    });
  }
}

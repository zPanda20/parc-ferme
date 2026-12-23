/** The strategy chart: laps across, tyre life down, with the stops and their pit windows. */
import type { DryCompound } from '../../../shared/race';
import type { PlannedStop } from '../../../shared/strategy';
import { TYRE_COLOURS } from '../../../assets/cars/tyres';
import { h } from '../dom';
import { TYRE_LETTERS } from './plans';

/** The bottom of the chart: this far past worn out (1). From 1 on tyres go off quickly. */
const DEEPEST = 1.4;
const NS = 'http://www.w3.org/2000/svg';

/** One set of tyres, from its first lap to its last. */
export interface ChartSet {
  tyre: DryCompound;
  from: number;
  to: number;
  /** How worn it is at the first lap and at the last. */
  wear: number;
  worn: number;
  /** The set before it goes on: only its wear is another. */
  same?: boolean;
}

export interface ChartData {
  laps: number;
  sets: ChartSet[];
  stops: PlannedStop[];
  /** One for each stop. */
  windows: { from: number; to: number }[];
  /** During a race: laps done, and how worn the tyres really were, as [lap, wear]. A new set starts a new line. */
  now?: number;
  trace?: [number, number][][];
}

export interface ChartActions {
  /** A stop is dragged to this lap. `done`: let go of. */
  move(stop: number, lap: number, done: boolean): void;
}

function svg(tag: string, attributes: Record<string, string | number>, ...children: SVGElement[]): SVGElement {
  const element = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  element.append(...children);
  return element;
}

/** Every 1, 2, 5... laps, so that about ten fit. */
export function lapMarks(laps: number): number[] {
  const step = [1, 2, 5, 10, 20].find((n) => laps / n <= 10) ?? 50;
  return Array.from({ length: Math.floor(laps / step) }, (_, i) => (i + 1) * step).filter((lap) => lap === laps || laps - lap > step / 2);
}

const percent = (part: number) => `${(part * 100).toFixed(3)}%`;

export const tyreMark = (tyre: DryCompound): HTMLElement =>
  h('span', { className: 'tyre-mark', style: { '--tyre': TYRE_COLOURS[tyre] } }, TYRE_LETTERS[tyre]);

/** The whole race as a line in the colours of the tyres. */
export function strip({ laps, sets }: Pick<ChartData, 'laps' | 'sets'>): HTMLElement {
  return h(
    'div',
    { className: 'plan-strip' },
    ...sets.map(({ tyre, from, to, same }) =>
      h(
        'span',
        { className: 'strip-set', style: { '--tyre': TYRE_COLOURS[tyre], left: percent(from / laps), width: percent((to - from) / laps) } },
        !same && tyreMark(tyre),
      ),
    ),
    h('span', { className: 'strip-flag', title: 'Finish' }),
  );
}

export class StrategyChart {
  readonly element: HTMLElement;
  private readonly plot = h('div', { className: 'plan-plot' });
  private readonly axis = h('div', { className: 'plan-axis' });
  private readonly under = h('div', {});
  private data: ChartData | null = null;
  private dragging: number | null = null;

  /** With `actions` the stops can be moved. */
  constructor(private readonly actions: ChartActions | null) {
    this.element = h(
      'div',
      { className: 'plan-chart' },
      h('div', { className: 'plan-life small' }, h('span', {}, '100%'), h('span', {}, 'Tyre life'), h('span', {}, '0%')),
      this.plot,
      this.axis,
      this.under,
    );
    this.plot.onpointermove = (e) => this.drag(e, false);
    this.plot.onpointerup = (e) => this.drag(e, true);
    this.plot.onpointercancel = () => (this.dragging = null);
  }

  /** The chart keeps the pointer: the line it started on is drawn anew at every step. */
  private drag(e: PointerEvent, done: boolean): void {
    if (this.dragging === null || !this.data) return;
    const { left, width } = this.plot.getBoundingClientRect();
    const stop = this.dragging;
    if (done) this.dragging = null;
    this.actions?.move(stop, Math.round(((e.clientX - left) / width) * this.data.laps), done);
  }

  draw(data: ChartData): void {
    this.data = data;
    const { laps, sets, stops, windows, now, trace = [] } = data;
    const x = (lap: number) => (lap / laps) * 1000;
    const y = (wear: number) => (Math.min(DEEPEST, wear) / DEEPEST) * 100;
    const area = ({ tyre, from, to, wear, worn }: ChartSet) => {
      const rate = (worn - wear) / Math.max(0.001, to - from);
      // The lap on which the line bends: where it leaves the chart.
      const bottom = rate > 0 ? from + (DEEPEST - wear) / rate : to;
      const corners = [from, ...(bottom > from && bottom < to ? [bottom] : []), to];
      const top = corners.map((lap) => `${x(lap)},${y(wear + (lap - from) * rate)}`);
      return svg('polygon', { points: [`${x(from)},100`, ...top, `${x(to)},100`].join(' '), fill: TYRE_COLOURS[tyre], class: 'plan-area' });
    };
    const focused = (document.activeElement as HTMLElement | null)?.dataset.stop;
    const hadFocus = this.plot.contains(document.activeElement);
    const picture = svg(
      'svg',
      { viewBox: '0 0 1000 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
      ...lapMarks(laps).map((lap) => svg('line', { x1: x(lap), x2: x(lap), y1: 0, y2: 100, class: 'plan-grid' })),
      ...sets.map(area),
      svg('rect', { x: 0, width: 1000, y: y(1), height: 100 - y(1), class: 'plan-dropoff' }),
      ...windows.map(({ from, to }) => svg('rect', { x: x(from), width: Math.max(4, x(to) - x(from)), y: 0, height: 100, class: 'plan-window' })),
      ...trace.map((line) => svg('polyline', { points: line.map(([lap, wear]) => `${x(lap)},${y(wear)}`).join(' '), class: 'plan-trace' })),
      ...(now === undefined ? [] : [svg('line', { x1: x(now), x2: x(now), y1: 0, y2: 100, class: 'plan-now' })]),
    );
    this.plot.replaceChildren(picture, ...stops.map((stop, i) => this.stopLine(stop, i, laps)));
    if (hadFocus && focused !== undefined) this.plot.querySelector<HTMLElement>(`[data-stop='${focused}']`)?.focus();
    this.axis.replaceChildren(
      h('span', { className: 'axis-name' }, 'Lap'),
      ...lapMarks(laps).map((lap) => h('span', { style: { left: percent(lap / laps) } }, String(lap))),
    );
    this.under.replaceChildren(strip(data));
  }

  private stopLine({ lap, tyre }: PlannedStop, index: number, laps: number): HTMLElement {
    const place = { style: { left: percent(lap / laps) } };
    if (!this.actions) return h('span', { className: 'plan-stop', ...place });
    const { move } = this.actions;
    const line = h('button', {
      className: 'plan-stop movable',
      title: `Stop at the end of lap ${lap}. Drag to move it.`,
      ...place,
      onpointerdown: (e) => {
        this.dragging = index;
        this.plot.setPointerCapture(e.pointerId);
      },
      onkeydown: (e) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (!step) return;
        e.preventDefault();
        move(index, lap + step, true);
      },
    });
    line.dataset.stop = String(index);
    line.setAttribute('role', 'slider');
    line.setAttribute('aria-label', `Stop ${index + 1}, for ${tyre} tyres`);
    line.setAttribute('aria-valuenow', String(lap));
    line.setAttribute('aria-valuetext', `Lap ${lap}`);
    return line;
  }
}

/** What the colours and lines mean. */
export const legend = (live: boolean): HTMLElement =>
  h(
    'div',
    { className: 'plan-legend small' },
    live && h('span', {}, h('i', { className: 'key-trace' }), 'Real tyre wear'),
    h('span', {}, h('i', { className: 'key-dropoff' }), 'Worn out: much slower'),
    h('span', {}, h('i', { className: 'key-window' }), 'Pit window'),
  );

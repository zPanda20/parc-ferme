/** The strategy chart: laps across, tyre life down, with the stops and their pit windows. */
import type { Compound } from '../../../shared/race';
import type { PlannedStop } from '../../../shared/strategy';
import { TYRE_COLOURS } from '../../../assets/cars/tyres';
import type { ForecastLap } from '../../../shared/weather';
import { h } from '../dom';
import { rainText, roadText } from '../race/weatherText';
import { TYRE_LETTERS } from './plans';

/** The bottom of the chart: this far past worn out (1). From 1 on tyres go off quickly. */
const DEEPEST = 1.4;
const NS = 'http://www.w3.org/2000/svg';

/** One set of tyres, from its first lap to its last. */
export interface ChartSet {
  tyre: Compound;
  from: number;
  to: number;
  /** How worn it is, as [laps done, wear]. */
  line: [lap: number, wear: number][];
  /** The set before it goes on: only its wear is another. */
  same?: boolean;
}

export interface ChartData {
  laps: number;
  /** The forecast, and during a race what the weather was. Laps it leaves out stay empty. */
  weather: readonly ForecastLap[];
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

export const tyreMark = (tyre: Compound): HTMLElement =>
  h('span', { className: 'tyre-mark', style: { '--tyre': TYRE_COLOURS[tyre] } }, TYRE_LETTERS[tyre]);

/** The whole race as a line in the colours of the tyres. */
export function strip({ laps, sets }: { laps: number; sets: readonly Omit<ChartSet, 'line'>[] }): HTMLElement {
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

/** A sun, or a cloud with more drops the harder it rains. */
function weatherIcon(rain: number): SVGElement {
  const drops = ['No rain', 'Light rain', 'Rain', 'Heavy rain'].indexOf(rainText(rain));
  const shapes =
    drops === 0
      ? [svg('circle', { cx: 10, cy: 10, r: 4.5, class: 'sun' }), svg('path', { d: 'M10 1v2.5M10 16.5V19M1 10h2.5M16.5 10H19M3.6 3.6l1.8 1.8M14.6 14.6l1.8 1.8M3.6 16.4l1.8-1.8M14.6 5.4l1.8-1.8', class: 'rays' })]
      : [
          svg('path', { d: 'M5.5 12a3.5 3.5 0 0 1 .3-7 4.6 4.6 0 0 1 8.7 1A3 3 0 0 1 14.5 12z', class: 'cloud' }),
          ...Array.from({ length: drops }, (_, i) => svg('path', { d: `M${10.8 + (i - (drops - 1) / 2) * 4} 14l-1.6 4.5`, class: 'drop' })),
        ];
  return svg('svg', { viewBox: '0 0 20 20', class: 'weather-icon', 'aria-hidden': 'true' }, ...shapes);
}

/** The weather over the laps: a block for as long as it stays the same, and below it how wet the road is. */
function weatherRow(laps: number, weather: readonly ForecastLap[]): HTMLElement[] {
  const blocks: ForecastLap[][] = [];
  for (const lap of weather) {
    const last = blocks.at(-1)?.at(-1);
    if (last && last.lap === lap.lap - 1 && rainText(last.rain) === rainText(lap.rain)) blocks.at(-1)!.push(lap);
    else blocks.push([lap]);
  }
  const place = (from: number, count: number) => ({ left: percent((from - 1) / laps), width: percent(count / laps) });
  return [
    ...blocks.map((block) => {
      const [first, last] = [block[0]!, block.at(-1)!];
      const roads = [...new Set(block.map((f) => roadText(f.water)))];
      const when = block.length === 1 ? `Lap ${first.lap}` : `Laps ${first.lap} to ${last.lap}`;
      const text = `${when}: ${rainText(first.rain).toLowerCase()}, ${roads.length === 1 ? roads[0] : `${roads[0]} to ${roads.at(-1)}`}`;
      return h(
        'span',
        { className: 'weather-block', title: text, style: place(first.lap, block.length) },
        weatherIcon(first.rain),
        h('span', { className: 'weather-name', ariaHidden: 'true' }, rainText(first.rain)),
        h('span', { className: 'for-readers' }, `${text}. `),
      );
    }),
    ...weather.filter((f) => f.water > 0).map((f) => h('span', { className: 'weather-road', style: { ...place(f.lap, 1), opacity: String(0.25 + 0.75 * f.water) } })),
  ];
}

export class StrategyChart {
  readonly element: HTMLElement;
  private readonly plot = h('div', { className: 'plan-plot' });
  private readonly sky = h('div', { className: 'plan-weather' });
  private readonly axis = h('div', { className: 'plan-axis' });
  private readonly under = h('div', {});
  private data: ChartData | null = null;
  private dragging: number | null = null;

  /** With `actions` the stops can be moved. */
  constructor(private readonly actions: ChartActions | null) {
    this.element = h(
      'div',
      { className: 'plan-chart' },
      h('div', { className: 'plan-weather-name' }, 'Weather'),
      this.sky,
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
    const { laps, weather, sets, stops, windows, now, trace = [] } = data;
    const x = (lap: number) => (lap / laps) * 1000;
    // Past 100 it is below the picture.
    const y = (wear: number) => (wear / DEEPEST) * 100;
    const points = (line: ChartSet['line']) => line.map(([lap, wear]) => `${x(lap)},${y(wear)}`);
    const area = ({ tyre, line }: ChartSet) => {
      const [from, to] = [line[0]![0], line.at(-1)![0]];
      return svg('polygon', { points: [`${x(from)},100`, ...points(line), `${x(to)},100`].join(' '), fill: TYRE_COLOURS[tyre], class: 'plan-area' });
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
      ...trace.map((line) => svg('polyline', { points: points(line).join(' '), class: 'plan-trace' })),
      ...(now === undefined ? [] : [svg('line', { x1: x(now), x2: x(now), y1: 0, y2: 100, class: 'plan-now' })]),
    );
    this.plot.replaceChildren(picture, ...stops.map((stop, i) => this.stopLine(stop, i, laps)));
    if (hadFocus && focused !== undefined) this.plot.querySelector<HTMLElement>(`[data-stop='${focused}']`)?.focus();
    this.axis.replaceChildren(
      h('span', { className: 'axis-name' }, 'Lap'),
      ...lapMarks(laps).map((lap) => h('span', { style: { left: percent(lap / laps) } }, String(lap))),
    );
    this.under.replaceChildren(strip(data));
    this.sky.replaceChildren(...weatherRow(laps, weather));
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
    h('span', {}, h('i', { className: 'key-road' }), 'Water on the road'),
  );

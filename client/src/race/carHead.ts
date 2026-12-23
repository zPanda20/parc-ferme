/** The top of the panel for one of the player's cars: who, where, how close the next car is, and its tyres' life lap by lap. */
import { sampleCar, sampleChannel, type Standing, type TimelineView } from 'race-manager-3d-engine';
import { TYRES } from '../../../rules/openwheel/tyres';
import { decodePlan, PLAN_CHANNEL, WEAR_CHANNEL, type RaceSetup } from '../../../shared/race';
import { h } from '../dom';
import { teamLogo } from '../teams/teamLogo';
import { nearestText } from './gaps';
import { tyreOf } from './tyreText';

const WIDTH = 344;
const HEIGHT = 56;
/** The tyre life is looked at this often (s). */
const STEP = 2;

export class CarHead {
  readonly element: HTMLElement;
  private readonly place = h('strong');
  private readonly near = h('span', { className: 'small' });
  private readonly names: string[];
  private readonly laps: number;
  private readonly life: SVGSVGElement;
  private readonly used: SVGPathElement;
  private readonly ahead: SVGPathElement;
  private readonly dot: SVGCircleElement;
  /** [laps done, life left] */
  private readonly trace: [number, number][] = [];
  private tracedTo = -Infinity;

  constructor(
    private readonly car: number,
    setup: RaceSetup,
    private readonly lapLength: number,
  ) {
    this.names = setup.entries.map((e) => e.name);
    this.laps = setup.laps;
    const id = `life-${car}`;
    this.life = svg('svg', { class: 'life-curve', viewBox: `0 0 ${WIDTH} ${HEIGHT}`, 'aria-hidden': 'true' });
    const heat = svg('linearGradient', { id, gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: 0, y2: HEIGHT });
    for (const [offset, name] of [[0, 'fresh'], [0.55, 'used'], [1, 'worn']] as const)
      heat.append(svg('stop', { offset, style: `stop-color: var(--life-${name})` }));
    this.ahead = svg('path', { class: 'life-ahead' });
    this.used = svg('path', { class: 'life-used', stroke: `url(#${id})` });
    this.dot = svg('circle', { r: 4.5, class: 'life-now' });
    this.life.append(heat, this.ahead, this.used, this.dot);
    this.element = h('div', { className: 'car-head' }, teamLogo(setup.entries[car]!.teamId), h('div', {}, h('b', {}, setup.entries[car]!.name), this.near), this.place);
    this.element.append(this.life);
  }

  update(race: TimelineView & { from: number }, time: number, order: readonly Standing[]): void {
    const { car, laps, trace } = this;
    this.place.textContent = String(order.findIndex((s) => s.car === car) + 1);
    this.near.textContent = nearestText(order, car, this.names);

    for (let t = Math.max(race.from, this.tracedTo + STEP); t <= time; t += STEP) {
      this.tracedTo = t;
      trace.push([this.lapAt(race, t), 1 - sampleChannel(race, t, car, WEAR_CHANNEL)]);
    }
    const now: [number, number] = [this.lapAt(race, time), 1 - sampleChannel(race, time, car, WEAR_CHANNEL)];
    const at = ([lap, life]: readonly [number, number]) => `${((Math.min(laps, lap) / laps) * WIDTH).toFixed(1)} ${(HEIGHT - 5 - Math.max(0, life) * (HEIGHT - 12)).toFixed(1)}`;
    this.used.setAttribute('d', `M${[...trace, now].map(at).join('L')}`);
    // From here to the stop, and on the new tyres to the flag, as they wear in the balanced mode.
    const plan = decodePlan(sampleChannel(race, time, car, PLAN_CHANNEL));
    const stop = plan ? Math.max(now[0], plan.lap) : laps;
    const worn = now[1] - (stop - now[0]) / TYRES[tyreOf(race, time, car)].life;
    const after = plan ? `L${at([stop, 1])}L${at([laps, 1 - (laps - stop) / TYRES[plan.tyre].life])}` : '';
    this.ahead.setAttribute('d', `M${at(now)}L${at([stop, worn])}${after}`);
    const [x, y] = at(now).split(' ');
    this.dot.setAttribute('cx', x!);
    this.dot.setAttribute('cy', y!);
  }

  private lapAt(race: TimelineView, time: number): number {
    return Math.max(0, sampleCar(race, time, this.car).progress / this.lapLength);
  }
}

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>): SVGElementTagNameMap[K] {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

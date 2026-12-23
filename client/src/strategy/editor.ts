/** The controls for changing a plan: a block for every set of tyres, with the lap it goes on. */
import { TYRE_COLOURS } from '../../../assets/cars/tyres';
import type { DryCompound } from '../../../shared/race';
import type { Strategy } from '../../../shared/strategy';
import { h } from '../dom';
import { TYRE_NAMES } from '../race/tyreText';
import { addStop, canAdd, canRemove, moveStop, setTyre, TYRE_CHOICES, type Room } from './plans';

export interface EditorOptions {
  plan: Strategy;
  room: Room;
  /** The first set is on the car already. */
  started: boolean;
  change(plan: Strategy): void;
}

/** Fills `element`, and keeps the focus on the control that had it. */
export function drawEditor(element: HTMLElement, { plan, room, started, change }: EditorOptions): void {
  const { start, stops } = plan;
  const to = (next: Strategy['stops']) => change({ start, stops: next });
  const key = (button: HTMLButtonElement, name: string) => {
    button.dataset.key = name;
    return button;
  };
  const tyres = (current: DryCompound, name: string, pick: (tyre: DryCompound) => void) =>
    h(
      'div',
      { className: 'tyre-choice' },
      ...TYRE_CHOICES.map((tyre) => {
        const button = h('button', { className: tyre === current ? 'on' : '', style: { '--tyre': TYRE_COLOURS[tyre] }, onclick: () => pick(tyre) }, TYRE_NAMES[tyre]);
        button.setAttribute('aria-pressed', String(tyre === current));
        return key(button, `${name}-${tyre}`);
      }),
    );
  const step = (index: number, by: number) => {
    const next = moveStop(stops, index, stops[index]!.lap + by, room);
    return key(
      h('button', {
        className: 'step',
        title: by < 0 ? 'One lap earlier' : 'One lap later',
        disabled: next[index]!.lap === stops[index]!.lap,
        onclick: () => to(next),
      }, by < 0 ? '−' : '+'),
      `step-${index}-${by}`,
    );
  };
  const focused = element.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : undefined;
  element.replaceChildren(
    ...(started ? [] : [h('div', { className: 'plan-set' }, h('b', {}, 'Start'), tyres(start, 'start', (tyre) => change({ start: tyre, stops })))]),
    ...stops.map(({ lap, tyre }, i) =>
      h(
        'div',
        { className: 'plan-set' },
        h(
          'div',
          { className: 'plan-when' },
          h('b', {}, `${started ? 'Next stop' : 'Stop'}${stops.length > 1 ? ` ${i + 1}` : ''}`),
          step(i, -1),
          h('span', {}, `Lap ${lap}`),
          step(i, 1),
          key(
            h('button', {
              className: 'quiet',
              disabled: !canRemove(stops, room),
              title: canRemove(stops, room) ? '' : 'A race this long needs a stop',
              onclick: () => to(stops.filter((_, j) => j !== i)),
            }, 'Remove'),
            `remove-${i}`,
          ),
        ),
        tyres(tyre, `stop-${i}`, (t) => to(setTyre(stops, i, t))),
      ),
    ),
    key(h('button', { className: 'plan-add', disabled: !canAdd(stops, room), onclick: () => to(addStop(stops, room)) }, 'Add a stop'), 'add'),
  );
  if (focused) element.querySelector<HTMLElement>(`[data-key='${focused}']`)?.focus();
}

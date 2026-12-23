/** The dive button for one car this player may command: go for it at the next corner. */
import { sampleCar, sampleChannel, type TimelineView } from 'race-manager-3d-engine';
import type { ServerMessage } from '../../../shared/protocol';
import { DIVE_CHANNEL, DIVE_STATES, FLAG, TICK_RATE, type CommandBody, type DiveOrder, type DiveState } from '../../../shared/race';
import { h } from '../dom';

type CommandResult = Extract<ServerMessage, { type: 'commandResult' }>;

const TEXT: Record<DiveState, { button: string; hint: string }> = {
  no: { button: 'Dive', hint: 'Brake late to pass at the next corner. Risky.' },
  ordered: { button: 'Call off dive', hint: 'Will dive once a car is close ahead.' },
  diving: { button: 'Diving!', hint: '' },
};

export class DiveControl {
  readonly element: HTMLElement;
  private readonly button = h('button', { onclick: () => this.press() });
  private readonly hint = h('span', { className: 'small' });
  private state: DiveState = 'no';
  /** The latest order that isn't on screen yet. Its tick is known once the server has answered. */
  private pending: { ref: number; order: DiveOrder; tick: number | null } | null = null;

  constructor(
    private readonly car: number,
    /** Gives the command's number, or null if it could not be sent. */
    private readonly send: (car: number, command: CommandBody) => number | null,
  ) {
    this.element = h('div', { className: 'mode-buttons dive-control' }, this.button, this.hint);
  }

  private press(): void {
    const order = this.state === 'ordered' ? 'cancel' : 'next';
    const ref = this.send(this.car, { type: 'dive', value: order });
    if (ref !== null) this.pending = { ref, order, tick: null };
  }

  answer(result: CommandResult): void {
    if (this.pending?.ref !== result.ref) return;
    if (result.ok) this.pending.tick = result.tick;
    else this.pending = null;
  }

  /** After a lost connection, an unanswered order may never have arrived. */
  forgetUnanswered(): void {
    if (this.pending?.tick === null) this.pending = null;
  }

  update(race: TimelineView, time: number): void {
    const { button } = this;
    this.state = DIVE_STATES[sampleChannel(race, time, this.car, DIVE_CHANNEL)]!;
    // One snapshot's grace, as for the modes.
    if (this.pending?.tick != null && time * TICK_RATE > this.pending.tick + 8) this.pending = null;
    const { flags } = sampleCar(race, time, this.car);
    const out = (flags & (FLAG.finished | FLAG.retired | FLAG.onBranch)) !== 0;
    const { button: text, hint } = TEXT[this.state];
    button.textContent = text;
    this.hint.textContent = out ? '' : hint;
    button.disabled = out || this.state === 'diving' || this.pending !== null;
    button.classList.toggle('on', this.state !== 'no');
    button.classList.toggle('waiting', this.pending !== null);
  }
}

/** Tyres and pit stops for one car this player may command: what it is on, the plan, and calling it in. */
import { sampleCar, sampleChannel, type TimelineView } from 'race-manager-3d-engine';
import { TYRE_COLOURS } from '../../../assets/cars/tyres';
import type { ServerMessage } from '../../../shared/protocol';
import {
  COMPOUNDS,
  decodePlan,
  DRY_COMPOUNDS,
  FLAG,
  LAPS_WITHOUT_STOP,
  LATER_CHANNEL,
  PLAN_CHANNEL,
  STOPS_CHANNEL,
  TICK_RATE,
  type CommandBody,
  type Compound,
} from '../../../shared/race';
import { h } from '../dom';
import { fuelText, planText, TYRE_NAMES, tyreOf, wearText } from './tyreText';

type CommandResult = Extract<ServerMessage, { type: 'commandResult' }>;
type Call = Compound | 'stay';

export class PitControls {
  readonly element: HTMLElement;
  private readonly tyre = h('span');
  private readonly plan = h('span', { className: 'small' });
  private readonly buttons: Map<Call, HTMLButtonElement>;
  /** The latest call that isn't on screen yet. Its tick is known once the server has answered. */
  private pending: { ref: number; call: Call; tick: number | null } | null = null;

  constructor(
    private readonly car: number,
    private readonly laps: number,
    private readonly lapLength: number,
    hasPits: boolean,
    /** Gives the command's number, or null if it could not be sent. */
    private readonly send: (car: number, command: CommandBody) => number | null,
  ) {
    this.buttons = new Map<Call, HTMLButtonElement>([
      ...COMPOUNDS.map((tyre): [Call, HTMLButtonElement] => [
        tyre,
        h(
          'button',
          { className: 'tyre-button', title: `Come in for ${tyre} tyres`, style: { '--tyre': TYRE_COLOURS[tyre] }, onclick: () => this.ask(tyre) },
          TYRE_NAMES[tyre],
        ),
      ]),
      ['stay', h('button', { onclick: () => this.ask('stay') }, 'Stay out')],
    ]);
    for (const [call, button] of this.buttons) button.hidden = call !== 'stay' && !DRY_COMPOUNDS.some((c) => c === call);
    this.element = h(
      'div',
      { className: 'pit-control' },
      h('div', { className: 'pit-text' }, this.tyre, hasPits && this.plan),
      hasPits && h('div', { className: 'mode-buttons' }, h('span', { className: 'small' }, 'Pit for'), ...this.buttons.values()),
    );
  }

  /** They only take up room once rain is about. */
  offerWetTyres(): void {
    for (const button of this.buttons.values()) button.hidden = false;
  }

  private ask(call: Call): void {
    const ref = this.send(this.car, { type: 'pit', value: call });
    if (ref !== null) this.pending = { ref, call, tick: null };
  }

  answer(result: CommandResult): void {
    if (this.pending?.ref !== result.ref) return;
    if (result.ok) this.pending.tick = result.tick;
    else this.pending = null;
  }

  /** After a lost connection, an unanswered call may never have arrived. */
  forgetUnanswered(): void {
    if (this.pending?.tick === null) this.pending = null;
  }

  update(race: TimelineView, time: number): void {
    const { car, buttons } = this;
    const { lap, flags, progress } = sampleCar(race, time, car);
    const plan = decodePlan(sampleChannel(race, time, car, PLAN_CHANNEL));
    const inPits = (flags & FLAG.onBranch) !== 0;
    this.tyre.textContent = `${TYRE_NAMES[tyreOf(race, time, car)]} tyres, ${wearText(race, time, car)}${fuelText(race, time, car, this.laps - progress / this.lapLength)}`;
    const mustStop = this.laps > LAPS_WITHOUT_STOP && sampleChannel(race, time, car, STOPS_CHANNEL) === 0;
    this.plan.textContent = inPits ? 'In the pits' : `${planText(plan, lap, sampleChannel(race, time, car, LATER_CHANNEL) >= 0)}${mustStop ? ' (one stop is required)' : ''}`;
    // One snapshot's grace, as for the modes.
    if (this.pending?.tick != null && time * TICK_RATE > this.pending.tick + 8) this.pending = null;
    const called = plan?.called ? plan.tyre : null;
    const over = (flags & (FLAG.finished | FLAG.retired)) !== 0;
    for (const [call, button] of buttons) {
      button.classList.toggle('on', call === called);
      button.classList.toggle('waiting', call === this.pending?.call && call !== called);
      button.disabled = over || inPits || (call === 'stay' ? !plan : lap >= this.laps);
      if (call !== 'stay') button.setAttribute('aria-pressed', String(call === called));
    }
  }
}

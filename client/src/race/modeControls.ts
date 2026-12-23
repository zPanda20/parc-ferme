/** Push, balanced or save, for each car this player may command. */
import { sampleChannel, type TimelineView } from 'race-manager-3d-engine';
import type { ServerMessage } from '../../../shared/protocol';
import { MODE_CHANNEL, MODES, TICK_RATE, type CommandBody, type Mode } from '../../../shared/race';
import { h } from '../dom';

const MODE_NAMES: Record<Mode, string> = { push: 'Push', balanced: 'Balanced', save: 'Save' };

type CommandResult = Extract<ServerMessage, { type: 'commandResult' }>;

interface Pending {
  ref: number;
  mode: Mode;
  /** Known once the server has answered. */
  tick: number | null;
}

export class ModeControls {
  readonly element = h('div', { className: 'mode-controls' });
  /** Each car's panel, for what else there is to command. */
  readonly panels = new Map<number, HTMLElement>();
  private readonly buttons = new Map<number, Map<Mode, HTMLButtonElement>>();
  /** The latest command per car that isn't on screen yet. */
  private readonly pending = new Map<number, Pending>();

  constructor(
    /** What goes at the top of each car's panel. */
    cars: Iterable<readonly [car: number, head: HTMLElement]>,
    /** Gives the command's number, or null if it could not be sent. */
    private readonly send: (car: number, command: CommandBody) => number | null,
  ) {
    for (const [car, head] of cars) {
      const buttons = new Map(
        MODES.map((mode) => [mode, h('button', { onclick: () => this.ask(car, mode) }, MODE_NAMES[mode])]),
      );
      this.buttons.set(car, buttons);
      const panel = h(
        'div',
        { className: 'mode-control' },
        head,
        h('div', { className: 'mode-buttons' }, ...buttons.values()),
      );
      this.panels.set(car, panel);
      this.element.append(panel);
    }
  }

  private ask(car: number, mode: Mode): void {
    const ref = this.send(car, { type: 'mode', value: mode });
    if (ref !== null) this.pending.set(car, { ref, mode, tick: null });
  }

  answer(result: CommandResult): void {
    for (const [car, p] of this.pending) {
      if (p.ref !== result.ref) continue;
      if (result.ok) p.tick = result.tick;
      else this.pending.delete(car);
    }
  }

  /** After a lost connection, an unanswered command may never have arrived. */
  forgetUnanswered(): void {
    for (const [car, p] of this.pending) if (p.tick === null) this.pending.delete(car);
  }

  update(race: TimelineView, time: number): void {
    for (const [car, buttons] of this.buttons) {
      const p = this.pending.get(car);
      const current = MODES[sampleChannel(race, time, car, MODE_CHANNEL)]!;
      // One snapshot's grace: the mode shows in the first snapshot after the tick.
      if (p?.tick != null && (current === p.mode || time * TICK_RATE > p.tick + 8)) this.pending.delete(car);
      const waiting = this.pending.get(car)?.mode;
      for (const [mode, button] of buttons) {
        button.classList.toggle('on', mode === current);
        button.classList.toggle('waiting', mode === waiting && mode !== current);
        button.setAttribute('aria-pressed', String(mode === current));
      }
    }
  }
}

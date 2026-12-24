/**
 * What the race screen shows around the picture. Everyone can switch each piece on or off, in every
 * look, and the browser remembers it. The choices are classes on the race's element; race.css and
 * the looks do the rest.
 */
import { h } from '../dom';
import { everything, isBare, nothing, ORDERS, PIECES, readShown, type Order, type Piece, type Shown } from './displayChoices';
import { popover } from './popover';

const ORDER_NAMES: Record<Order, string> = { off: 'Off', short: 'Short', full: 'Full' };
const PIECE_NAMES: Record<Piece, string> = {
  cars: 'Your cars',
  map: 'Track map',
  lap: 'Lap and weather',
  news: 'Race news',
  names: 'Names on cars',
};

/** The 2 is for a change of the usual order: what was saved before it no longer counts. */
const KEY = 'parc-ferme.race-display-2';

export class RaceDisplay {
  /** The two buttons, for the bar with the cameras. */
  readonly buttons: HTMLElement[];
  readonly menu: HTMLElement;
  private shown: Shown;
  private readonly full = h('button', { onclick: () => this.set({ order: this.shown.order === 'full' ? 'short' : 'full' }) }, 'Full order');
  private readonly open = h('button', {}, 'Display');
  private readonly orders = new Map(
    ORDERS.map((order) => [order, h('button', { onclick: () => this.set({ order }) }, ORDER_NAMES[order])]),
  );
  private readonly pieces: Map<Piece, HTMLButtonElement>;

  constructor(
    private readonly root: HTMLElement,
    private readonly usual: Shown,
    /** Whether the player has cars to command. */
    ownCars: boolean,
  ) {
    this.shown = readShown(load(), usual);
    this.pieces = new Map(
      PIECES.filter((piece) => ownCars || piece !== 'cars').map((piece) => {
        const button = h('button', { className: 'switch', onclick: () => this.set({ [piece]: !this.shown[piece] }) }, PIECE_NAMES[piece], h('i'));
        button.setAttribute('role', 'switch');
        return [piece, button];
      }),
    );
    this.buttons = [this.full, this.open];
    this.menu = h(
      'section',
      { className: 'display-menu', hidden: true },
      h('h2', {}, 'Running order'),
      h('div', { className: 'display-orders' }, ...this.orders.values()),
      ...this.pieces.values(),
      h(
        'div',
        { className: 'display-all' },
        h('button', { onclick: () => this.set(nothing()) }, 'Hide all'),
        h('button', { onclick: () => this.set(everything(this.usual.order)) }, 'Show all'),
      ),
    );
    this.menu.setAttribute('aria-label', 'What to show');
    popover(root, this.open, this.menu);
    this.apply();
  }

  private set(change: Partial<Shown>): void {
    this.shown = { ...this.shown, ...change };
    try {
      localStorage.setItem(KEY, JSON.stringify(this.shown));
    } catch {
      // Private windows may not keep anything. It still holds for this race.
    }
    this.apply();
  }

  private apply(): void {
    const { shown, root } = this;
    for (const [order, button] of this.orders) {
      root.classList.toggle(`order-${order}`, shown.order === order);
      button.classList.toggle('on', shown.order === order);
      button.setAttribute('aria-pressed', String(shown.order === order));
    }
    for (const piece of PIECES) root.classList.toggle(`no-${piece}`, !shown[piece]);
    for (const [piece, button] of this.pieces) button.setAttribute('aria-checked', String(shown[piece]));
    root.classList.toggle('bare', isBare(shown));
    this.full.classList.toggle('on', shown.order === 'full');
    this.full.setAttribute('aria-pressed', String(shown.order === 'full'));
  }
}

function load(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

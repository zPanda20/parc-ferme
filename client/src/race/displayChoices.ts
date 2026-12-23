/** The choices of what to show during a race (display.ts puts them on the screen). */
export const ORDERS = ['off', 'short', 'full'] as const;
export type Order = (typeof ORDERS)[number];
export const PIECES = ['cars', 'map', 'lap', 'news', 'names'] as const;
export type Piece = (typeof PIECES)[number];
export type Shown = { order: Order } & Record<Piece, boolean>;

const allPieces = (on: boolean) => Object.fromEntries(PIECES.map((p) => [p, on])) as Record<Piece, boolean>;
export const everything = (order: Order): Shown => ({ order, ...allPieces(true) });
export const nothing = (): Shown => ({ order: 'off', ...allPieces(false) });
export const isBare = (shown: Shown): boolean => shown.order === 'off' && PIECES.every((p) => !shown[p]);

/** What was saved, as far as it makes sense. Anything else is as in `usual`. */
export function readShown(saved: string | null, usual: Shown): Shown {
  let value: Partial<Shown> | null = null;
  try {
    value = JSON.parse(saved ?? 'null') as Partial<Shown> | null;
  } catch {
    // Not ours. The usual then.
  }
  const shown = { ...usual };
  if (typeof value !== 'object' || value === null) return shown;
  if (ORDERS.includes(value.order as Order)) shown.order = value.order!;
  for (const piece of PIECES) if (typeof value[piece] === 'boolean') shown[piece] = value[piece];
  return shown;
}

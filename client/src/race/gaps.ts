/** What the gaps between the cars say: where each goes on the ribbon, who is nearest to a car, and who fights whom. */
import type { Standing } from 'race-manager-3d-engine';

/** The line covers one of these (s): the smallest that has most of the cars on it. */
const SPANS = [4, 8, 20, 40, 80];
const MOST = 0.75;
/** Names closer together than this (px) go on another row. */
const NAME_WIDTH = 40;
const ROWS = 3;

export interface Mark {
  car: number;
  /** 0 is the leader, 1 the end of the line. */
  at: number;
  /** Which row its name is on, or null if there is no room for it. */
  row: number | null;
}

/** Cars on the road with a known gap, in race order. */
const onRoad = (order: readonly Standing[]) =>
  order.filter((s) => !s.retired && !s.onBranch && (s.position === 1 || s.gap !== null)).map((s) => ({ car: s.car, gap: s.position === 1 ? 0 : s.gap! }));

/** `first`: the cars that get their name before the others do. */
export function placeMarks(order: readonly Standing[], width: number, first: ReadonlySet<number>): { span: number; marks: Mark[]; behind: number } {
  const cars = onRoad(order);
  const needed = cars[Math.max(0, Math.ceil(cars.length * MOST) - 1)]?.gap ?? 0;
  const span = SPANS.find((s) => s >= needed) ?? SPANS.at(-1)!;
  const marks = cars.filter((c) => c.gap <= span).map(({ car, gap }): Mark => ({ car, at: gap / span, row: null }));
  const taken: number[][] = Array.from({ length: ROWS }, () => []);
  for (const mark of [...marks.filter((m) => first.has(m.car)), ...marks.filter((m) => !first.has(m.car))]) {
    const x = mark.at * width;
    const row = taken.findIndex((xs) => xs.every((other) => Math.abs(other - x) >= NAME_WIDTH));
    if (row < 0) continue;
    mark.row = row;
    taken[row]!.push(x);
  }
  return { span, marks, behind: cars.length - marks.length };
}

/** The car in the picture and the nearer of its neighbours, in race order, or null if neither is on the road close by. */
export function battleOf(order: readonly Standing[], car: number, within: number): { ahead: Standing; behind: Standing; gap: number } | null {
  const cars = onRoad(order);
  const i = cars.findIndex((c) => c.car === car);
  if (i < 0) return null;
  const pairs = [i - 1, i].flatMap((k) => {
    const [ahead, behind] = [cars[k], cars[k + 1]];
    return ahead && behind ? [{ ahead: ahead.car, behind: behind.car, gap: behind.gap - ahead.gap }] : [];
  });
  const closest = pairs.sort((a, b) => a.gap - b.gap)[0];
  if (!closest || closest.gap > within) return null;
  const of = (c: number) => order.find((s) => s.car === c)!;
  return { ahead: of(closest.ahead), behind: of(closest.behind), gap: closest.gap };
}

const surname = (name: string) => name.split(' ').slice(1).join(' ') || name;

/** The nearer of the car ahead and the car behind, in words. */
export function nearestText(order: readonly Standing[], car: number, names: readonly string[]): string {
  const i = order.findIndex((s) => s.car === car);
  const own = order[i];
  if (!own || own.retired) return 'Out of the race';
  if (own.finished) return 'Finished';
  if (own.onBranch) return 'In the pits';
  const gapOf = (s: Standing | undefined) => (!s || s.retired || s.onBranch ? null : s.position === 1 ? 0 : s.gap);
  const at = gapOf(own);
  const [ahead, behind] = [order[i - 1], order[i + 1]];
  const [toAhead, toBehind] = [gapOf(ahead), gapOf(behind)];
  if (at === null) return '';
  const closing = toAhead === null ? Infinity : at - toAhead;
  const chased = toBehind === null ? Infinity : toBehind - at;
  if (closing === Infinity && chased === Infinity) return '';
  return closing <= chased
    ? `${closing.toFixed(1)} s behind ${surname(names[ahead!.car]!)}`
    : `${chased.toFixed(1)} s clear of ${surname(names[behind!.car]!)}`;
}

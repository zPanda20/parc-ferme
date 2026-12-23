/** Finds the battles in a race: two cars side by side, for how long and through how many bends. For drama.ts. */
import type { RacingLine } from 'race-manager-3d-engine';
import { decodeDamage } from '../shared/damage';
import { F, FLAG, type RaceEvent, type TimelineInfo } from '../shared/race';

/** Middle to middle along the road, closer than a car's length: side by side (m). */
const ALONGSIDE = 5;
/** Between two bends one may get this far ahead (m), for so long (s), and it is still the same battle. */
const NEAR = 14;
const PAUSE = 4;
/** A bend is at least this tight (1/m) for this long (m). Two the same way with less than this between them are one. */
const BEND = 1 / 200;
const BEND_LENGTH = 15;

export interface Battle {
  cars: [number, number];
  from: number;
  to: number;
  /** Time side by side (s). */
  beside: number;
  /** Bends whose tightest point they went through side by side. */
  bends: number;
  /** How often the one ahead changed. */
  swaps: number;
  touched: boolean;
}

/** Where the bends of a lap are: the distance of each one's tightest point (m). */
export function bendsOf({ k, path }: Pick<RacingLine, 'k' | 'path'>): number[] {
  const bends: { from: number; to: number; apex: number }[] = [];
  for (let i = 0; i < k.length; i++) {
    if (Math.abs(k[i]!) < BEND) continue;
    const last = bends.at(-1);
    if (last && Math.sign(k[last.apex]!) === Math.sign(k[i]!) && path.ss[i]! - path.ss[last.to]! < BEND_LENGTH) {
      last.to = i;
      if (Math.abs(k[i]!) > Math.abs(k[last.apex]!)) last.apex = i;
    } else bends.push({ from: i, to: i, apex: i });
  }
  return bends.filter((b) => path.ss[b.to]! - path.ss[b.from]! >= BEND_LENGTH).map((b) => path.ss[b.apex]!);
}

/** Give it every frame of a race. Cars that are broken, spinning, off or in the pits don't battle. */
export class BattleFinder {
  private readonly open = new Map<number, Battle & { ahead: number; last: number }>();
  private readonly done: Battle[] = [];
  private readonly damage: number;
  private readonly before: Float64Array;

  constructor(
    private readonly info: TimelineInfo,
    private readonly lap: number,
    private readonly bends: readonly number[],
  ) {
    this.damage = info.stride - info.channels.length + info.channels.indexOf('damage');
    this.before = new Float64Array(info.carCount).fill(-1);
  }

  /** `t` is the race's own time. */
  frame(t: number, dt: number, frame: Float32Array): void {
    const { carCount: n, stride } = this.info;
    const at = (car: number, field: number) => frame[car * stride + field]!;
    const OUT = FLAG.onBranch | FLAG.finished | FLAG.spinning | FLAG.retired | FLAG.puncture;
    const fit = Array.from({ length: n }, (_, car) => {
      const broken = Object.values(decodeDamage(at(car, this.damage))).includes(2);
      return !(at(car, F.flags) & OUT) && !broken && at(car, F.speed) > 10 && at(car, F.progress) > 0;
    });
    for (let a = 0; a < n; a++) {
      for (let b = a + 1; b < n; b++) {
        const key = a * n + b;
        const lead = at(a, F.progress) - at(b, F.progress);
        const battle = this.open.get(key);
        const gap = Math.abs(lead);
        const beside = fit[a]! && fit[b]! && gap < ALONGSIDE;
        if (battle && (!fit[a] || !fit[b] || gap > NEAR || (!beside && t - battle.last > PAUSE))) {
          this.close(key);
          continue;
        }
        if (!beside) continue;
        const now = battle ?? { cars: [a, b], from: t, to: t, beside: 0, bends: 0, swaps: 0, touched: false, ahead: Math.sign(lead), last: t };
        if (!battle) this.open.set(key, now);
        now.last = now.to = t;
        now.beside += dt;
        // Ahead by a nose is ahead enough, but not by less than that.
        if (gap > 1 && Math.sign(lead) !== now.ahead) {
          now.ahead = Math.sign(lead);
          now.swaps++;
        }
        const middle = (at(a, F.progress) + at(b, F.progress)) / 2;
        const was = (this.before[a]! + this.before[b]!) / 2;
        if (battle) now.bends += this.passed(was, middle);
      }
    }
    for (let car = 0; car < n; car++) this.before[car] = at(car, F.progress);
  }

  /** All of them. `events` say who touched whom. */
  finish(events: readonly RaceEvent[]): Battle[] {
    for (const key of [...this.open.keys()]) this.close(key);
    for (const battle of this.done) {
      const [a, b] = battle.cars;
      battle.touched = events.some(({ type, cars, t }) => type === 'contact' && cars.includes(a) && cars.includes(b) && t >= battle.from - 0.5 && t <= battle.to + 1);
    }
    return this.done;
  }

  private close(key: number): void {
    const { ahead: _ahead, last: _last, ...battle } = this.open.get(key)!;
    this.open.delete(key);
    this.done.push(battle);
  }

  /** Bends between two places in the race (m from the start). */
  private passed(from: number, to: number): number {
    let count = 0;
    for (const s of this.bends) if (Math.floor((to - s) / this.lap) > Math.floor((from - s) / this.lap)) count++;
    return count;
  }
}

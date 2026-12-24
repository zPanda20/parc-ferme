import type { Standing } from 'race-manager-3d-engine';
import { describe, expect, it } from 'vitest';
import { everything, isBare, nothing, readShown } from '../client/src/race/displayChoices';
import { battleOf, nearestText, placeMarks } from '../client/src/race/gaps';

const standing = (car: number, position: number, gap: number | null, more: Partial<Standing> = {}): Standing => ({
  car, position, lap: 1, gap, onBranch: false, branchDone: false, finished: false, retired: false, ...more,
});

describe('what the race screen shows', () => {
  it('keeps what was saved', () => {
    const saved = { ...everything('full'), map: false };
    expect(readShown(JSON.stringify(saved), everything('short'))).toEqual(saved);
  });

  it('falls back to the usual for anything it does not know', () => {
    const usual = everything('short');
    expect(readShown(null, usual)).toEqual(usual);
    expect(readShown('{broken', usual)).toEqual(usual);
    expect(readShown('7', usual)).toEqual(usual);
    expect(readShown('{"order":"tiny","map":"no","news":false}', usual)).toEqual({ ...usual, news: false });
  });

  it('knows when everything is hidden', () => {
    expect(isBare(nothing())).toBe(true);
    expect(isBare({ ...nothing(), map: true })).toBe(false);
  });
});

describe('the short order on a line', () => {
  it('leaves out cars in the pits, retired or without a gap, and counts those too far back', () => {
    const order = [
      standing(0, 1, null), standing(1, 2, 1), standing(2, 3, 2), standing(3, 4, 3), standing(4, 5, 90),
      standing(5, 6, 4, { onBranch: true }), standing(6, 7, 5, { retired: true }), standing(7, 8, null),
    ];
    const { span, marks, behind } = placeMarks(order, 1000, new Set());
    expect(span).toBe(4);
    expect(marks.map((m) => m.car)).toEqual([0, 1, 2, 3]);
    expect(marks[2]!.at).toBe(0.5);
    expect(behind).toBe(1);
  });

  it('never prints two names over each other, and names the own car first', () => {
    const order = Array.from({ length: 24 }, (_, i) => standing(i, i + 1, i ? i * 0.02 : null));
    const { marks } = placeMarks(order, 1000, new Set([23]));
    expect(marks.find((m) => m.car === 23)!.row).toBe(0);
    for (const a of marks) for (const b of marks)
      if (a !== b && a.row !== null && a.row === b.row) expect(Math.abs(a.at - b.at) * 1000).toBeGreaterThan(39.9);
  });

  it('copes with an empty order', () => {
    expect(placeMarks([], 1000, new Set()).marks).toEqual([]);
  });
});

describe('the nearest car', () => {
  const names = ['Ada Alba', 'Ben Brook', 'Cy van Dorn'];
  const order = [standing(0, 1, null), standing(1, 2, 2), standing(2, 3, 2.4)];

  it('names whoever is closer', () => {
    expect(nearestText(order, 0, names)).toBe('2.0 s clear of Brook');
    expect(nearestText(order, 1, names)).toBe('0.4 s clear of van Dorn');
    expect(nearestText(order, 2, names)).toBe('0.4 s behind Brook');
  });

  it('says so when the car is not racing', () => {
    expect(nearestText([standing(0, 1, null, { retired: true })], 0, names)).toBe('Out of the race');
    expect(nearestText([standing(0, 1, null, { onBranch: true })], 0, names)).toBe('In the pits');
    expect(nearestText([standing(0, 1, null)], 0, names)).toBe('');
  });
});

describe('the battle caption', () => {
  const order = [standing(0, 1, null), standing(1, 2, 3), standing(2, 3, 3.4), standing(3, 4, 5), standing(4, 5, 5.2, { onBranch: true })];

  it('is about the car in the picture and its nearest neighbour, in race order', () => {
    const fight = battleOf(order, 1, 2)!;
    expect([fight.ahead.car, fight.behind.car]).toEqual([1, 2]);
    expect(fight.gap).toBeCloseTo(0.4);
    expect(battleOf(order, 2, 2)!.ahead.car).toBe(1);
  });

  it('stays away without anyone close on the road', () => {
    expect(battleOf(order, 0, 2)).toBeNull();
    expect(battleOf(order, 4, 2)).toBeNull();
    expect(battleOf([order[0]!], 0, 2)).toBeNull();
  });
});

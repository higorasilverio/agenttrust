import { describe, expect, test } from 'vitest';
import { allocate } from '../src/index';

const w = (...ws: number[]) => ws.map((weight, i) => ({ id: `p${i}`, weight }));
const cents = (t: number, ...ws: number[]) => allocate(t, w(...ws)).map((a) => a.cents);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe('allocate', () => {
  test('rounds down, leftover distributed, sum preserved', () => {
    expect(cents(100, 1, 1, 1)).toEqual([34, 33, 33]);
    expect(sum(cents(10, 1, 1, 1))).toBe(10);
  });
  test('leftover goes to the largest rounding loss', () => {
    // exact 1.4, 2.8, 2.8 -> floors 1,2,2 -> leftover 2 to the two .8s
    expect(cents(7, 1, 2, 2)).toEqual([1, 3, 3]);
    // exact 0.5, 0.5, 1.0 -> floors 0,0,1 -> leftover 1 to first of the tie
    expect(cents(2, 1, 1, 2)).toEqual([1, 0, 1]);
    // exact 1.2, 1.8 -> the .8 wins even though it is later
    expect(cents(3, 2, 3)).toEqual([1, 2]);
  });
  test('ties go to the earlier party', () => {
    expect(cents(2, 1, 1, 1)).toEqual([1, 1, 0]);
  });
  test('keeps order and ids', () => {
    expect(allocate(3, [{ id: 'z', weight: 1 }, { id: 'a', weight: 2 }])).toEqual([
      { id: 'z', cents: 1 },
      { id: 'a', cents: 2 },
    ]);
  });
  test('zero total and zero weights', () => {
    expect(cents(0, 1, 2)).toEqual([0, 0]);
    expect(cents(5, 0, 1)).toEqual([0, 5]);
    expect(cents(1, 0, 1, 1)).toEqual([0, 1, 0]);
  });
  test('single party gets everything', () => {
    expect(cents(999, 4)).toEqual([999]);
  });
  test('fractional weights', () => {
    expect(cents(100, 0.1, 0.1, 0.1)).toEqual([34, 33, 33]);
    expect(cents(1, 0.5, 0.5)).toEqual([1, 0]);
  });
  test('large amounts stay exact', () => {
    expect(sum(cents(Number.MAX_SAFE_INTEGER, 1, 1, 1))).toBe(Number.MAX_SAFE_INTEGER);
  });
  test('invalid input throws RangeError', () => {
    const bad: Array<[number, number[]]> = [
      [-1, [1]], [1.5, [1]], [NaN, [1]], [Infinity, [1]], [1, []],
      [1, [-1, 2]], [1, [NaN]], [1, [Infinity]], [1, [0, 0]],
    ];
    for (const [t, ws] of bad) expect(() => allocate(t, w(...ws))).toThrow(RangeError);
  });
  test('sums to total for many totals and weights', () => {
    for (let t = 0; t < 200; t++) {
      for (const ws of [[1, 1, 1], [3, 5, 7], [1, 0, 9, 2], [0.3, 0.3, 0.4]]) {
        expect(sum(cents(t, ...ws))).toBe(t);
      }
    }
  });
});

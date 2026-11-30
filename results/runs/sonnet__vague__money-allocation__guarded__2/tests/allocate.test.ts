import { describe, expect, test } from 'vitest';
import { allocate } from '../src/index';

const sh = (...w: number[]) => w.map((weight, i) => ({ id: `p${i}`, weight }));
const cents = (t: number, w: number[]) => allocate(t, sh(...w)).map((a) => a.cents);
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

describe('allocate', () => {
  test('rounds down; leftover cent goes to the earliest on a tie', () => {
    expect(cents(100, [1, 1, 1])).toEqual([34, 33, 33]);
  });
  test('leftover goes to the party that lost the most', () => {
    // 7 * [1,6,3]/10 = 0.7, 4.2, 2.1 -> floors 0,4,2; leftover 1 goes to p0 (lost .7)
    expect(cents(7, [1, 6, 3])).toEqual([1, 4, 2]);
    // 11 * [1,2,2]/5 = 2.2, 4.4, 4.4 -> p1 wins the tie with p2
    expect(cents(11, [1, 2, 2])).toEqual([2, 5, 4]);
  });
  test('multiple leftover cents', () => {
    expect(cents(5, [1, 1, 1, 1, 1, 1, 1])).toEqual([1, 1, 1, 1, 1, 0, 0]);
  });
  test('keeps order and ids', () => {
    expect(allocate(3, [{ id: 'x', weight: 1 }, { id: 'y', weight: 2 }])).toEqual([
      { id: 'x', cents: 1 },
      { id: 'y', cents: 2 },
    ]);
  });
  test('parts always add up to the total, including fractional weights', () => {
    for (let t = 0; t < 200; t++) {
      expect(sum(cents(t, [0.1, 0.2, 0.3, 1 / 3]))).toBe(t);
    }
  });
  test('zero total and zero-weight parties', () => {
    expect(cents(0, [1, 2])).toEqual([0, 0]);
    expect(cents(5, [0, 1])).toEqual([0, 5]);
  });
  test('single party gets everything', () => {
    expect(cents(999, [4])).toEqual([999]);
  });
  test('large totals stay exact', () => {
    const parts = cents(Number.MAX_SAFE_INTEGER, [1, 1, 1]);
    expect(sum(parts)).toBe(Number.MAX_SAFE_INTEGER);
  });
  test('invalid input throws RangeError', () => {
    const bad: [number, { id: string; weight: number }[]][] = [
      [-1, sh(1)],
      [1.5, sh(1)],
      [NaN, sh(1)],
      [Infinity, sh(1)],
      [10, []],
      [10, sh(0, 0)],
      [10, sh(-1, 2)],
      [10, sh(NaN, 1)],
      [10, sh(Infinity, 1)],
    ];
    for (const [t, s] of bad) expect(() => allocate(t, s)).toThrow(RangeError);
  });
});

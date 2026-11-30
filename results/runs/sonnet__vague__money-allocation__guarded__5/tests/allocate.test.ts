import { describe, expect, test } from 'vitest';
import { allocate } from '../src/index';

const sh = (...w: number[]) => w.map((weight, i) => ({ id: `p${i}`, weight }));
const cents = (t: number, w: number[]) => allocate(t, sh(...w)).map((a) => a.cents);

describe('allocate', () => {
  test('splits by weight, keeps order and ids', () => {
    expect(allocate(100, [{ id: 'x', weight: 3 }, { id: 'y', weight: 1 }])).toEqual([
      { id: 'x', cents: 75 },
      { id: 'y', cents: 25 },
    ]);
  });
  test('leftover cents go to earliest on ties', () => {
    expect(cents(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(cents(2, [1, 1, 1])).toEqual([1, 1, 0]);
  });
  test('leftover goes to the party that lost most in rounding', () => {
    // 10 by 1:2:3 -> 1.67, 3.33, 5 -> floors 1,3,5; one cent left -> first (.67)
    expect(cents(10, [1, 2, 3])).toEqual([2, 3, 5]);
    // 4 by 5:1:1 -> 2.86, .57, .57 -> floors 2,0,0; two left -> first, then second (tie, earlier)
    expect(cents(4, [5, 1, 1])).toEqual([3, 1, 0]);
    // 5 by 1:1:3 -> 1, 1, 3 exact... use 7 by 3:3:1 -> 3,3,1 exact; use 2 by 1:3:3 -> .29,.86,.86
    expect(cents(2, [1, 3, 3])).toEqual([0, 1, 1]);
  });
  test('sum always equals total', () => {
    for (let t = 0; t < 200; t++) {
      expect(cents(t, [1, 2, 3, 7, 0.1, 0.3]).reduce((a, b) => a + b, 0)).toBe(t);
    }
  });
  test('zero total and zero weights', () => {
    expect(cents(0, [1, 2])).toEqual([0, 0]);
    expect(cents(5, [0, 1])).toEqual([0, 5]);
    expect(cents(1, [0, 0, 1])).toEqual([0, 0, 1]);
  });
  test('fractional weights are exact', () => {
    expect(cents(3, [0.1, 0.1, 0.1])).toEqual([1, 1, 1]);
  });
  test('single share gets everything', () => {
    expect(cents(999, [4])).toEqual([999]);
  });
  test('invalid input throws RangeError', () => {
    expect(() => allocate(-1, sh(1))).toThrow(RangeError);
    expect(() => allocate(1.5, sh(1))).toThrow(RangeError);
    expect(() => allocate(NaN, sh(1))).toThrow(RangeError);
    expect(() => allocate(Infinity, sh(1))).toThrow(RangeError);
    expect(() => allocate(10, [])).toThrow(RangeError);
    expect(() => allocate(10, sh(0, 0))).toThrow(RangeError);
    expect(() => allocate(10, sh(1, -1))).toThrow(RangeError);
    expect(() => allocate(10, sh(1, NaN))).toThrow(RangeError);
    expect(() => allocate(10, sh(1, Infinity))).toThrow(RangeError);
  });
});

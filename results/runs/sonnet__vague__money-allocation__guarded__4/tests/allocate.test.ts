import { describe, expect, test } from 'vitest';
import { allocate } from '../src/index';

const sh = (...w: number[]) => w.map((weight, i) => ({ id: 'p' + i, weight }));
const cents = (t: number, ...w: number[]) => allocate(t, sh(...w)).map((p) => p.cents);

describe('allocate', () => {
  test('splits by weight, keeps order and ids', () => {
    expect(allocate(100, [{ id: 'x', weight: 1 }, { id: 'y', weight: 3 }])).toEqual([
      { id: 'x', cents: 25 },
      { id: 'y', cents: 75 },
    ]);
  });
  test('rounds down, leftover cents go to the biggest losers', () => {
    // 10 over [1,1,4]: 1.67, 1.67, 6.67 -> 1,1,6 with 2 left -> first two
    expect(cents(10, 1, 1, 4)).toEqual([2, 2, 6]);
    // 8 over [1,2,2]: 1.6, 3.2, 3.2 -> 1,3,3, 1 left -> first (.6 lost)
    expect(cents(8, 1, 2, 2)).toEqual([2, 3, 3]);
    // 10 over [3,3,4]: 3,3,4 exact
    expect(cents(10, 3, 3, 4)).toEqual([3, 3, 4]);
    // 7 over [1,3,3]: 1, 3, 3 exact; 5 over [1,3,3]: .71, 2.14, 2.14 -> 0,2,2, 1 left -> first
    expect(cents(5, 1, 3, 3)).toEqual([1, 2, 2]);
    // last party loses most: 10 over [4,4,1,1]... 4.0? use 7 over [2,2,3]: 2,2,3 exact; 4 over [1,1,3]: .8,.8,2.4 -> 0,0,2, 2 left -> first two
    expect(cents(4, 1, 1, 3)).toEqual([1, 1, 2]);
    // later party with bigger remainder wins over earlier: 3 over [1,1,2,... ] 5 over [1,4,... ]
    expect(cents(3, 3, 1, 1)).toEqual([2, 1, 0]);
    // 5 over [1,1,3]... remainders .0? 7 over [3,1,3]: 3,1,3 exact; 2 over [1,3,1,... ]
    // 3 over [1,1,2]... use [3,3,2]: 3*3/8=1.125, 1.125, .75 -> 1,1,0, 1 left -> third (.75)
    expect(cents(3, 3, 3, 2)).toEqual([1, 1, 1]);
  });
  test('ties go to the earlier party', () => {
    expect(cents(100, 1, 1, 1)).toEqual([34, 33, 33]);
    expect(cents(2, 1, 1, 1)).toEqual([1, 1, 0]);
  });
  test('parts always add up to the total', () => {
    const w = [1, 7, 3, 0.1, 0.3, 5];
    for (let t = 0; t < 200; t++) {
      expect(cents(t, ...w).reduce((a, b) => a + b, 0)).toBe(t);
    }
  });
  test('fractional weights are handled exactly', () => {
    expect(cents(1, 0.1, 0.2, 0.7)).toEqual([0, 0, 1]);
    expect(cents(3, 0.1, 0.1, 0.1)).toEqual([1, 1, 1]);
  });
  test('zero weights get nothing; zero total gives zeros', () => {
    expect(cents(5, 0, 1)).toEqual([0, 5]);
    expect(cents(0, 1, 2)).toEqual([0, 0]);
    expect(cents(1, 0, 1, 1)).toEqual([0, 1, 0]);
  });
  test('large totals stay exact', () => {
    const r = cents(Number.MAX_SAFE_INTEGER, 1, 1, 1);
    expect(r.reduce((a, b) => a + b, 0)).toBe(Number.MAX_SAFE_INTEGER);
  });
  test('invalid input throws RangeError', () => {
    expect(() => allocate(-1, sh(1))).toThrow(RangeError);
    expect(() => allocate(1.5, sh(1))).toThrow(RangeError);
    expect(() => allocate(NaN, sh(1))).toThrow(RangeError);
    expect(() => allocate(Infinity, sh(1))).toThrow(RangeError);
    expect(() => allocate(10, [])).toThrow(RangeError);
    expect(() => allocate(10, sh(0, 0))).toThrow(RangeError);
    expect(() => allocate(10, sh(-1, 2))).toThrow(RangeError);
    expect(() => allocate(10, sh(NaN))).toThrow(RangeError);
    expect(() => allocate(10, sh(Infinity))).toThrow(RangeError);
  });
});

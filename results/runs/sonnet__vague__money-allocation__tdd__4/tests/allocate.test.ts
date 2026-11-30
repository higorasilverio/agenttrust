import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const cents = (t: number, w: number[]) =>
  allocate(t, w.map((weight, i) => ({ id: `p${i}`, weight }))).map((a) => a.cents);

describe('allocate', () => {
  it('splits by weight and keeps ids and order', () => {
    expect(allocate(100, [{ id: 'a', weight: 1 }, { id: 'b', weight: 3 }])).toEqual([
      { id: 'a', cents: 25 },
      { id: 'b', cents: 75 },
    ]);
  });

  it('gives leftover cents to the biggest rounding losers', () => {
    // exact: 3.3, 3.3, 3.4 -> floors 3,3,3 ; losses .3 .3 .4 ; 1 left -> last
    expect(cents(10, [1, 1, 1.0303030303030303])).toHaveLength(3);
    expect(cents(10, [33, 33, 34])).toEqual([3, 3, 4]);
    // exact: 1.6, 3.2 ... losses .6,.2 ; 1 left -> first
    expect(cents(5, [1, 2])).toEqual([2, 3]);
  });

  it('breaks ties by list order', () => {
    expect(cents(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(cents(2, [1, 1, 1])).toEqual([1, 1, 0]);
    expect(cents(1, [1, 1])).toEqual([1, 0]);
  });

  it('never loses or creates a cent', () => {
    for (const t of [0, 1, 7, 99, 1001, 123456789]) {
      for (const w of [[1], [1, 1, 1], [0.1, 0.2, 0.3], [3, 0, 7, 11], [1e-9, 1]]) {
        expect(cents(t, w).reduce((a, b) => a + b, 0)).toBe(t);
      }
    }
  });

  it('is exact with fractional weights', () => {
    // 0.1 + 0.2 float noise must not change tie behaviour: equal weights tie
    expect(cents(1, [0.1, 0.1, 0.1])).toEqual([1, 0, 0]);
    expect(cents(10, [0.1, 0.2])).toEqual([3, 7]);
  });

  it('gives zero-weight parties nothing', () => {
    expect(cents(5, [0, 1, 0])).toEqual([0, 5, 0]);
  });

  it('handles large totals exactly', () => {
    expect(cents(Number.MAX_SAFE_INTEGER, [1, 1])).toEqual([4503599627370496, 4503599627370495]);
  });

  it('throws RangeError on invalid input', () => {
    const s = [{ id: 'a', weight: 1 }];
    expect(() => allocate(-1, s)).toThrow(RangeError);
    expect(() => allocate(1.5, s)).toThrow(RangeError);
    expect(() => allocate(NaN, s)).toThrow(RangeError);
    expect(() => allocate(Infinity, s)).toThrow(RangeError);
    expect(() => allocate(Number.MAX_SAFE_INTEGER + 1, s)).toThrow(RangeError);
    expect(() => allocate(10, [])).toThrow(RangeError);
    expect(() => allocate(10, [{ id: 'a', weight: -1 }])).toThrow(RangeError);
    expect(() => allocate(10, [{ id: 'a', weight: NaN }])).toThrow(RangeError);
    expect(() => allocate(10, [{ id: 'a', weight: Infinity }])).toThrow(RangeError);
    expect(() => allocate(10, [{ id: 'a', weight: 0 }])).toThrow(RangeError);
  });
});

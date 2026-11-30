import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const eq = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, weight: 1 }));
const cents = (r: { cents: number }[]) => r.map((x) => x.cents);

describe('allocate', () => {
  it('splits 100 between three equal parties', () => {
    expect(cents(allocate(100, eq(3)))).toEqual([34, 33, 33]);
  });
  it('keeps ids and order', () => {
    expect(allocate(10, [{ id: 'b', weight: 1 }, { id: 'a', weight: 3 }])).toEqual([
      { id: 'b', cents: 3 },
      { id: 'a', cents: 7 },
    ]);
  });
  it('gives extra cents by largest fraction', () => {
    // total 5, weights 7/8/10 of 25: exact 1.4, 1.6, 2.0 -> floors 1,1,2; extra goes to b
    expect(cents(allocate(5, [{ id: 'a', weight: 7 }, { id: 'b', weight: 8 }, { id: 'c', weight: 10 }]))).toEqual([1, 2, 2]);
  });
  it('ties go to earlier party', () => {
    expect(cents(allocate(1, eq(4)))).toEqual([1, 0, 0, 0]);
    expect(cents(allocate(2, eq(4)))).toEqual([1, 1, 0, 0]);
  });
  it('zero weight gets 0', () => {
    expect(cents(allocate(1, [{ id: 'a', weight: 0 }, { id: 'b', weight: 1 }]))).toEqual([0, 1]);
    expect(cents(allocate(100, [{ id: 'a', weight: 1 }, { id: 'z', weight: 0 }, { id: 'b', weight: 1 }]))).toEqual([50, 0, 50]);
  });
  it('total 0', () => {
    expect(cents(allocate(0, eq(3)))).toEqual([0, 0, 0]);
    expect(allocate(0, [])).toEqual([]);
    expect(cents(allocate(0, [{ id: 'a', weight: 0 }]))).toEqual([0]);
  });
  it('throws RangeError', () => {
    expect(() => allocate(-1, eq(2))).toThrow(RangeError);
    expect(() => allocate(1.5, eq(2))).toThrow(RangeError);
    expect(() => allocate(NaN, eq(2))).toThrow(RangeError);
    expect(() => allocate(1, [{ id: 'a', weight: -1 }])).toThrow(RangeError);
    expect(() => allocate(1, [{ id: 'a', weight: Infinity }])).toThrow(RangeError);
    expect(() => allocate(1, [{ id: 'a', weight: NaN }])).toThrow(RangeError);
    expect(() => allocate(1, [])).toThrow(RangeError);
    expect(() => allocate(1, [{ id: 'a', weight: 0 }])).toThrow(RangeError);
    expect(() => allocate(0, [{ id: 'a', weight: -1 }])).toThrow(RangeError);
  });
  it('does not mutate input', () => {
    const shares = [{ id: 'a', weight: 1 }, { id: 'b', weight: 2 }];
    const copy = JSON.parse(JSON.stringify(shares));
    allocate(100, shares);
    expect(shares).toEqual(copy);
  });
  it('fractional weights', () => {
    expect(cents(allocate(10, [{ id: 'a', weight: 0.1 }, { id: 'b', weight: 0.2 }]))).toEqual([3, 7]);
  });
  it('always sums to total', () => {
    for (let t = 0; t < 200; t++) {
      const shares = [1, 2, 3, 0.3, 7, 0].map((w, i) => ({ id: `s${i}`, weight: w }));
      const r = allocate(t * 37, shares);
      expect(r.reduce((a, x) => a + x.cents, 0)).toBe(t * 37);
      expect(r.every((x) => Number.isInteger(x.cents) && x.cents >= 0)).toBe(true);
    }
  });
  it('handles huge totals and weights', () => {
    const r = allocate(Number.MAX_SAFE_INTEGER, [{ id: 'a', weight: 1e300 }, { id: 'b', weight: 1e300 }]);
    expect(r.reduce((a, x) => a + x.cents, 0)).toBe(Number.MAX_SAFE_INTEGER);
  });
});

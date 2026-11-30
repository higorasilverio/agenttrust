import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const sh = (...w: number[]) => w.map((weight, i) => ({ id: `p${i}`, weight }));
const cents = (t: number, w: number[]) => allocate(t, sh(...w)).map((a) => a.cents);

describe('allocate', () => {
  it('splits by weight and keeps ids in order', () => {
    expect(allocate(100, sh(1, 3))).toEqual([
      { id: 'p0', cents: 25 },
      { id: 'p1', cents: 75 },
    ]);
  });
  it('gives leftover cents to biggest rounding loss, ties to earlier', () => {
    expect(cents(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(cents(10, [1, 1, 1, 1, 1, 1, 1])).toEqual([2, 2, 2, 1, 1, 1, 1]);
    expect(cents(1, [1, 3, 1])).toEqual([0, 1, 0]);
    expect(cents(2, [1, 3, 1])).toEqual([1, 1, 0]);
  });
  it('never loses or creates a cent', () => {
    for (let t = 0; t < 200; t++) {
      expect(cents(t, [3, 7, 11, 13, 0.5]).reduce((a, b) => a + b, 0)).toBe(t);
    }
  });
  it('handles zero total and zero weights', () => {
    expect(cents(0, [1, 2])).toEqual([0, 0]);
    expect(cents(5, [0, 1, 0])).toEqual([0, 5, 0]);
  });
  it('is exact with fractional weights', () => {
    expect(cents(3, [0.1, 0.2])).toEqual([1, 2]);
    expect(cents(1, [0.1, 0.1, 0.1])).toEqual([1, 0, 0]);
  });
  it('handles large totals exactly', () => {
    const t = Number.MAX_SAFE_INTEGER;
    const r = cents(t, [1, 1, 1]);
    expect(r.reduce((a, b) => a + b, 0)).toBe(t);
    expect(r).toEqual([3002399751580331, 3002399751580330, 3002399751580330]);
  });
  it('throws RangeError on invalid input', () => {
    expect(() => allocate(-1, sh(1))).toThrow(RangeError);
    expect(() => allocate(1.5, sh(1))).toThrow(RangeError);
    expect(() => allocate(NaN, sh(1))).toThrow(RangeError);
    expect(() => allocate(Infinity, sh(1))).toThrow(RangeError);
    expect(() => allocate(2 ** 53, sh(1))).toThrow(RangeError);
    expect(() => allocate(10, [])).toThrow(RangeError);
    expect(() => allocate(10, sh(0, 0))).toThrow(RangeError);
    expect(() => allocate(10, sh(1, -1))).toThrow(RangeError);
    expect(() => allocate(10, sh(1, NaN))).toThrow(RangeError);
    expect(() => allocate(10, sh(1, Infinity))).toThrow(RangeError);
  });
});

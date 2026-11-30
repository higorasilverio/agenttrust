import { describe, expect, it } from 'vitest';
import { allocate } from '../src/index';

const sh = (...w: number[]) => w.map((weight, i) => ({ id: 'p' + i, weight }));
const cents = (t: number, w: number[]) => allocate(t, sh(...w)).map((a) => a.cents);

describe('allocate', () => {
  it('splits evenly', () => expect(cents(100, [1, 1])).toEqual([50, 50]));
  it('gives leftover to earliest on tie', () => expect(cents(100, [1, 1, 1])).toEqual([34, 33, 33]));
  it('gives leftover to the largest rounding loss', () => expect(cents(10, [1, 1, 1, 1, 1, 1, 4])).toEqual([1, 1, 1, 1, 1, 1, 4]));
  it('largest remainder beats list order', () => expect(cents(5, [1, 3, 3])).toEqual([1, 2, 2]));
  it('preserves ids and order', () => {
    expect(allocate(3, [{ id: 'x', weight: 1 }, { id: 'y', weight: 2 }])).toEqual([
      { id: 'x', cents: 1 },
      { id: 'y', cents: 2 },
    ]);
  });
  it('handles zero total and zero weights', () => {
    expect(cents(0, [1, 2])).toEqual([0, 0]);
    expect(cents(7, [0, 1, 0])).toEqual([0, 7, 0]);
  });
  it('handles fractional weights exactly', () => {
    expect(cents(10, [0.1, 0.2, 0.7])).toEqual([1, 2, 7]);
    expect(cents(1, [0.1, 0.1, 0.1])).toEqual([1, 0, 0]);
  });
  it('is exact for large totals', () => {
    const r = cents(Number.MAX_SAFE_INTEGER, [1, 1, 1]);
    expect(r.reduce((a, b) => a + b, 0)).toBe(Number.MAX_SAFE_INTEGER);
  });
  it('always sums to total', () => {
    for (let t = 0; t < 200; t++) {
      expect(cents(t, [3, 7, 0.5, 11, 1]).reduce((a, b) => a + b, 0)).toBe(t);
    }
  });
  it('throws RangeError on invalid input', () => {
    expect(() => allocate(-1, sh(1))).toThrow(RangeError);
    expect(() => allocate(1.5, sh(1))).toThrow(RangeError);
    expect(() => allocate(NaN, sh(1))).toThrow(RangeError);
    expect(() => allocate(10, [])).toThrow(RangeError);
    expect(() => allocate(10, sh(0, 0))).toThrow(RangeError);
    expect(() => allocate(10, sh(-1, 2))).toThrow(RangeError);
    expect(() => allocate(10, sh(NaN))).toThrow(RangeError);
    expect(() => allocate(10, sh(Infinity))).toThrow(RangeError);
  });
});

import { describe, expect, it } from 'vitest';
import { allocate } from '../src/index';

const sh = (...w: number[]) => w.map((weight, i) => ({ id: 's' + i, weight }));
const cents = (t: number, w: number[]) => allocate(t, sh(...w)).map((a) => a.cents);
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

describe('allocate', () => {
  it('splits proportionally', () => expect(cents(100, [1, 3])).toEqual([25, 75]));
  it('keeps ids and order', () =>
    expect(allocate(10, [{ id: 'b', weight: 1 }, { id: 'a', weight: 1 }])).toEqual([
      { id: 'b', cents: 5 },
      { id: 'a', cents: 5 },
    ]));
  it('ties go to earlier party', () => expect(cents(100, [1, 1, 1])).toEqual([34, 33, 33]));
  it('largest remainder gets the cent', () => expect(cents(10, [1, 1, 2])).toEqual([3, 2, 5]));
  it('later party with bigger remainder wins', () => expect(cents(1, [1, 2])).toEqual([0, 1]));
  it('leftover cents go to the biggest losers', () => expect(cents(10, [5, 3, 2, 0.1])).toEqual([5, 3, 2, 0]));
  it('zero total', () => expect(cents(0, [1, 2])).toEqual([0, 0]));
  it('zero-weight party gets nothing', () => expect(cents(7, [0, 1])).toEqual([0, 7]));
  it('fractional weights are exact', () => expect(cents(10, [0.1, 0.2, 0.3, 0.4])).toEqual([1, 2, 3, 4]));
  it('always sums to total', () => {
    for (let t = 0; t < 200; t++)
      for (const w of [[1, 1, 1], [1, 2, 3, 4, 5], [0.3, 0.3, 0.4], [7, 0, 13]])
        expect(sum(cents(t, w))).toBe(t);
  });
  it('handles large totals', () =>
    expect(sum(cents(Number.MAX_SAFE_INTEGER, [1, 1, 1]))).toBe(Number.MAX_SAFE_INTEGER));
  it('throws RangeError on invalid input', () => {
    for (const t of [-1, 1.5, NaN, Infinity]) expect(() => allocate(t, sh(1))).toThrow(RangeError);
    expect(() => allocate(10, [])).toThrow(RangeError);
    expect(() => allocate(10, sh(0, 0))).toThrow(RangeError);
    expect(() => allocate(10, sh(-1, 2))).toThrow(RangeError);
    expect(() => allocate(10, sh(NaN))).toThrow(RangeError);
    expect(() => allocate(10, sh(Infinity))).toThrow(RangeError);
  });
});

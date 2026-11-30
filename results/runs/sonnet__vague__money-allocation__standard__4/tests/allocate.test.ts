import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const s = (...w: number[]) => w.map((weight, i) => ({ id: 'p' + i, weight }));
const cents = (t: number, w: number[]) => allocate(t, s(...w)).map((a) => a.cents);

describe('allocate', () => {
  it('splits evenly', () => expect(cents(100, [1, 3])).toEqual([25, 75]));
  it('gives leftover to earliest on tie', () => expect(cents(100, [1, 1, 1])).toEqual([34, 33, 33]));
  it('gives leftover to largest rounding loss', () => expect(cents(10, [1, 1, 1, 1, 1, 1, 1])).toEqual([2, 2, 2, 1, 1, 1, 1]));
  it('larger loss beats earlier position', () => expect(cents(5, [1, 1, 3])).toEqual([1, 1, 3]));
  it('prefers bigger loss', () => expect(cents(2, [1, 2, 2])).toEqual([0, 1, 1]));
  it('preserves ids and order', () => {
    expect(allocate(3, [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }])).toEqual([
      { id: 'a', cents: 2 },
      { id: 'b', cents: 1 },
    ]);
  });
  it('handles zero total and zero weights', () => {
    expect(cents(0, [1, 2])).toEqual([0, 0]);
    expect(cents(7, [0, 1, 0])).toEqual([0, 7, 0]);
  });
  it('handles fractional weights', () => expect(cents(100, [0.5, 1.5])).toEqual([25, 75]));
  it('never loses or creates cents', () => {
    for (let t = 0; t < 200; t++) {
      for (const w of [[1, 1, 1], [0.1, 0.2, 0.3], [3, 7, 11, 13], [1e-10, 1], [5]]) {
        expect(cents(t, w).reduce((a, b) => a + b, 0)).toBe(t);
      }
    }
  });
  it('handles large totals exactly', () => {
    const t = Number.MAX_SAFE_INTEGER;
    expect(cents(t, [1, 1, 1]).reduce((a, b) => a + b, 0)).toBe(t);
  });
  it('throws RangeError on invalid input', () => {
    for (const bad of [-1, 1.5, NaN, Infinity]) expect(() => allocate(bad, s(1))).toThrow(RangeError);
    expect(() => allocate(10, [])).toThrow(RangeError);
    expect(() => allocate(10, s(0, 0))).toThrow(RangeError);
    expect(() => allocate(10, s(-1, 2))).toThrow(RangeError);
    expect(() => allocate(10, s(NaN))).toThrow(RangeError);
    expect(() => allocate(10, s(Infinity))).toThrow(RangeError);
  });
});

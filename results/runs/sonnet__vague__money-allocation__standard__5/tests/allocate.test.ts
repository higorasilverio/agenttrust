import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const mk = (...w: number[]) => w.map((weight, i) => ({ id: 'p' + i, weight }));
const cents = (t: number, w: number[]) => allocate(t, mk(...w)).map((a) => a.cents);

describe('allocate', () => {
  it('splits evenly', () => expect(cents(100, [1, 1])).toEqual([50, 50]));
  it('uses weights', () => expect(cents(100, [1, 3])).toEqual([25, 75]));
  it('ties go to earlier parties', () => expect(cents(100, [1, 1, 1])).toEqual([34, 33, 33]));
  it('largest remainder wins', () => expect(cents(10, [1, 1, 1.5])).toEqual([3, 3, 4]));
  it('remainder size beats list position', () => expect(cents(10, [1, 1, 1, 7.5])).toEqual([1, 1, 1, 7]));
  it('preserves ids and order', () => {
    expect(allocate(5, [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }])).toEqual([
      { id: 'a', cents: 3 },
      { id: 'b', cents: 2 },
    ]);
  });
  it('zero weight gets nothing', () => expect(cents(7, [0, 1, 0])).toEqual([0, 7, 0]));
  it('zero total', () => expect(cents(0, [1, 2])).toEqual([0, 0]));
  it('single party', () => expect(cents(99, [5])).toEqual([99]));
  it('never loses or creates cents', () => {
    for (let t = 0; t < 200; t++) {
      const w = [0.1, 0.2, 0.3, 1 / 3, 7];
      expect(cents(t, w).reduce((a, b) => a + b, 0)).toBe(t);
    }
  });
  it('handles large totals exactly', () => {
    const r = cents(Number.MAX_SAFE_INTEGER, [1, 1, 1]);
    expect(r.reduce((a, b) => a + b, 0)).toBe(Number.MAX_SAFE_INTEGER);
  });
  it('throws RangeError on invalid input', () => {
    for (const t of [-1, 1.5, NaN, Infinity]) expect(() => allocate(t, mk(1))).toThrow(RangeError);
    expect(() => allocate(1, [])).toThrow(RangeError);
    expect(() => allocate(1, mk(0, 0))).toThrow(RangeError);
    expect(() => allocate(1, mk(-1, 2))).toThrow(RangeError);
    expect(() => allocate(1, mk(NaN))).toThrow(RangeError);
    expect(() => allocate(1, mk(Infinity))).toThrow(RangeError);
  });
});

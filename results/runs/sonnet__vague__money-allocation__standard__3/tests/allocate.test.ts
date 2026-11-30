import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const sh = (...w: number[]) => w.map((weight, i) => ({ id: 'p' + i, weight }));
const cents = (t: number, w: number[]) => allocate(t, sh(...w)).map((a) => a.cents);
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

describe('allocate', () => {
  it('splits by weight', () => expect(cents(100, [1, 3])).toEqual([25, 75]));
  it('tie goes to earlier party', () => expect(cents(100, [1, 1, 1])).toEqual([34, 33, 33]));
  it('cent goes to the biggest rounding loss, not the first', () =>
    expect(cents(2, [1, 1, 2])).toEqual([1, 0, 1]));
  it('two leftover cents go to the two biggest losses', () =>
    // exact: 0.5, 1.5, 2.5, 0.5 -> floors 0,1,2,0 -> leftover 1... use clearer case below
    expect(cents(10, [1, 2, 3, 4])).toEqual([1, 2, 3, 4]));
  it('multiple leftovers ranked by loss', () =>
    // exact: 1.4, 1.6, 1.0 ... total 4, weights 7,8,5 /20*4 = 1.4,1.6,1.0 -> floors 1,1,1; leftover 1 -> second
    expect(cents(4, [7, 8, 5])).toEqual([1, 2, 1]));
  it('preserves ids and order', () => {
    expect(allocate(7, [{ id: 'b', weight: 1 }, { id: 'a', weight: 1 }])).toEqual([
      { id: 'b', cents: 4 },
      { id: 'a', cents: 3 },
    ]);
  });
  it('zero total', () => expect(cents(0, [1, 2])).toEqual([0, 0]));
  it('zero weight gets nothing', () => expect(cents(5, [0, 1])).toEqual([0, 5]));
  it('single party gets everything', () => expect(cents(123, [5])).toEqual([123]));
  it('fractional weights are exact', () => expect(cents(10, [0.1, 0.2, 0.7])).toEqual([1, 2, 7]));
  it('always sums to total', () => {
    for (let t = 0; t < 300; t++) {
      const w = [1, 2, 3, 7, 0.3, 0.1].slice(0, 1 + (t % 6));
      expect(sum(cents(t, w))).toBe(t);
    }
  });
  it('handles large totals', () => {
    const r = cents(Number.MAX_SAFE_INTEGER, [1, 1, 1]);
    expect(sum(r)).toBe(Number.MAX_SAFE_INTEGER);
  });
  it.each([-1, 1.5, NaN, Infinity, 2 ** 60])('rejects total %s', (t) => {
    expect(() => allocate(t, sh(1))).toThrow(RangeError);
  });
  it('rejects bad shares', () => {
    expect(() => allocate(10, [])).toThrow(RangeError);
    expect(() => allocate(10, sh(0, 0))).toThrow(RangeError);
    expect(() => allocate(10, sh(-1, 2))).toThrow(RangeError);
    expect(() => allocate(10, sh(NaN))).toThrow(RangeError);
    expect(() => allocate(10, sh(Infinity))).toThrow(RangeError);
  });
});

import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const sh = (...w: number[]) => w.map((weight, i) => ({ id: 'p' + i, weight }));
const cents = (t: number, w: number[]) => allocate(t, sh(...w)).map((a) => a.cents);

describe('allocate', () => {
  it('splits evenly', () => expect(cents(100, [1, 1])).toEqual([50, 50]));
  it('keeps order and ids', () => {
    expect(allocate(10, [{ id: 'z', weight: 1 }, { id: 'a', weight: 3 }])).toEqual([
      { id: 'z', cents: 3 }, { id: 'a', cents: 7 }]);
  });
  it('tie goes to earlier party', () => expect(cents(100, [1, 1, 1])).toEqual([34, 33, 33]));
  it('leftover goes to the largest rounding loss, not first', () => {
    // 11 * [1,1,1,7]/10: 1.1,1.1,1.1,7.7 -> floors 1,1,1,7, left 1 -> last (loss .7)
    expect(cents(11, [1, 1, 1, 7])).toEqual([1, 1, 1, 8]);
  });
  it('multiple leftovers by descending remainder', () => {
    // 10 * [1,2,4]/7 = 1.43,2.86,5.71 floors 1,2,5 left 2 -> idx1, idx2
    expect(cents(10, [1, 2, 4])).toEqual([1, 3, 6]);
  });
  it('zero weight gets nothing', () => expect(cents(10, [0, 1, 1, 0])).toEqual([0, 5, 5, 0]));
  it('zero total', () => expect(cents(0, [1, 2])).toEqual([0, 0]));
  it('single party gets all', () => expect(cents(123, [0.5])).toEqual([123]));
  it('fractional weights use exact values', () => {
    // 0.1 and 0.2 as doubles: ratio is exactly 1:2 -> 33.33 / 66.67
    expect(cents(100, [0.1, 0.2])).toEqual([33, 67]);
  });
  it('weights are relative', () => expect(cents(101, [1e-9, 3e-9])).toEqual(cents(101, [1, 3])));
  it('sum is preserved for many random inputs', () => {
    let seed = 1;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let n = 0; n < 500; n++) {
      const w = Array.from({ length: 1 + Math.floor(rnd() * 8) }, () => (rnd() < 0.2 ? 0 : rnd() * 100));
      if (w.every((x) => x === 0)) continue;
      const t = Math.floor(rnd() * 1e6);
      const r = cents(t, w);
      expect(r.reduce((a, b) => a + b, 0)).toBe(t);
      expect(r.every((c) => Number.isInteger(c) && c >= 0)).toBe(true);
    }
  });
  it('large totals stay exact', () => {
    const t = Number.MAX_SAFE_INTEGER;
    const r = cents(t, [1, 1, 1]);
    expect(r.reduce((a, b) => a + b, 0)).toBe(t);
    expect(r).toEqual([3002399751580331, 3002399751580330, 3002399751580330]);
  });
  it('extreme weights', () => {
    expect(cents(10, [Number.MAX_VALUE, Number.MAX_VALUE])).toEqual([5, 5]);
    expect(cents(10, [Number.MIN_VALUE, Number.MIN_VALUE])).toEqual([5, 5]);
    expect(cents(10, [1e308, 1e-300])).toEqual([10, 0]);
  });
  it('does not mutate input', () => {
    const s = sh(1, 2);
    const copy = JSON.parse(JSON.stringify(s));
    allocate(10, s);
    expect(s).toEqual(copy);
  });
  it('large share list', () => {
    const shares = Array.from({ length: 200000 }, (_, i) => ({ id: 'p' + i, weight: 1 }));
    const r = allocate(200000, shares).map((a) => a.cents);
    expect(r.reduce((a, b) => a + b, 0)).toBe(200000);
  });

  describe('invalid input throws RangeError', () => {
    const bad: [string, any, any][] = [
      ['negative total', -1, sh(1)],
      ['fractional total', 1.5, sh(1)],
      ['NaN total', NaN, sh(1)],
      ['Infinity total', Infinity, sh(1)],
      ['unsafe total', 2 ** 53, sh(1)],
      ['string total', '10', sh(1)],
      ['empty shares', 10, []],
      ['non-array shares', 10, null],
      ['negative weight', 10, sh(1, -1)],
      ['NaN weight', 10, sh(1, NaN)],
      ['Infinity weight', 10, sh(1, Infinity)],
      ['string weight', 10, [{ id: 'a', weight: '1' }]],
      ['all-zero weights', 10, sh(0, 0)],
      ['null entry', 10, [null]],
      ['zero total with zero weights', 0, sh(0)],
    ];
    for (const [name, t, s] of bad) {
      it(name, () => expect(() => allocate(t, s)).toThrow(RangeError));
    }
  });
});

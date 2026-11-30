import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const S = (...w: number[]) => w.map((weight, i) => ({ id: 'p' + i, weight }));
const cents = (t: number, w: number[]) => allocate(t, S(...w)).map((a) => a.cents);
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

describe('allocate', () => {
  it('splits proportionally', () => expect(cents(100, [1, 3])).toEqual([25, 75]));
  it('keeps ids and order', () => {
    expect(allocate(10, [{ id: 'z', weight: 1 }, { id: 'a', weight: 1 }])).toEqual([
      { id: 'z', cents: 5 },
      { id: 'a', cents: 5 },
    ]);
  });
  it('ties go to earlier party', () => expect(cents(100, [1, 1, 1])).toEqual([34, 33, 33]));
  it('2 cents among 3 equal: first two', () => expect(cents(2, [1, 1, 1])).toEqual([1, 1, 0]));
  it('leftover goes to biggest rounding loss, not first in list', () =>
    expect(cents(7, [2, 1, 1])).toEqual([3, 2, 2]));
  it('leftover to biggest loss with fractional weights', () =>
    expect(cents(10, [1, 1, 1.5])).toEqual([3, 3, 4]));
  it('total 0 gives zeros', () => expect(cents(0, [1, 2])).toEqual([0, 0]));
  it('zero-weight party gets 0', () => expect(cents(10, [0, 1, 0])).toEqual([0, 10, 0]));
  it('zero-weight party never gets leftover', () => expect(cents(1, [0, 1, 1])).toEqual([0, 1, 0]));
  it('single party gets all', () => expect(cents(7, [0.3])).toEqual([7]));
  it('sum always equals total (fractional weights)', () => {
    for (let t = 0; t < 300; t++) expect(sum(cents(t, [0.1, 0.2, 0.7, 0.3333]))).toBe(t);
  });
  it('weights 0.1 and 0.2 on 10 cents', () => expect(cents(10, [0.1, 0.2])).toEqual([3, 7]));
  it('large totals stay exact', () => {
    const t = Number.MAX_SAFE_INTEGER;
    const r = cents(t, [1, 1, 1]);
    expect(sum(r)).toBe(t);
    expect(r).toEqual([3002399751580331, 3002399751580330, 3002399751580330]);
  });
  it('huge/tiny weights', () => {
    expect(cents(10, [1e308, 1e308])).toEqual([5, 5]);
    expect(cents(10, [5e-324, 5e-324])).toEqual([5, 5]);
  });
  it('mixed huge and tiny weights', () => {
    expect(cents(10, [1e308, 5e-324])).toEqual([10, 0]);
  });
  it('does not mutate input', () => {
    const s = S(1, 2);
    const copy = JSON.stringify(s);
    allocate(10, s);
    expect(JSON.stringify(s)).toBe(copy);
  });

  describe('invalid input throws RangeError', () => {
    const bad: [string, () => unknown][] = [
      ['negative total', () => allocate(-1, S(1))],
      ['fractional total', () => allocate(1.5, S(1))],
      ['NaN total', () => allocate(NaN, S(1))],
      ['Infinity total', () => allocate(Infinity, S(1))],
      ['unsafe total', () => allocate(2 ** 53, S(1))],
      ['empty shares', () => allocate(1, [])],
      ['negative weight', () => allocate(1, S(1, -1))],
      ['NaN weight', () => allocate(1, S(1, NaN))],
      ['Infinity weight', () => allocate(1, S(1, Infinity))],
      ['all zero weights', () => allocate(1, S(0, 0))],
      ['all zero weights with total 0', () => allocate(0, S(0, 0))],
      ['non-array shares', () => allocate(1, null as any)],
      ['string weight', () => allocate(1, [{ id: 'a', weight: '1' as any }])],
      ['null share', () => allocate(1, [null as any])],
    ];
    for (const [name, fn] of bad) it(name, () => expect(fn).toThrow(RangeError));
  });
});

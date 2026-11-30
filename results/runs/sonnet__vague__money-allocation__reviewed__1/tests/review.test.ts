import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const S = (...w: number[]) => w.map((weight, i) => ({ id: 'p' + i, weight }));
const cents = (t: number, w: number[]) => allocate(t, S(...w)).map((a) => a.cents);
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

describe('allocate', () => {
  it('splits proportionally', () => expect(cents(100, [1, 3])).toEqual([25, 75]));
  it('keeps order and ids', () => {
    const r = allocate(10, [
      { id: 'z', weight: 1 },
      { id: 'a', weight: 1 },
    ]);
    expect(r).toEqual([
      { id: 'z', cents: 5 },
      { id: 'a', cents: 5 },
    ]);
  });
  it('tie on loss goes to earlier party', () => expect(cents(100, [1, 1, 1])).toEqual([34, 33, 33]));
  it('leftover goes to the largest rounding loss, then earlier on tie', () => {
    // 10*[3,3,1]/7 = 4.29, 4.29, 1.43 -> floors 4,4,1; one cent left goes to third (loss .43 > .29)
    expect(cents(10, [3, 3, 1])).toEqual([4, 4, 2]);
    // 100*[1,1,1]: tie on all losses -> earliest gets it
    expect(cents(11, [3, 3, 1])).toEqual([5, 5, 1]);
  });
  it('largest loss later in list beats earlier', () => expect(cents(1, [1, 2])).toEqual([0, 1]));
  it('sum is always preserved', () => {
    for (const t of [0, 1, 7, 99, 100, 101, 12345, 999999937]) {
      for (const w of [
        [1, 1, 1],
        [0.1, 0.2, 0.3],
        [1, 2, 3, 4, 5, 6, 7],
        [0.333, 0.333, 0.334],
        [1e-7, 1, 3],
      ]) {
        expect(sum(cents(t, w))).toBe(t);
      }
    }
  });
  it('zero total gives zeros', () => expect(cents(0, [1, 2])).toEqual([0, 0]));
  it('single party gets all', () => expect(cents(123, [5])).toEqual([123]));
  it('zero-weight party gets nothing', () => expect(cents(10, [0, 1, 1, 0])).toEqual([0, 5, 5, 0]));
  it('fractional weights', () => expect(cents(100, [0.5, 1.5])).toEqual([25, 75]));
  it('0.1 / 0.3 weights give 25/75', () => expect(cents(100, [0.1, 0.3])).toEqual([25, 75]));
  it('large total is exact', () => {
    const t = Number.MAX_SAFE_INTEGER;
    const r = cents(t, [1, 1, 1]);
    expect(sum(r)).toBe(t);
    expect(r).toEqual([3002399751580331, 3002399751580330, 3002399751580330]);
  });
  it('very small but valid weights work', () => {
    expect(cents(10, [1e-320, 1e-320])).toEqual([5, 5]);
  });
  it('mixed tiny and huge weights work', () => {
    expect(sum(cents(10, [1e-300, 1e300]))).toBe(10);
  });
  it('does not mutate input', () => {
    const s = S(1, 2);
    const copy = JSON.stringify(s);
    allocate(10, s);
    expect(JSON.stringify(s)).toBe(copy);
  });

  describe('invalid input throws RangeError', () => {
    const bad: [string, number, any][] = [
      ['negative total', -1, S(1)],
      ['fractional total', 1.5, S(1)],
      ['NaN total', NaN, S(1)],
      ['Infinity total', Infinity, S(1)],
      ['unsafe total', Number.MAX_SAFE_INTEGER + 1, S(1)],
      ['empty shares', 10, []],
      ['negative weight', 10, S(1, -1)],
      ['NaN weight', 10, S(1, NaN)],
      ['Infinity weight', 10, S(1, Infinity)],
      ['all zero weights', 10, S(0, 0)],
      ['all zero weights with zero total', 0, S(0, 0)],
      ['non-number weight', 10, [{ id: 'a', weight: '1' }]],
      ['null share', 10, [null]],
      ['non-array shares', 10, undefined],
    ];
    for (const [name, t, s] of bad) it(name, () => expect(() => allocate(t, s)).toThrow(RangeError));
  });
});

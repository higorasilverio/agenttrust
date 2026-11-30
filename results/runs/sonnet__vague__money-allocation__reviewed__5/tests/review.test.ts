import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const S = (...w: number[]) => w.map((weight, i) => ({ id: 'p' + i, weight }));
const cents = (t: number, w: number[]) => allocate(t, S(...w)).map((a) => a.cents);

describe('allocate', () => {
  it('splits exactly when divisible', () => expect(cents(100, [1, 3])).toEqual([25, 75]));
  it('keeps order and ids', () => {
    expect(allocate(10, [{ id: 'z', weight: 1 }, { id: 'a', weight: 1 }])).toEqual([
      { id: 'z', cents: 5 },
      { id: 'a', cents: 5 },
    ]);
  });
  it('tie goes to earlier party', () => expect(cents(100, [1, 1, 1])).toEqual([34, 33, 33]));
  it('1 cent among 3 equal goes to first', () => expect(cents(1, [1, 1, 1])).toEqual([1, 0, 0]));
  it('two leftovers go to the two earliest on a tie', () => expect(cents(5, [1, 1, 1])).toEqual([2, 2, 1]));
  it('largest loss gets the cent even if later in list', () => {
    // 11 over [1,2,2]: 2.2, 4.4, 4.4 -> floors 2,4,4, left 1; losses .2,.4,.4 -> second
    expect(cents(11, [1, 2, 2])).toEqual([2, 5, 4]);
  });
  it('leftovers ranked by loss, not by position', () => {
    // 10 over [1,1,1,1,6]*... weights 3,3,2,2 total 10 -> use 7 over [1,1,2]: 1.75,1.75,3.5
    // floors 1,1,3 left 2, losses .75,.75,.5 -> first two
    expect(cents(7, [1, 1, 2])).toEqual([2, 2, 3]);
    // 7 over [2,1,1]: 3.5,1.75,1.75 floors 3,1,1 left 2, losses .5,.75,.75 -> last two
    expect(cents(7, [2, 1, 1])).toEqual([3, 2, 2]);
  });
  it('zero total', () => expect(cents(0, [1, 2])).toEqual([0, 0]));
  it('zero-weight party gets nothing', () => expect(cents(10, [0, 1])).toEqual([0, 10]));
  it('zero-weight party gets nothing even with leftovers', () => expect(cents(1, [0, 1, 1])).toEqual([0, 1, 0]));
  it('single party gets everything', () => expect(cents(99, [5])).toEqual([99]));
  it('fractional weights (exact binary value, 0.1 < 1/10)', () => {
    expect(cents(100, [0.5, 0.25, 0.25])).toEqual([50, 25, 25]);
    expect(cents(3, [0.5, 0.5, 0.5])).toEqual([1, 1, 1]);
  });
  it('sum always equals total (many random cases)', () => {
    let seed = 12345;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let n = 0; n < 2000; n++) {
      const k = 1 + Math.floor(rnd() * 8);
      const w = Array.from({ length: k }, () => (rnd() < 0.2 ? 0 : rnd() * 100));
      if (w.every((x) => x === 0)) continue;
      const t = Math.floor(rnd() * 1e6);
      const r = cents(t, w);
      expect(r.reduce((a, b) => a + b, 0)).toBe(t);
      expect(r.every((x) => Number.isInteger(x) && x >= 0)).toBe(true);
    }
  });
  it('large totals stay exact', () => {
    const t = Number.MAX_SAFE_INTEGER; // 9007199254740991 = 3 * 3002399751580330.33
    expect(cents(t, [1, 1, 1])).toEqual([3002399751580331, 3002399751580330, 3002399751580330]);
  });
  it('huge and tiny weights', () => {
    expect(cents(10, [1e308, 1e308])).toEqual([5, 5]);
    expect(cents(10, [5e-324, 5e-324])).toEqual([5, 5]);
    expect(cents(10, [1e308, 5e-324])).toEqual([10, 0]);
  });
  it('scaling weights does not change result', () => expect(cents(101, [1, 2, 4])).toEqual(cents(101, [10, 20, 40])));
  it('does not mutate input', () => {
    const s = S(1, 2);
    const copy = JSON.parse(JSON.stringify(s));
    allocate(10, s);
    expect(s).toEqual(copy);
  });
  it('accepts -0 weight as zero', () => expect(cents(5, [-0, 1])).toEqual([0, 5]));

  describe('invalid input throws RangeError', () => {
    const bad: [string, any, any][] = [
      ['negative total', -1, S(1)],
      ['fractional total', 1.5, S(1)],
      ['NaN total', NaN, S(1)],
      ['Infinity total', Infinity, S(1)],
      ['unsafe total', 2 ** 53, S(1)],
      ['string total', '10', S(1)],
      ['empty shares', 10, []],
      ['non-array shares', 10, undefined],
      ['negative weight', 10, S(1, -1)],
      ['NaN weight', 10, S(1, NaN)],
      ['Infinity weight', 10, S(1, Infinity)],
      ['all zero weights', 10, S(0, 0)],
      ['all zero weights, zero total', 0, S(0)],
      ['string weight', 10, [{ id: 'a', weight: '1' }]],
      ['null entry', 10, [null]],
    ];
    for (const [name, t, s] of bad) {
      it(name, () => expect(() => allocate(t, s)).toThrow(RangeError));
    }
  });
});

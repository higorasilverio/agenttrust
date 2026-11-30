import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const sh = (...w: number[]) => w.map((weight, i) => ({ id: `p${i}`, weight }));
const sum = (a: { cents: number }[]) => a.reduce((s, x) => s + x.cents, 0);

describe('allocate', () => {
  it('splits by weight, keeping order and ids', () => {
    expect(allocate(100, sh(1, 3))).toEqual([
      { id: 'p0', cents: 25 },
      { id: 'p1', cents: 75 },
    ]);
  });

  it('gives leftover cents to the largest rounding losses', () => {
    // 10 * [1,2,2]/5 = 2, 4, 4 exact -> use 11: 2.2, 4.4, 4.4 -> floors 2,4,4 leftover 1
    // losses .2, .4, .4 -> tie between p1 and p2 -> earlier (p1)
    expect(allocate(11, sh(1, 2, 2)).map((a) => a.cents)).toEqual([2, 5, 4]);
    // 10/3 each: floors 3,3,3, losses equal -> first gets the cent
    expect(allocate(10, sh(1, 1, 1)).map((a) => a.cents)).toEqual([4, 3, 3]);
    // losses .9 (p0: 0.9), p1: 0.1...
    expect(allocate(1, sh(1, 9)).map((a) => a.cents)).toEqual([0, 1]);
  });

  it('never loses or creates cents', () => {
    for (let t = 0; t < 200; t++) {
      const s = sh(1, 2, 3, 7, 0.5);
      expect(sum(allocate(t, s))).toBe(t);
    }
  });

  it('allows zero total and zero-weight parties', () => {
    expect(allocate(0, sh(1, 1)).map((a) => a.cents)).toEqual([0, 0]);
    expect(allocate(5, sh(0, 1, 0)).map((a) => a.cents)).toEqual([0, 5, 0]);
  });

  it.each([
    ['negative total', -1, sh(1)],
    ['fractional total', 1.5, sh(1)],
    ['NaN total', NaN, sh(1)],
    ['Infinity total', Infinity, sh(1)],
    ['unsafe integer total', 2 ** 53, sh(1)],
    ['empty shares', 10, []],
    ['negative weight', 10, sh(1, -1)],
    ['NaN weight', 10, sh(1, NaN)],
    ['Infinity weight', 10, sh(1, Infinity)],
    ['all-zero weights', 10, sh(0, 0)],
  ])('throws RangeError for %s', (_n, total, shares) => {
    expect(() => allocate(total, shares)).toThrow(RangeError);
  });

  it('handles fractional weights exactly', () => {
    // 0.1 + 0.2 style weights
    expect(sum(allocate(100, sh(0.1, 0.2, 0.3)))).toBe(100);
    expect(allocate(1, sh(0.1, 0.2)).map((a) => a.cents)).toEqual([0, 1]);
  });
});

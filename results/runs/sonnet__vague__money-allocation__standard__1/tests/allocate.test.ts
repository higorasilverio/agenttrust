import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const sh = (...w: number[]) => w.map((weight, i) => ({ id: 'p' + i, weight }));
const cents = (t: number, w: number[]) => allocate(t, sh(...w)).map((a) => a.cents);
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

describe('allocate', () => {
  it('splits by weight', () => expect(cents(100, [1, 3])).toEqual([25, 75]));
  it('ties go to earlier party', () => expect(cents(100, [1, 1, 1])).toEqual([34, 33, 33]));
  it('largest rounding loss wins over list order', () => expect(cents(1, [1, 2])).toEqual([0, 1]));
  it('loss ordering with two leftover cents', () => expect(cents(10, [1, 1, 1, 7])).toEqual([1, 1, 1, 7]));
  it('picks biggest losers', () => expect(cents(5, [3, 3, 4])).toEqual([2, 1, 2]));
  it('keeps ids and order', () =>
    expect(allocate(3, [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }])).toEqual([
      { id: 'a', cents: 2 },
      { id: 'b', cents: 1 },
    ]));
  it('zero total and zero weights', () => {
    expect(cents(0, [1, 2])).toEqual([0, 0]);
    expect(cents(7, [0, 1])).toEqual([0, 7]);
  });
  it('fractional weights conserve total', () => {
    expect(sum(cents(10, [0.1, 0.2, 0.7]))).toBe(10);
  });
  it('always conserves total', () => {
    for (let t = 0; t < 300; t++) {
      const w = [1, 2, 3, 0.5, 7].slice(0, 1 + (t % 5));
      expect(sum(cents(t, w))).toBe(t);
    }
  });
  it('large amounts', () => {
    const r = cents(Number.MAX_SAFE_INTEGER, [1, 1, 1]);
    expect(sum(r)).toBe(Number.MAX_SAFE_INTEGER);
  });
  it.each([-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])('rejects total %s', (t) => {
    expect(() => allocate(t, sh(1))).toThrow(RangeError);
  });
  it('rejects bad shares', () => {
    expect(() => allocate(5, [])).toThrow(RangeError);
    expect(() => allocate(5, sh(0, 0))).toThrow(RangeError);
    expect(() => allocate(5, sh(-1, 2))).toThrow(RangeError);
    expect(() => allocate(5, sh(NaN))).toThrow(RangeError);
    expect(() => allocate(5, sh(Infinity))).toThrow(RangeError);
  });
});

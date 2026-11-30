import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const mk = (...w: number[]) => w.map((weight, i) => ({ id: 'p' + i, weight }));
const cents = (t: number, w: number[]) => allocate(t, mk(...w)).map((a) => a.cents);
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

describe('allocate', () => {
  it('splits 100 three ways', () => expect(cents(100, [1, 1, 1])).toEqual([34, 33, 33]));
  it('respects weights', () => expect(cents(100, [1, 3])).toEqual([25, 75]));
  it('keeps ids and order', () => {
    expect(allocate(10, [{ id: 'b', weight: 1 }, { id: 'a', weight: 1 }])).toEqual([
      { id: 'b', cents: 5 },
      { id: 'a', cents: 5 },
    ]);
  });
  it('largest fraction first, ties by position', () => {
    expect(cents(10, [1, 2, 2])).toEqual([2, 4, 4]);
    expect(cents(2, [1, 1, 1])).toEqual([1, 1, 0]);
    expect(cents(1, [1, 3, 3])).toEqual([0, 1, 0]);
    expect(cents(10, [3, 3, 4, 0])).toEqual([3, 3, 4, 0]);
  });
  it('zero weight gets 0', () => expect(cents(5, [0, 1, 0])).toEqual([0, 5, 0]));
  it('zero total', () => {
    expect(cents(0, [1, 2])).toEqual([0, 0]);
    expect(cents(0, [0, 0])).toEqual([0, 0]);
    expect(allocate(0, [])).toEqual([]);
  });
  it('handles fractional weights exactly', () => {
    expect(sum(cents(10, [0.1, 0.2, 0.7]))).toBe(10);
    expect(cents(3, [0.5, 0.5, 1e-300])).toEqual([2, 1, 0]);
  });
  it('always sums to total', () => {
    for (let t = 0; t < 200; t++) {
      const w = [Math.random(), 0, Math.random() * 5, 3, 1e-9];
      const r = cents(t, w);
      expect(sum(r)).toBe(t);
      expect(r[1]).toBe(0);
    }
  });
  it('large totals', () => {
    expect(sum(cents(Number.MAX_SAFE_INTEGER, [1, 1, 1]))).toBe(Number.MAX_SAFE_INTEGER);
  });
  it('throws RangeError', () => {
    expect(() => allocate(-1, mk(1))).toThrow(RangeError);
    expect(() => allocate(1.5, mk(1))).toThrow(RangeError);
    expect(() => allocate(NaN, mk(1))).toThrow(RangeError);
    expect(() => allocate(1, mk(-1, 1))).toThrow(RangeError);
    expect(() => allocate(1, mk(NaN))).toThrow(RangeError);
    expect(() => allocate(1, mk(Infinity))).toThrow(RangeError);
    expect(() => allocate(1, [])).toThrow(RangeError);
    expect(() => allocate(1, mk(0, 0))).toThrow(RangeError);
  });
  it('does not mutate input', () => {
    const s = mk(1, 2, 3);
    const copy = JSON.parse(JSON.stringify(s));
    allocate(100, s);
    expect(s).toEqual(copy);
  });
});

import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const sh = (...w: number[]) => w.map((weight, i) => ({ id: `p${i}`, weight }));
const cents = (t: number, w: number[]) => allocate(t, sh(...w)).map((a) => a.cents);
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

describe('allocate', () => {
  it('splits 100 three ways', () => expect(cents(100, [1, 1, 1])).toEqual([34, 33, 33]));
  it('weights 1 and 3', () => expect(cents(100, [1, 3])).toEqual([25, 75]));
  it('largest fraction first', () => expect(cents(10, [1, 2, 4])).toEqual([1, 3, 6]));
  it('zero weight gets 0', () => expect(cents(1, [0, 1, 1])).toEqual([0, 1, 0]));
  it('keeps ids and order', () => {
    const r = allocate(5, [{ id: 'b', weight: 1 }, { id: 'a', weight: 1 }]);
    expect(r).toEqual([{ id: 'b', cents: 3 }, { id: 'a', cents: 2 }]);
  });
  it('total 0', () => {
    expect(cents(0, [1, 2])).toEqual([0, 0]);
    expect(allocate(0, [])).toEqual([]);
    expect(cents(0, [0, 0])).toEqual([0, 0]);
  });
  it('fractional weights', () => {
    expect(cents(1000, [0.1, 0.2, 0.3])).toEqual([167, 333, 500]);
  });
  it('tiny weights', () => expect(cents(1, [1e-300, 3e-300])).toEqual([0, 1]));
  it('large totals stay exact', () => {
    const t = Number.MAX_SAFE_INTEGER;
    expect(sum(cents(t, [1, 1, 1]))).toBe(t);
  });
  it('throws RangeError', () => {
    expect(() => allocate(-1, sh(1))).toThrow(RangeError);
    expect(() => allocate(1.5, sh(1))).toThrow(RangeError);
    expect(() => allocate(NaN, sh(1))).toThrow(RangeError);
    expect(() => allocate(1, sh(-1, 1))).toThrow(RangeError);
    expect(() => allocate(1, sh(Infinity))).toThrow(RangeError);
    expect(() => allocate(0, sh(NaN))).toThrow(RangeError);
    expect(() => allocate(1, [])).toThrow(RangeError);
    expect(() => allocate(1, sh(0, 0))).toThrow(RangeError);
  });
  it('does not mutate input', () => {
    const s = sh(1, 2, 3);
    const copy = JSON.parse(JSON.stringify(s));
    allocate(100, s);
    expect(s).toEqual(copy);
  });
  it('random inputs sum exactly and zero weights get 0', () => {
    for (let i = 0; i < 200; i++) {
      const w = Array.from({ length: 1 + (i % 7) }, () => Math.floor(Math.random() * 5));
      const t = Math.floor(Math.random() * 10000);
      if (sum(w) === 0 && t > 0) continue;
      const r = cents(t, w);
      expect(sum(r)).toBe(t);
      r.forEach((c, j) => {
        if (w[j] === 0) expect(c).toBe(0);
      });
    }
  });
});

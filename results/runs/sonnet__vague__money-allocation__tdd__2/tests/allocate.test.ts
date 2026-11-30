import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const s = (...w: number[]) => w.map((weight, i) => ({ id: `p${i}`, weight }));
const cents = (t: number, w: number[]) => allocate(t, s(...w)).map((a) => a.cents);

describe('validation', () => {
  it('rejects bad totals', () => {
    for (const t of [-1, 1.5, NaN, Infinity]) expect(() => allocate(t, s(1))).toThrow(RangeError);
  });
  it('rejects empty shares, bad weights, zero weight sum', () => {
    expect(() => allocate(10, [])).toThrow(RangeError);
    for (const w of [-1, NaN, Infinity]) expect(() => allocate(10, s(1, w))).toThrow(RangeError);
    expect(() => allocate(10, s(0, 0))).toThrow(RangeError);
  });
});

describe('allocation', () => {
  it('splits exactly by weight, keeping ids and order', () => {
    expect(allocate(100, s(1, 3))).toEqual([
      { id: 'p0', cents: 25 },
      { id: 'p1', cents: 75 },
    ]);
  });
  it('gives leftover cents to biggest rounding loss', () => {
    expect(cents(10, [1, 1, 1])).toEqual([4, 3, 3]);
    expect(cents(10, [1, 2, 2])).toEqual([2, 4, 4]);
    expect(cents(5, [1, 3, 0])).toEqual([1, 4, 0]);
    expect(cents(3, [1, 3])).toEqual([1, 2]);
  });
  it('breaks ties by earlier position', () => {
    expect(cents(1, [1, 1])).toEqual([1, 0]);
    expect(cents(2, [1, 1, 1])).toEqual([1, 1, 0]);
  });
  it('never gives cents to zero-weight parties and handles zero total', () => {
    expect(cents(1, [0, 1, 1])).toEqual([0, 1, 0]);
    expect(cents(0, [1, 2])).toEqual([0, 0]);
  });
  it('conserves the total', () => {
    for (let t = 0; t < 200; t++)
      for (const w of [[1, 1, 1], [0.1, 0.2, 0.7], [3, 7, 11, 13], [1e-3, 5]])
        expect(cents(t, w).reduce((a, b) => a + b, 0)).toBe(t);
  });
});

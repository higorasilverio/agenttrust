import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const s = (...w: number[]) => w.map((weight, i) => ({ id: 'p' + i, weight }));
const cents = (t: number, w: number[]) => allocate(t, s(...w)).map((a) => a.cents);
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

describe('allocate', () => {
  it('splits evenly', () => expect(cents(100, [1, 1])).toEqual([50, 50]));
  it('ties go to earlier party', () => expect(cents(100, [1, 1, 1])).toEqual([34, 33, 33]));
  it('gives leftover to biggest rounding loss', () => expect(cents(5, [1, 3, 3])).toEqual([1, 2, 2]));
  it('remainder beats position', () => expect(cents(4, [1, 2, 2])).toEqual([1, 2, 1]));
  it('keeps ids and order', () => {
    expect(allocate(10, [{ id: 'a', weight: 1 }, { id: 'b', weight: 3 }])).toEqual([
      { id: 'a', cents: 3 },
      { id: 'b', cents: 7 },
    ]);
  });
  it('zero total', () => expect(cents(0, [1, 2])).toEqual([0, 0]));
  it('zero weight gets nothing', () => expect(cents(7, [0, 1])).toEqual([0, 7]));
  it('single party', () => expect(cents(99, [5])).toEqual([99]));
  it('fractional weights are exact', () => expect(cents(1, [0.1, 0.1, 0.1])).toEqual([1, 0, 0]));
  it('never loses or creates cents', () => {
    for (let t = 0; t < 200; t++) expect(sum(cents(t, [1, 2, 3, 0.7, 11]))).toBe(t);
  });
  it('handles large totals', () => {
    expect(sum(cents(Number.MAX_SAFE_INTEGER, [1, 1, 1]))).toBe(Number.MAX_SAFE_INTEGER);
  });
  it('throws RangeError on invalid input', () => {
    for (const t of [-1, 1.5, NaN, Infinity, 2 ** 60]) expect(() => allocate(t, s(1))).toThrow(RangeError);
    expect(() => allocate(1, [])).toThrow(RangeError);
    expect(() => allocate(1, s(0, 0))).toThrow(RangeError);
    expect(() => allocate(1, s(-1, 2))).toThrow(RangeError);
    expect(() => allocate(1, s(NaN))).toThrow(RangeError);
    expect(() => allocate(1, s(Infinity))).toThrow(RangeError);
  });
});

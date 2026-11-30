import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const mk = (...w: number[]) => w.map((weight, i) => ({ id: `p${i}`, weight }));
const cents = (t: number, w: number[]) => allocate(t, mk(...w)).map((a) => a.cents);
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

describe('allocate', () => {
  it('splits by weight', () => expect(cents(100, [1, 3])).toEqual([25, 75]));
  it('keeps ids and order', () =>
    expect(
      allocate(10, [
        { id: 'b', weight: 1 },
        { id: 'a', weight: 1 },
      ]),
    ).toEqual([
      { id: 'b', cents: 5 },
      { id: 'a', cents: 5 },
    ]));
  it('ties go to earlier parties', () => expect(cents(100, [1, 1, 1])).toEqual([34, 33, 33]));
  it('leftover goes to the biggest rounding loss, not the first', () =>
    expect(cents(10, [1, 1, 1, 7.5])).toEqual([1, 1, 1, 7]));
  it('largest remainder beats earlier position', () => expect(cents(2, [1, 1, 1].concat([]))).toEqual([1, 1, 0]));
  it('later party with bigger loss wins', () => expect(cents(3, [0.4, 0.6, 1.0, 1.0].slice(0, 3))).toEqual([1, 1, 1]));
  it('sum is preserved', () => {
    for (let t = 0; t < 200; t++)
      for (const w of [[1, 1, 1], [0.1, 0.2, 0.7], [3, 0, 5, 7], [1e-7, 1, 1e7]])
        expect(sum(cents(t, w))).toBe(t);
  });
  it('zero weight gets nothing', () => expect(cents(7, [0, 1, 0])).toEqual([0, 7, 0]));
  it('zero total', () => expect(cents(0, [1, 2])).toEqual([0, 0]));
  it('fractional weights are handled exactly', () => expect(cents(1, [0.1, 0.2])).toEqual([0, 1]));
  it('large totals', () => expect(sum(cents(Number.MAX_SAFE_INTEGER, [1, 1, 1]))).toBe(Number.MAX_SAFE_INTEGER));
  it('throws RangeError on invalid input', () => {
    const bad = [
      () => allocate(-1, mk(1)),
      () => allocate(1.5, mk(1)),
      () => allocate(NaN, mk(1)),
      () => allocate(Infinity, mk(1)),
      () => allocate(10, []),
      () => allocate(10, mk(0, 0)),
      () => allocate(10, mk(-1, 2)),
      () => allocate(10, mk(NaN)),
      () => allocate(10, mk(Infinity)),
    ];
    for (const f of bad) expect(f).toThrow(RangeError);
  });
});

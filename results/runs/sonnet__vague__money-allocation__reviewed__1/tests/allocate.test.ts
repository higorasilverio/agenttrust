import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const sh = (...w: number[]) => w.map((weight, i) => ({ id: `s${i}`, weight }));
const cents = (t: number, w: number[]) => allocate(t, sh(...w)).map((a) => a.cents);
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

describe('allocate', () => {
  it('splits evenly', () => expect(cents(100, [1, 1])).toEqual([50, 50]));
  it('ties go to earlier party', () => expect(cents(100, [1, 1, 1])).toEqual([34, 33, 33]));
  it('two leftover cents on tie', () => expect(cents(5, [1, 1, 1])).toEqual([2, 2, 1]));
  it('biggest rounding loss wins over earlier party', () => {
    // 10 with [1,3,3]: 1.428, 4.285, 4.285 -> floors 1,4,4, one left; first lost the most
    expect(cents(10, [1, 3, 3])).toEqual([2, 4, 4]);
    // 10 with [3,3,1]: 4.285,4.285,1.428 -> third has biggest loss
    expect(cents(10, [3, 3, 1])).toEqual([4, 4, 2]);
  });
  it('weights 1 and 3', () => expect(cents(10, [1, 3])).toEqual([3, 7]));
  it('keeps ids and order', () => {
    expect(allocate(7, [{ id: 'a', weight: 2 }, { id: 'b', weight: 1 }])).toEqual([
      { id: 'a', cents: 5 },
      { id: 'b', cents: 2 },
    ]);
  });
  it('zero total', () => expect(cents(0, [1, 2])).toEqual([0, 0]));
  it('zero weight gets nothing', () => expect(cents(5, [0, 1])).toEqual([0, 5]));
  it('single party', () => expect(cents(99, [4])).toEqual([99]));
  it('fractional weights are exact', () => expect(cents(1, [0.1, 0.1, 0.1])).toEqual([1, 0, 0]));
  it('sum is always preserved', () => {
    for (let t = 0; t < 300; t++) {
      expect(sum(cents(t, [1, 2, 3, 7, 0.5, 0]))).toBe(t);
    }
  });
  it('large amounts', () => {
    expect(sum(cents(Number.MAX_SAFE_INTEGER, [1, 1, 1]))).toBe(Number.MAX_SAFE_INTEGER);
  });
  it('throws RangeError on invalid input', () => {
    expect(() => allocate(-1, sh(1))).toThrow(RangeError);
    expect(() => allocate(1.5, sh(1))).toThrow(RangeError);
    expect(() => allocate(NaN, sh(1))).toThrow(RangeError);
    expect(() => allocate(10, [])).toThrow(RangeError);
    expect(() => allocate(10, sh(0, 0))).toThrow(RangeError);
    expect(() => allocate(10, sh(-1, 2))).toThrow(RangeError);
    expect(() => allocate(10, sh(NaN))).toThrow(RangeError);
    expect(() => allocate(10, sh(Infinity))).toThrow(RangeError);
  });
});

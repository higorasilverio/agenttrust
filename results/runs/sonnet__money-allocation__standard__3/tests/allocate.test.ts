import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const s = (...w: number[]) => w.map((weight, i) => ({ id: 'p' + i, weight }));
const cents = (t: number, w: number[]) => allocate(t, s(...w)).map((a) => a.cents);

describe('allocate', () => {
  it('splits 100 three ways', () => expect(cents(100, [1, 1, 1])).toEqual([34, 33, 33]));
  it('keeps ids and order', () => {
    expect(allocate(10, [{ id: 'x', weight: 1 }, { id: 'y', weight: 3 }])).toEqual([
      { id: 'x', cents: 3 },
      { id: 'y', cents: 7 },
    ]);
  });
  it('largest fractional part first', () => expect(cents(10, [1, 1, 5])).toEqual([2, 1, 7]));
  it('ties go to earlier party', () => expect(cents(2, [1, 1, 1])).toEqual([1, 1, 0]));
  it('zero weight gets 0', () => expect(cents(5, [0, 1, 0, 1])).toEqual([0, 3, 0, 2]));
  it('fractional weights', () => expect(cents(100, [0.1, 0.2])).toEqual([33, 67]));
  it('total 0', () => {
    expect(cents(0, [1, 2])).toEqual([0, 0]);
    expect(cents(0, [0, 0])).toEqual([0, 0]);
    expect(allocate(0, [])).toEqual([]);
  });
  it('sums exactly', () => {
    for (let t = 0; t < 200; t++) {
      expect(cents(t, [3, 0, 7, 1.5, 11]).reduce((a, b) => a + b, 0)).toBe(t);
    }
  });
  it('handles huge weights', () => expect(cents(3, [1e308, 1e308, 1e308])).toEqual([1, 1, 1]));
  it('throws RangeError', () => {
    expect(() => allocate(-1, s(1))).toThrow(RangeError);
    expect(() => allocate(1.5, s(1))).toThrow(RangeError);
    expect(() => allocate(NaN, s(1))).toThrow(RangeError);
    expect(() => allocate(1, s(-1, 2))).toThrow(RangeError);
    expect(() => allocate(1, s(NaN))).toThrow(RangeError);
    expect(() => allocate(1, s(Infinity))).toThrow(RangeError);
    expect(() => allocate(1, [])).toThrow(RangeError);
    expect(() => allocate(1, s(0, 0))).toThrow(RangeError);
  });
  it('does not mutate input', () => {
    const input = s(1, 2, 3);
    const copy = JSON.parse(JSON.stringify(input));
    allocate(100, input);
    expect(input).toEqual(copy);
  });
});

import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const sh = (...w: number[]) => w.map((weight, i) => ({ id: `s${i}`, weight }));
const cents = (t: number, w: number[]) => allocate(t, sh(...w)).map((a) => a.cents);

describe('allocate', () => {
  it('splits evenly', () => expect(cents(100, [1, 1])).toEqual([50, 50]));
  it('weights 1:3', () => expect(cents(100, [1, 3])).toEqual([25, 75]));
  it('tie goes to earlier party', () => expect(cents(100, [1, 1, 1])).toEqual([34, 33, 33]));
  it('largest remainder wins over position', () => expect(cents(5, [1, 3, 3])).toEqual([1, 2, 2]));
  it('later party with bigger loss gets the cent', () => expect(cents(10, [1, 1, 2])).toEqual([3, 2, 5]));
  it('keeps ids and order', () => {
    expect(allocate(7, [{ id: 'a', weight: 1 }, { id: 'b', weight: 2 }])).toEqual([
      { id: 'a', cents: 2 },
      { id: 'b', cents: 5 },
    ]);
  });
  it('zero total', () => expect(cents(0, [1, 2])).toEqual([0, 0]));
  it('zero weight party gets nothing', () => expect(cents(1, [0, 1, 1])).toEqual([0, 1, 0]));
  it('fractional weights', () => expect(cents(100, [0.1, 0.2, 0.7])).toEqual([10, 20, 70]));
  it('never loses or creates cents', () => {
    for (let t = 0; t < 300; t++) {
      const w = Array.from({ length: 1 + (t % 7) }, (_, i) => ((t * 31 + i * 17) % 11) + (i === 0 ? 1 : 0));
      const r = cents(t * 13, w);
      expect(r.reduce((a, b) => a + b, 0)).toBe(t * 13);
      expect(r.every((x) => Number.isInteger(x) && x >= 0)).toBe(true);
    }
  });
  it('rejects invalid input', () => {
    expect(() => allocate(-1, sh(1))).toThrow(RangeError);
    expect(() => allocate(1.5, sh(1))).toThrow(RangeError);
    expect(() => allocate(NaN, sh(1))).toThrow(RangeError);
    expect(() => allocate(10, [])).toThrow(RangeError);
    expect(() => allocate(10, sh(0, 0))).toThrow(RangeError);
    expect(() => allocate(10, sh(-1, 2))).toThrow(RangeError);
    expect(() => allocate(10, sh(NaN))).toThrow(RangeError);
    expect(() => allocate(10, sh(Infinity, 1))).toThrow(RangeError);
  });
});

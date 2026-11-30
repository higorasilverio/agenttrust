import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const s = (...w: number[]) => w.map((weight, i) => ({ id: `p${i}`, weight }));
const cents = (t: number, w: number[]) => allocate(t, s(...w)).map((a) => a.cents);

describe('allocate', () => {
  it('splits by weight, keeping ids and order', () => {
    expect(allocate(100, s(1, 3))).toEqual([
      { id: 'p0', cents: 25 },
      { id: 'p1', cents: 75 },
    ]);
  });

  it('gives leftover cents to the largest rounding losses', () => {
    // exact: 33.33.., 66.66.. -> floors 33, 66, leftover 1 goes to the .66
    expect(cents(100, [1, 2])).toEqual([33, 67]);
    // exact 0.3,0.3,0.4 of 1 cent -> goes to the .4 party
    expect(cents(1, [3, 3, 4])).toEqual([0, 0, 1]);
  });

  it('breaks ties in favour of the earlier party', () => {
    expect(cents(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(cents(2, [1, 1, 1])).toEqual([1, 1, 0]);
  });

  it('never loses or creates cents', () => {
    for (let t = 0; t < 200; t++) {
      const w = [1, 2, 3, 7, 11];
      expect(cents(t, w).reduce((a, b) => a + b, 0)).toBe(t);
    }
  });

  it('is exact for large amounts', () => {
    expect(cents(Number.MAX_SAFE_INTEGER, [1, 1, 1]).reduce((a, b) => a + b, 0)).toBe(
      Number.MAX_SAFE_INTEGER,
    );
  });

  it('handles decimal weights exactly', () => {
    expect(cents(3, [0.1, 0.1, 0.1])).toEqual([1, 1, 1]);
    expect(cents(1, [0.1, 0.2])).toEqual([0, 1]);
  });

  it('gives zero to zero-weight parties', () => {
    expect(cents(5, [0, 1, 0])).toEqual([0, 5, 0]);
  });
});

describe('allocate invalid input', () => {
  const bad = (t: number, w: number[]) => () => allocate(t, s(...w));
  it('rejects bad totals', () => {
    for (const t of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      expect(bad(t, [1])).toThrow(RangeError);
    }
  });
  it('rejects empty shares', () => {
    expect(bad(10, [])).toThrow(RangeError);
  });
  it('rejects bad weights', () => {
    for (const w of [-1, NaN, Infinity]) expect(bad(10, [1, w])).toThrow(RangeError);
  });
  it('rejects all-zero weights', () => {
    expect(bad(10, [0, 0])).toThrow(RangeError);
  });
});

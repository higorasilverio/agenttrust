import { describe, it, expect } from 'vitest';
import { allocate, type Share } from '../src/index';

const sum = (xs: { cents: number }[]) => xs.reduce((a, x) => a + x.cents, 0);
const cents = (xs: { id: string; cents: number }[]) => xs.map((x) => x.cents);

describe('allocate', () => {
  it('splits 100 cents between three equal parties as 34, 33, 33', () => {
    const result = allocate(100, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    expect(result).toEqual([
      { id: 'a', cents: 34 },
      { id: 'b', cents: 33 },
      { id: 'c', cents: 33 },
    ]);
  });

  it('keeps ids and order of the input', () => {
    const result = allocate(10, [
      { id: 'z', weight: 1 },
      { id: 'a', weight: 2 },
    ]);
    expect(result.map((r) => r.id)).toEqual(['z', 'a']);
  });

  it('uses weights 1 and 3 as 25% and 75%', () => {
    const result = allocate(100, [
      { id: 'x', weight: 1 },
      { id: 'y', weight: 3 },
    ]);
    expect(cents(result)).toEqual([25, 75]);
  });

  it('gives leftover cents to the largest fractional part first', () => {
    // 10 * 1/6 = 1.67, 10 * 2/6 = 3.33, 10 * 3/6 = 5 -> floors 1,3,5 (sum 9), leftover 1
    // fractions: 2/3, 1/3, 0 -> first party gets the extra cent
    const result = allocate(10, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 2 },
      { id: 'c', weight: 3 },
    ]);
    expect(cents(result)).toEqual([2, 3, 5]);
  });

  it('breaks ties in favour of the party that comes first', () => {
    // 1 cent among 3 equal parties with 1/3 each: all tie, first gets it
    const result = allocate(1, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    expect(cents(result)).toEqual([1, 0, 0]);
  });

  it('gives a zero-weight party always 0', () => {
    const result = allocate(7, [
      { id: 'a', weight: 0 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 0 },
      { id: 'd', weight: 1 },
    ]);
    expect(cents(result)).toEqual([0, 4, 0, 3]);
  });

  it('gives every party 0 when totalCents is 0', () => {
    const result = allocate(0, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 5 },
    ]);
    expect(result).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 0 },
    ]);
  });

  it('returns an empty list for an empty list with totalCents 0', () => {
    expect(allocate(0, [])).toEqual([]);
  });

  it('returns zeros when totalCents is 0 and all weights are 0', () => {
    expect(
      allocate(0, [
        { id: 'a', weight: 0 },
        { id: 'b', weight: 0 },
      ]),
    ).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 0 },
    ]);
  });

  it('handles non-integer weights exactly', () => {
    // 0.1 and 0.2 are not exact in binary, but the ratio is 1:2
    const result = allocate(3, [
      { id: 'a', weight: 0.1 },
      { id: 'b', weight: 0.2 },
    ]);
    expect(cents(result)).toEqual([1, 2]);
  });

  it('handles very large totals without losing cents', () => {
    const total = Number.MAX_SAFE_INTEGER;
    const shares: Share[] = [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
      { id: 'd', weight: 7 },
    ];
    const result = allocate(total, shares);
    expect(sum(result)).toBe(total);
  });

  it('never changes the input', () => {
    const shares: Share[] = [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 2 },
    ];
    const copy = JSON.parse(JSON.stringify(shares));
    allocate(50, shares);
    expect(shares).toEqual(copy);
  });

  describe('property: totals always add up exactly', () => {
    it('sums to totalCents for many pseudo-random inputs', () => {
      let seed = 12345;
      const rand = () => {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        return seed / 0x7fffffff;
      };
      for (let round = 0; round < 500; round++) {
        const total = Math.floor(rand() * 100000);
        const n = 1 + Math.floor(rand() * 8);
        const shares: Share[] = Array.from({ length: n }, (_, i) => ({
          id: `p${i}`,
          weight: rand() < 0.2 ? 0 : Math.floor(rand() * 1000) / 10,
        }));
        const hasWeight = shares.some((s) => s.weight > 0);
        if (total > 0 && !hasWeight) continue;
        const result = allocate(total, shares);
        expect(sum(result)).toBe(total);
        for (const r of result) {
          expect(Number.isInteger(r.cents)).toBe(true);
          expect(r.cents).toBeGreaterThanOrEqual(0);
        }
      }
    });
  });

  describe('errors', () => {
    it('throws RangeError for a negative totalCents', () => {
      expect(() => allocate(-1, [{ id: 'a', weight: 1 }])).toThrow(RangeError);
    });

    it('throws RangeError for a non-integer totalCents', () => {
      expect(() => allocate(1.5, [{ id: 'a', weight: 1 }])).toThrow(RangeError);
      expect(() => allocate(NaN, [{ id: 'a', weight: 1 }])).toThrow(RangeError);
      expect(() => allocate(Infinity, [{ id: 'a', weight: 1 }])).toThrow(RangeError);
    });

    it('throws RangeError for a negative weight', () => {
      expect(() => allocate(10, [{ id: 'a', weight: -1 }])).toThrow(RangeError);
    });

    it('throws RangeError for a non-finite weight', () => {
      expect(() => allocate(10, [{ id: 'a', weight: NaN }])).toThrow(RangeError);
      expect(() => allocate(10, [{ id: 'a', weight: Infinity }])).toThrow(RangeError);
    });

    it('throws RangeError when totalCents > 0 and the list is empty', () => {
      expect(() => allocate(5, [])).toThrow(RangeError);
    });

    it('throws RangeError when totalCents > 0 and every weight is 0', () => {
      expect(() =>
        allocate(5, [
          { id: 'a', weight: 0 },
          { id: 'b', weight: 0 },
        ]),
      ).toThrow(RangeError);
    });
  });
});

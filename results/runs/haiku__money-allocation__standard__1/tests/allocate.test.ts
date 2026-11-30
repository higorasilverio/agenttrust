import { describe, it, expect } from 'vitest';
import { allocate, type Share } from '../src/index';

const cents = (result: { id: string; cents: number }[]) => result.map((r) => r.cents);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe('allocate', () => {
  it('splits 100 cents between three equal parties as 34, 33, 33', () => {
    const shares: Share[] = [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ];
    expect(allocate(100, shares)).toEqual([
      { id: 'a', cents: 34 },
      { id: 'b', cents: 33 },
      { id: 'c', cents: 33 },
    ]);
  });

  it('keeps the input order and ids', () => {
    const shares: Share[] = [
      { id: 'z', weight: 1 },
      { id: 'a', weight: 3 },
    ];
    const result = allocate(100, shares);
    expect(result.map((r) => r.id)).toEqual(['z', 'a']);
    expect(cents(result)).toEqual([25, 75]);
  });

  it('gives the leftover cent to the largest fractional part, not the largest weight', () => {
    // exact shares: 10 * 1/3 = 3.33, 10 * 2/3 = 6.67 -> 3 + 6 = 9, leftover 1 goes to the 6.67 party
    const result = allocate(10, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 2 },
    ]);
    expect(cents(result)).toEqual([3, 7]);
  });

  it('breaks fractional-part ties in favour of the earlier party', () => {
    // 5 * 1/4 = 1.25 for each of four parties -> floors 1,1,1,1, leftover 1 goes to the first
    const shares = ['a', 'b', 'c', 'd'].map((id) => ({ id, weight: 1 }));
    expect(cents(allocate(5, shares))).toEqual([2, 1, 1, 1]);
  });

  it('handles non-integer weights exactly', () => {
    // 0.1 and 0.2 are exactly 1:2 as doubles, so 3 cents -> 1 and 2
    expect(
      cents(
        allocate(3, [
          { id: 'a', weight: 0.1 },
          { id: 'b', weight: 0.2 },
        ]),
      ),
    ).toEqual([1, 2]);
  });

  it('always sums to exactly totalCents for many random inputs', () => {
    let seed = 12345;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let round = 0; round < 500; round++) {
      const n = 1 + Math.floor(rand() * 8);
      const shares: Share[] = Array.from({ length: n }, (_, i) => ({
        id: `p${i}`,
        weight: Math.floor(rand() * 20) / 4,
      }));
      if (!shares.some((s) => s.weight > 0)) shares[0].weight = 1;
      const total = Math.floor(rand() * 100000);
      const result = allocate(total, shares);
      expect(sum(cents(result))).toBe(total);
      for (const r of result) {
        expect(Number.isInteger(r.cents)).toBe(true);
        expect(r.cents).toBeGreaterThanOrEqual(0);
      }
      result.forEach((r, i) => {
        if (shares[i].weight === 0) expect(r.cents).toBe(0);
      });
    }
  });

  it('gives a zero-weight party nothing', () => {
    const result = allocate(10, [
      { id: 'a', weight: 0 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 0 },
    ]);
    expect(cents(result)).toEqual([0, 10, 0]);
  });

  it('gives everyone 0 when totalCents is 0', () => {
    const result = allocate(0, [
      { id: 'a', weight: 2 },
      { id: 'b', weight: 5 },
    ]);
    expect(cents(result)).toEqual([0, 0]);
  });

  it('returns an empty list for an empty list with totalCents 0', () => {
    expect(allocate(0, [])).toEqual([]);
  });

  it('does not change the input', () => {
    const shares: Share[] = [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 2 },
    ];
    const snapshot = JSON.parse(JSON.stringify(shares));
    allocate(100, shares);
    expect(shares).toEqual(snapshot);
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
      expect(() => allocate(10, [{ id: 'a', weight: -1 }, { id: 'b', weight: 2 }])).toThrow(RangeError);
    });

    it('throws RangeError for a non-finite weight', () => {
      expect(() => allocate(10, [{ id: 'a', weight: NaN }])).toThrow(RangeError);
      expect(() => allocate(10, [{ id: 'a', weight: Infinity }])).toThrow(RangeError);
    });

    it('throws RangeError when money is left but the list is empty', () => {
      expect(() => allocate(1, [])).toThrow(RangeError);
    });

    it('throws RangeError when money is left but every weight is 0', () => {
      expect(() =>
        allocate(1, [
          { id: 'a', weight: 0 },
          { id: 'b', weight: 0 },
        ]),
      ).toThrow(RangeError);
    });
  });
});

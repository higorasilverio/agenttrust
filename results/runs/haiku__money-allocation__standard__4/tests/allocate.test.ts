import { describe, it, expect } from 'vitest';
import { allocate, type Share } from '../src/index';

const cents = (r: { cents: number }[]) => r.map((a) => a.cents);
const sum = (r: { cents: number }[]) => r.reduce((acc, a) => acc + a.cents, 0);

describe('allocate', () => {
  it('splits 100 cents between three equal parties as 34, 33, 33', () => {
    const r = allocate(100, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    expect(r).toEqual([
      { id: 'a', cents: 34 },
      { id: 'b', cents: 33 },
      { id: 'c', cents: 33 },
    ]);
  });

  it('gives the leftover cent to the largest fractional part, not the first party', () => {
    // 10 cents, weights 1:2 -> exact 3.33 and 6.67; b has the larger fraction.
    const r = allocate(10, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 2 },
    ]);
    expect(cents(r)).toEqual([3, 7]);
  });

  it('keeps the order and ids of the input', () => {
    const r = allocate(7, [
      { id: 'z', weight: 1 },
      { id: 'y', weight: 1 },
      { id: 'x', weight: 1 },
    ]);
    expect(r.map((a) => a.id)).toEqual(['z', 'y', 'x']);
  });

  it('breaks a tie in favour of the party that comes first', () => {
    expect(cents(allocate(1, [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }]))).toEqual([1, 0]);
    expect(cents(allocate(1, [{ id: 'b', weight: 1 }, { id: 'a', weight: 1 }]))).toEqual([1, 0]);
  });

  it('always gives a weight-0 party 0 cents', () => {
    const r = allocate(5, [
      { id: 'a', weight: 0 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    expect(r).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 3 },
      { id: 'c', cents: 2 },
    ]);
  });

  it('gives every party 0 when totalCents is 0', () => {
    const r = allocate(0, [
      { id: 'a', weight: 3 },
      { id: 'b', weight: 0 },
    ]);
    expect(r).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 0 },
    ]);
  });

  it('returns an empty list for 0 cents and no shares', () => {
    expect(allocate(0, [])).toEqual([]);
  });

  it('allows 0 cents when every weight is 0', () => {
    expect(cents(allocate(0, [{ id: 'a', weight: 0 }]))).toEqual([0]);
  });

  it('handles fractional weights exactly', () => {
    // 0.2 is exactly 2 × 0.1 in binary, so the shares are exactly 1 and 2.
    expect(cents(allocate(3, [{ id: 'a', weight: 0.1 }, { id: 'b', weight: 0.2 }]))).toEqual([1, 2]);
    // 1 cent: exact shares 1/3 and 2/3 -> the second party has the larger fraction.
    expect(cents(allocate(1, [{ id: 'a', weight: 0.1 }, { id: 'b', weight: 0.2 }]))).toEqual([0, 1]);
  });

  it('always sums to exactly totalCents', () => {
    const weightSets: Share[][] = [
      [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }, { id: 'c', weight: 1 }],
      [{ id: 'a', weight: 0.7 }, { id: 'b', weight: 0.2 }, { id: 'c', weight: 0.1 }],
      [{ id: 'a', weight: 1e-9 }, { id: 'b', weight: 1e9 }],
      [{ id: 'a', weight: 3 }, { id: 'b', weight: 0 }, { id: 'c', weight: 7 }, { id: 'd', weight: 11 }],
    ];
    for (const shares of weightSets) {
      for (let total = 0; total <= 250; total++) {
        const r = allocate(total, shares);
        expect(sum(r)).toBe(total);
        for (const a of r) {
          expect(Number.isInteger(a.cents)).toBe(true);
          expect(a.cents).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it('handles a very large total exactly', () => {
    const r = allocate(1_000_000_000_001, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 2 },
    ]);
    expect(sum(r)).toBe(1_000_000_000_001);
    expect(cents(r)).toEqual([333_333_333_334, 666_666_666_667]);
  });

  it('does not change the input', () => {
    const shares: Share[] = [{ id: 'a', weight: 1 }, { id: 'b', weight: 2 }];
    const before = JSON.stringify(shares);
    allocate(10, shares);
    expect(JSON.stringify(shares)).toBe(before);
  });

  describe('errors', () => {
    const ok: Share[] = [{ id: 'a', weight: 1 }];

    it.each([
      ['negative total', -1],
      ['fractional total', 1.5],
      ['NaN total', NaN],
      ['Infinity total', Infinity],
    ])('throws RangeError for %s', (_, total) => {
      expect(() => allocate(total, ok)).toThrow(RangeError);
    });

    it.each([
      ['negative weight', -1],
      ['NaN weight', NaN],
      ['Infinity weight', Infinity],
    ])('throws RangeError for %s', (_, weight) => {
      expect(() => allocate(10, [{ id: 'a', weight }])).toThrow(RangeError);
      // Weight rules apply even when totalCents is 0.
      expect(() => allocate(0, [{ id: 'a', weight }])).toThrow(RangeError);
    });

    it('throws when cents are given but the list is empty', () => {
      expect(() => allocate(1, [])).toThrow(RangeError);
    });

    it('throws when cents are given but every weight is 0', () => {
      expect(() =>
        allocate(1, [
          { id: 'a', weight: 0 },
          { id: 'b', weight: 0 },
        ]),
      ).toThrow(RangeError);
    });
  });
});

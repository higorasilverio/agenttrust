import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

describe('allocate', () => {
  it('splits an amount by weight and keeps the input order and ids', () => {
    const result = allocate(100, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 3 },
    ]);
    expect(result).toEqual([
      { id: 'a', cents: 25 },
      { id: 'b', cents: 75 },
    ]);
  });

  it('gives a leftover cent to the party that lost the most in rounding', () => {
    // exact: 1/3 and 2/3 of a cent; party b lost more, so b gets the cent
    const result = allocate(1, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 2 },
    ]);
    expect(result.map((r) => r.cents)).toEqual([0, 1]);
  });

  it('gives a tied leftover cent to the earlier party', () => {
    const result = allocate(1, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
    ]);
    expect(result.map((r) => r.cents)).toEqual([1, 0]);
  });

  it('handles two leftover cents across three equal parties', () => {
    // exact: 7/3 each -> floors 2,2,2 with one cent left; the first party wins the tie
    const result = allocate(7, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    expect(result.map((r) => r.cents)).toEqual([3, 2, 2]);
  });

  it('is exact for decimal weights, so no cent is lost or created', () => {
    // exact shares of 10 cents: 1, 2, 7 -- no leftover at all
    const result = allocate(10, [
      { id: 'a', weight: 0.1 },
      { id: 'b', weight: 0.2 },
      { id: 'c', weight: 0.7 },
    ]);
    expect(result.map((r) => r.cents)).toEqual([1, 2, 7]);
  });

  it('is exact for very large totals', () => {
    const result = allocate(Number.MAX_SAFE_INTEGER, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
    ]);
    expect(result.map((r) => r.cents)).toEqual([4503599627370496, 4503599627370495]);
  });

  it('matches an exact integer reference for many decimal-weight splits', () => {
    // Reference: weights are integers in hundredths, so all arithmetic is exact in BigInt.
    let seed = 12345;
    const rand = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    for (let round = 0; round < 300; round++) {
      const n = 1 + rand(5);
      const scaled = Array.from({ length: n }, () => rand(300)); // 0.00 .. 2.99
      if (scaled.every((w) => w === 0)) continue;
      const total = rand(100000);

      const S = BigInt(scaled.reduce((a, b) => a + b, 0));
      const num = scaled.map((w) => BigInt(total) * BigInt(w));
      const floors = num.map((x) => x / S);
      const rems = num.map((x) => x % S);
      let leftover = BigInt(total) - floors.reduce((a, b) => a + b, 0n);
      const order = scaled.map((_, i) => i).sort((i, j) =>
        rems[i] === rems[j] ? i - j : rems[i] > rems[j] ? -1 : 1,
      );
      const expected = floors.map((f) => f);
      for (const i of order) {
        if (leftover === 0n) break;
        expected[i] += 1n;
        leftover -= 1n;
      }

      const result = allocate(
        total,
        scaled.map((w, i) => ({ id: String(i), weight: w / 100 })),
      );
      expect(result.map((r) => BigInt(r.cents))).toEqual(expected);
    }
  });

  describe('invalid input', () => {
    const ok = [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
    ];

    it.each([
      ['a negative total', -1],
      ['a fractional total', 2.5],
      ['NaN total', Number.NaN],
      ['an infinite total', Number.POSITIVE_INFINITY],
      ['a total above the safe integer range', Number.MAX_SAFE_INTEGER + 2],
    ])('throws RangeError for %s', (_label, total) => {
      expect(() => allocate(total, ok)).toThrow(RangeError);
    });

    it('throws RangeError for an empty list of shares', () => {
      expect(() => allocate(100, [])).toThrow(RangeError);
    });

    it.each([
      ['a negative weight', -1],
      ['a NaN weight', Number.NaN],
      ['an infinite weight', Number.POSITIVE_INFINITY],
    ])('throws RangeError for %s', (_label, weight) => {
      expect(() =>
        allocate(100, [
          { id: 'a', weight },
          { id: 'b', weight: 1 },
        ]),
      ).toThrow(RangeError);
    });

    it('throws RangeError when all weights are zero', () => {
      expect(() =>
        allocate(100, [
          { id: 'a', weight: 0 },
          { id: 'b', weight: 0 },
        ]),
      ).toThrow(RangeError);
    });

    it('gives zero cents to a zero-weight party', () => {
      const result = allocate(100, [
        { id: 'a', weight: 0 },
        { id: 'b', weight: 2 },
      ]);
      expect(result).toEqual([
        { id: 'a', cents: 0 },
        { id: 'b', cents: 100 },
      ]);
    });
  });
});

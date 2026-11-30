import { describe, expect, test } from 'vitest';
import { allocate } from '../src/index';

const sumCents = (parts: { cents: number }[]) =>
  parts.reduce((sum, part) => sum + BigInt(part.cents), 0n);

describe('SPEC: split by weight, rounded down', () => {
  test('each party gets its rounded-down share when the split is exact', () => {
    expect(allocate(100, [{ id: 'a', weight: 1 }, { id: 'b', weight: 3 }])).toEqual([
      { id: 'a', cents: 25 },
      { id: 'b', cents: 75 },
    ]);
  });

  test('leftover cents go to the party that lost the most in rounding, not to the first party', () => {
    // 5 split 1:2 -> exact 1.667 and 3.333. Floors are 1 and 3, leftover 1.
    // "a" lost 0.667 to rounding and "b" lost 0.333, so "a" gets the extra cent.
    expect(allocate(5, [{ id: 'a', weight: 1 }, { id: 'b', weight: 2 }])).toEqual([
      { id: 'a', cents: 2 },
      { id: 'b', cents: 3 },
    ]);
  });

  test('exact fractional weights are handled without float error', () => {
    // 0.1 : 0.2 is exactly 1 : 2. 10 -> 3.33 and 6.67, so "b" loses more and gets the extra cent.
    expect(allocate(10, [{ id: 'a', weight: 0.1 }, { id: 'b', weight: 0.2 }])).toEqual([
      { id: 'a', cents: 3 },
      { id: 'b', cents: 7 },
    ]);
  });

  test('a zero total gives every party zero cents', () => {
    expect(allocate(0, [{ id: 'a', weight: 2 }, { id: 'b', weight: 5 }])).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 0 },
    ]);
  });

  test('a party with weight zero gets nothing', () => {
    expect(allocate(1, [{ id: 'a', weight: 0 }, { id: 'b', weight: 1 }])).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 1 },
    ]);
  });
});

describe('SPEC: leftover cents and ties', () => {
  test('on a tie, the party earlier in the list gets the leftover cent', () => {
    // 10 split three ways: 3.33 each, one leftover cent, equal losses.
    expect(allocate(10, [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }, { id: 'c', weight: 1 }])).toEqual([
      { id: 'a', cents: 4 },
      { id: 'b', cents: 3 },
      { id: 'c', cents: 3 },
    ]);
  });

  test('on a tie, the earlier party wins even when the later party has the same weight', () => {
    // 7 split three ways: 2.33 each, one leftover cent, equal losses.
    expect(allocate(7, [{ id: 'x', weight: 1 }, { id: 'y', weight: 1 }, { id: 'z', weight: 1 }])).toEqual([
      { id: 'x', cents: 3 },
      { id: 'y', cents: 2 },
      { id: 'z', cents: 2 },
    ]);
  });
});

describe('SPEC: no cent is lost or created', () => {
  test('parts add up to the total for an uneven three-way split', () => {
    const parts = allocate(100, [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }, { id: 'c', weight: 1 }]);
    expect(sumCents(parts)).toBe(100n);
  });

  test('parts add up to the total for many random inputs', () => {
    // Deterministic pseudo-random generator so failures are reproducible.
    let seed = 12345;
    const next = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let i = 0; i < 500; i++) {
      const total = Math.floor(next() * 1_000_000);
      const count = 1 + Math.floor(next() * 8);
      const shares = Array.from({ length: count }, (_, j) => ({
        id: `p${j}`,
        weight: next() * 10,
      }));
      if (shares.every((s) => s.weight === 0)) continue;
      const parts = allocate(total, shares);
      expect(sumCents(parts)).toBe(BigInt(total));
      for (const part of parts) expect(Number.isInteger(part.cents)).toBe(true);
    }
  });

  test('parts add up exactly for a very large total', () => {
    const total = Number.MAX_SAFE_INTEGER;
    const parts = allocate(total, [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }, { id: 'c', weight: 1 }]);
    expect(sumCents(parts)).toBe(BigInt(total));
  });
});

describe('SPEC: output shape and order', () => {
  test('returns the parts in the same order as the input shares, with the same ids', () => {
    const result = allocate(9, [{ id: 'third', weight: 1 }, { id: 'first', weight: 2 }, { id: 'second', weight: 3 }]);
    expect(result.map((p) => p.id)).toEqual(['third', 'first', 'second']);
  });

  test('a single party gets the whole total', () => {
    expect(allocate(42, [{ id: 'solo', weight: 7 }])).toEqual([{ id: 'solo', cents: 42 }]);
  });
});

describe('SPEC: invalid input throws RangeError', () => {
  test('a negative total throws', () => {
    expect(() => allocate(-1, [{ id: 'a', weight: 1 }])).toThrow(RangeError);
  });

  test('a fractional total throws', () => {
    expect(() => allocate(1.5, [{ id: 'a', weight: 1 }])).toThrow(RangeError);
  });

  test('a NaN total throws', () => {
    expect(() => allocate(Number.NaN, [{ id: 'a', weight: 1 }])).toThrow(RangeError);
  });

  test('an unsafe-integer total throws', () => {
    expect(() => allocate(Number.MAX_SAFE_INTEGER + 2, [{ id: 'a', weight: 1 }])).toThrow(RangeError);
  });

  test('an empty list of shares throws', () => {
    expect(() => allocate(10, [])).toThrow(RangeError);
  });

  test('a negative weight throws', () => {
    expect(() => allocate(10, [{ id: 'a', weight: -1 }, { id: 'b', weight: 1 }])).toThrow(RangeError);
  });

  test('a NaN weight throws', () => {
    expect(() => allocate(10, [{ id: 'a', weight: Number.NaN }])).toThrow(RangeError);
  });

  test('an infinite weight throws', () => {
    expect(() => allocate(10, [{ id: 'a', weight: Number.POSITIVE_INFINITY }])).toThrow(RangeError);
  });

  test('all weights equal to zero throws', () => {
    expect(() => allocate(10, [{ id: 'a', weight: 0 }, { id: 'b', weight: 0 }])).toThrow(RangeError);
  });
});

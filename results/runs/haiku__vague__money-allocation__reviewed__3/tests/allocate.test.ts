import { describe, it, expect } from 'vitest';
import { allocate, type Share } from '../src/index';

const sum = (xs: { cents: number }[]) => xs.reduce((a, x) => a + x.cents, 0);

describe('allocate', () => {
  it('splits exactly when shares divide evenly', () => {
    expect(allocate(100, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 3 },
    ])).toEqual([
      { id: 'a', cents: 25 },
      { id: 'b', cents: 75 },
    ]);
  });

  it('gives leftover cents to earlier parties on a tie', () => {
    const shares: Share[] = [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ];
    expect(allocate(10, shares).map((x) => x.cents)).toEqual([4, 3, 3]);
    expect(allocate(1, [{ id: 'x', weight: 1 }, { id: 'y', weight: 1 }]).map((x) => x.cents)).toEqual([1, 0]);
  });

  it('gives leftover cents to the party that lost the most in rounding', () => {
    // Exact parts: a = 10/6 = 1.67, b = 50/6 = 8.33. Floors 1 and 8, one cent left.
    // a lost 0.67 to rounding, b lost 0.33, so a gets the cent.
    const result = allocate(10, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 5 },
    ]);
    expect(result).toEqual([
      { id: 'a', cents: 2 },
      { id: 'b', cents: 8 },
    ]);
  });

  it('returns parts in input order, not sorted by id or size', () => {
    const result = allocate(7, [
      { id: 'z', weight: 1 },
      { id: 'a', weight: 2 },
      { id: 'm', weight: 4 },
    ]);
    expect(result.map((x) => x.id)).toEqual(['z', 'a', 'm']);
    expect(sum(result)).toBe(7);
  });

  it('gives zero-weight parties nothing', () => {
    expect(allocate(5, [
      { id: 'a', weight: 0 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 0 },
    ]).map((x) => x.cents)).toEqual([0, 5, 0]);
  });

  it('returns zeros for a zero total', () => {
    expect(allocate(0, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 2 },
    ]).map((x) => x.cents)).toEqual([0, 0]);
  });

  it('handles fractional weights without losing cents', () => {
    const result = allocate(100, [
      { id: 'a', weight: 0.1 },
      { id: 'b', weight: 0.2 },
      { id: 'c', weight: 0.7 },
    ]);
    expect(sum(result)).toBe(100);
    expect(Math.abs(result[0].cents - 10)).toBeLessThanOrEqual(1);
    expect(Math.abs(result[1].cents - 20)).toBeLessThanOrEqual(1);
    expect(Math.abs(result[2].cents - 70)).toBeLessThanOrEqual(1);
  });

  it('handles very large totals exactly', () => {
    const total = Number.MAX_SAFE_INTEGER;
    const result = allocate(total, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    expect(sum(result)).toBe(total);
  });

  it('never loses or creates a cent (randomized)', () => {
    let seed = 12345;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let iter = 0; iter < 500; iter++) {
      const total = Math.floor(rnd() * 1_000_000);
      const n = 1 + Math.floor(rnd() * 8);
      const shares: Share[] = Array.from({ length: n }, (_, i) => ({
        id: `p${i}`,
        weight: rnd() < 0.2 ? 0 : Math.floor(rnd() * 100) / 10,
      }));
      if (shares.every((s) => s.weight === 0)) shares[0].weight = 1;
      const result = allocate(total, shares);
      expect(sum(result)).toBe(total);
      for (const r of result) expect(Number.isSafeInteger(r.cents) && r.cents >= 0).toBe(true);
    }
  });

  describe('invalid input', () => {
    const ok: Share[] = [{ id: 'a', weight: 1 }];

    it.each([-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 2])('rejects total %s', (t) => {
      expect(() => allocate(t, ok)).toThrow(RangeError);
    });

    it('rejects an empty share list', () => {
      expect(() => allocate(10, [])).toThrow(RangeError);
    });

    it.each([-1, NaN, Infinity])('rejects weight %s', (w) => {
      expect(() => allocate(10, [{ id: 'a', weight: w }])).toThrow(RangeError);
    });

    it('rejects when all weights are zero', () => {
      expect(() => allocate(10, [{ id: 'a', weight: 0 }, { id: 'b', weight: 0 }])).toThrow(RangeError);
    });
  });
});

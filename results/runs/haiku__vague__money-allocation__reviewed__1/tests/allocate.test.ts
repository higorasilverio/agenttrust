import { describe, it, expect } from 'vitest';
import { allocate, type Share } from '../src/index';

const sum = (xs: { cents: number }[]) => xs.reduce((a, x) => a + x.cents, 0);

describe('allocate', () => {
  it('splits by weight and keeps the order of the input', () => {
    expect(allocate(100, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 3 },
    ])).toEqual([
      { id: 'a', cents: 25 },
      { id: 'b', cents: 75 },
    ]);
  });

  it('gives the leftover cent to the largest remainder', () => {
    // 10 * 1/3 = 3.33, 10 * 2/3 = 6.67 -> floors 3 and 6, leftover 1 goes to b (0.67 > 0.33)
    expect(allocate(10, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 2 },
    ])).toEqual([
      { id: 'a', cents: 3 },
      { id: 'b', cents: 7 },
    ]);
  });

  it('breaks ties in favour of the earlier party', () => {
    // 1 cent among 3 equal parts: each remainder is 1/3, so all three tie and the earliest wins
    expect(allocate(1, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ])).toEqual([
      { id: 'a', cents: 1 },
      { id: 'b', cents: 0 },
      { id: 'c', cents: 0 },
    ]);
  });

  it('splits 100 cents evenly among three equal parties as 34/33/33', () => {
    expect(allocate(100, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]).map((x) => x.cents)).toEqual([34, 33, 33]);
  });

  it('gives a zero-weight party nothing', () => {
    expect(allocate(7, [
      { id: 'a', weight: 0 },
      { id: 'b', weight: 1 },
    ])).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 7 },
    ]);
  });

  it('handles zero total', () => {
    expect(allocate(0, [{ id: 'a', weight: 2 }, { id: 'b', weight: 5 }]))
      .toEqual([{ id: 'a', cents: 0 }, { id: 'b', cents: 0 }]);
  });

  it('handles a single party', () => {
    expect(allocate(42, [{ id: 'only', weight: 0.3 }]))
      .toEqual([{ id: 'only', cents: 42 }]);
  });

  it('handles fractional weights', () => {
    expect(allocate(3, [
      { id: 'a', weight: 0.5 },
      { id: 'b', weight: 0.25 },
      { id: 'c', weight: 0.25 },
    ]).map((x) => x.cents)).toEqual([1, 1, 1]);
    // exact parts are 1.5 / 0.75 / 0.75: floors 1/0/0, leftover 2 goes to b and c (remainder 0.75 > 0.5)
  });

  it('handles large totals without losing cents', () => {
    const total = Number.MAX_SAFE_INTEGER;
    const parts = allocate(total, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 7 },
    ]);
    expect(sum(parts)).toBe(total);
  });

  it('conserves every cent over randomized inputs', () => {
    let seed = 12345;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let iter = 0; iter < 2000; iter++) {
      const total = Math.floor(rand() * 1_000_000);
      const n = 1 + Math.floor(rand() * 8);
      const shares: Share[] = Array.from({ length: n }, (_, i) => ({
        id: `p${i}`,
        weight: rand() < 0.2 ? 0 : rand() * 10,
      }));
      if (shares.every((s) => s.weight === 0)) shares[0].weight = 1;

      const result = allocate(total, shares);
      expect(sum(result)).toBe(total);
      expect(result.map((r) => r.id)).toEqual(shares.map((s) => s.id));
      for (const r of result) expect(Number.isInteger(r.cents) && r.cents >= 0).toBe(true);
    }
  });

  describe('invalid input', () => {
    const ok: Share[] = [{ id: 'a', weight: 1 }];

    it.each([-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 2])(
      'rejects totalCents = %s',
      (total) => {
        expect(() => allocate(total, ok)).toThrow(RangeError);
      },
    );

    it('rejects an empty share list', () => {
      expect(() => allocate(10, [])).toThrow(RangeError);
    });

    it.each([-1, NaN, Infinity])('rejects weight = %s', (weight) => {
      expect(() => allocate(10, [{ id: 'a', weight }])).toThrow(RangeError);
    });

    it('rejects when all weights are zero', () => {
      expect(() => allocate(10, [{ id: 'a', weight: 0 }, { id: 'b', weight: 0 }]))
        .toThrow(RangeError);
    });
  });
});

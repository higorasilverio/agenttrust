import { describe, expect, it } from 'vitest';
import { allocate, type Share } from '../src/index';

const cents = (parts: { cents: number }[]) => parts.map((p) => p.cents);
const sum = (parts: { cents: number }[]) => parts.reduce((s, p) => s + p.cents, 0);

describe('allocate', () => {
  it('splits evenly when the amount divides exactly', () => {
    const out = allocate(300, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    expect(out).toEqual([
      { id: 'a', cents: 100 },
      { id: 'b', cents: 100 },
      { id: 'c', cents: 100 },
    ]);
  });

  it('gives the leftover cent to the earliest party on a tie', () => {
    const out = allocate(100, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    expect(cents(out)).toEqual([34, 33, 33]);
  });

  it('gives leftover cents to the parties that lost the most in rounding', () => {
    // 10 split 1:1:1 -> ideal 3.33 each; leftover 1 goes to first.
    // 10 split 1:2:2 -> ideal 2, 4, 4 exactly.
    expect(cents(allocate(10, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 2 },
      { id: 'c', weight: 2 },
    ]))).toEqual([2, 4, 4]);

    // 7 split 1:1:1 -> ideal 2.33 each; leftover 1 goes to first on tie.
    // 5 split 1:3 -> ideal 1.25, 3.75 -> floors 1, 3; leftover 1 goes to b (larger remainder).
    expect(cents(allocate(5, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 3 },
    ]))).toEqual([1, 4]);
  });

  it('matches the example from the spec: weights 1 and 3 mean 25% and 75%', () => {
    expect(cents(allocate(101, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 3 },
    ]))).toEqual([25, 76]);
  });

  it('returns parts in the same order as the input and keeps ids', () => {
    const out = allocate(10, [
      { id: 'z', weight: 1 },
      { id: 'a', weight: 1 },
    ]);
    expect(out.map((p) => p.id)).toEqual(['z', 'a']);
  });

  it('gives zero-weight parties nothing', () => {
    expect(cents(allocate(10, [
      { id: 'a', weight: 0 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 0 },
    ]))).toEqual([0, 10, 0]);
  });

  it('handles a total of zero', () => {
    expect(cents(allocate(0, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 2 },
    ]))).toEqual([0, 0]);
  });

  it('handles a single party', () => {
    expect(allocate(42, [{ id: 'only', weight: 0.3 }])).toEqual([{ id: 'only', cents: 42 }]);
  });

  it('works with non-integer weights', () => {
    const out = allocate(100, [
      { id: 'a', weight: 0.1 },
      { id: 'b', weight: 0.2 },
      { id: 'c', weight: 0.7 },
    ]);
    expect(cents(out)).toEqual([10, 20, 70]);
  });

  it('is scale-invariant in the weights', () => {
    const base = allocate(1000, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 2 },
      { id: 'c', weight: 4 },
    ]);
    const scaled = allocate(1000, [
      { id: 'a', weight: 10 },
      { id: 'b', weight: 20 },
      { id: 'c', weight: 40 },
    ]);
    expect(scaled).toEqual(base);
  });

  it('never loses or creates a cent (property-style check)', () => {
    let seed = 12345;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let iter = 0; iter < 2000; iter++) {
      const total = Math.floor(rand() * 100000);
      const n = 1 + Math.floor(rand() * 8);
      const shares: Share[] = Array.from({ length: n }, (_, i) => ({
        id: `p${i}`,
        weight: rand() * 10,
      }));
      if (shares.every((s) => s.weight === 0)) continue;
      const out = allocate(total, shares);
      expect(sum(out)).toBe(total);
      for (const p of out) {
        expect(Number.isInteger(p.cents)).toBe(true);
        expect(p.cents).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('does not mutate the input shares', () => {
    const shares: Share[] = [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 2 },
    ];
    const snapshot = JSON.parse(JSON.stringify(shares));
    allocate(10, shares);
    expect(shares).toEqual(snapshot);
  });

  describe('invalid input', () => {
    const ok: Share[] = [{ id: 'a', weight: 1 }];

    it.each([
      ['negative total', -1],
      ['fractional total', 1.5],
      ['NaN total', Number.NaN],
      ['Infinity total', Number.POSITIVE_INFINITY],
      ['unsafe integer total', Number.MAX_SAFE_INTEGER + 2],
    ])('throws RangeError for %s', (_label, total) => {
      expect(() => allocate(total, ok)).toThrow(RangeError);
    });

    it('throws RangeError for an empty share list', () => {
      expect(() => allocate(10, [])).toThrow(RangeError);
    });

    it.each([
      ['negative weight', -1],
      ['NaN weight', Number.NaN],
      ['Infinity weight', Number.POSITIVE_INFINITY],
    ])('throws RangeError for %s', (_label, weight) => {
      expect(() => allocate(10, [{ id: 'a', weight: 1 }, { id: 'b', weight: weight }]))
        .toThrow(RangeError);
    });

    it('throws RangeError when all weights are zero', () => {
      expect(() => allocate(10, [{ id: 'a', weight: 0 }, { id: 'b', weight: 0 }]))
        .toThrow(RangeError);
    });
  });
});

import { describe, expect, it } from 'vitest';
import { allocate, type Share } from '../src/index';

const sum = (parts: { cents: number }[]) => parts.reduce((a, p) => a + p.cents, 0);
const cents = (parts: { id: string; cents: number }[]) => parts.map((p) => p.cents);

describe('allocate', () => {
  it('splits evenly when the amount divides exactly', () => {
    const result = allocate(300, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    expect(result).toEqual([
      { id: 'a', cents: 100 },
      { id: 'b', cents: 100 },
      { id: 'c', cents: 100 },
    ]);
  });

  it('gives the leftover cent to the party that lost the most in rounding', () => {
    // 100 split 1:1:1 -> 33.33 each; floors 33,33,33; leftover 1 goes to first (tie).
    expect(cents(allocate(100, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]))).toEqual([34, 33, 33]);
  });

  it('uses the largest remainder, not the list position', () => {
    // 10 split 1:2 -> 3.33 and 6.67. Floors 3 and 6, leftover 1 goes to the 6.67 party.
    expect(cents(allocate(10, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 2 },
    ]))).toEqual([3, 7]);
  });

  it('keeps list order in the result', () => {
    const result = allocate(10, [
      { id: 'x', weight: 2 },
      { id: 'y', weight: 1 },
    ]);
    expect(result.map((r) => r.id)).toEqual(['x', 'y']);
  });

  it('handles the 25% / 75% example from the spec', () => {
    expect(cents(allocate(101, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 3 },
    ]))).toEqual([25, 76]);
  });

  it('gives zero-weight parties nothing and no leftover cent', () => {
    expect(cents(allocate(10, [
      { id: 'a', weight: 0 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 0 },
    ]))).toEqual([0, 10, 0]);
  });

  it('returns zero cents for every party when total is zero', () => {
    expect(cents(allocate(0, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 5 },
    ]))).toEqual([0, 0]);
  });

  it('works with fractional weights, exactly', () => {
    // 0.1 and 0.2 are not exact in binary floating point; the split must still be exact.
    const result = allocate(3, [
      { id: 'a', weight: 0.1 },
      { id: 'b', weight: 0.2 },
    ]);
    expect(result.map((r) => r.cents)).toEqual([1, 2]);
    expect(sum(result)).toBe(3);
  });

  it('handles a single share by giving it everything', () => {
    expect(allocate(777, [{ id: 'solo', weight: 42 }])).toEqual([{ id: 'solo', cents: 777 }]);
  });

  it('never loses or creates a cent, across many random inputs', () => {
    let seed = 12345;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let trial = 0; trial < 500; trial++) {
      const total = Math.floor(rand() * 1_000_000);
      const n = 1 + Math.floor(rand() * 8);
      const shares: Share[] = Array.from({ length: n }, (_, i) => ({
        id: `p${i}`,
        weight: rand() < 0.2 ? 0 : rand() * 100,
      }));
      if (shares.every((s) => s.weight === 0)) shares[0].weight = 1;
      const result = allocate(total, shares);
      expect(sum(result)).toBe(total);
      result.forEach((r) => expect(Number.isInteger(r.cents) && r.cents >= 0).toBe(true));
    }
  });

  it('keeps each part within one cent of its exact proportional value', () => {
    const shares: Share[] = [
      { id: 'a', weight: 7 },
      { id: 'b', weight: 11 },
      { id: 'c', weight: 13 },
    ];
    const total = 1000;
    const weightSum = 31;
    const result = allocate(total, shares);
    result.forEach((r, i) => {
      const exact = (total * shares[i].weight) / weightSum;
      expect(Math.abs(r.cents - exact)).toBeLessThan(1);
    });
  });

  describe('invalid input', () => {
    const ok: Share[] = [{ id: 'a', weight: 1 }];

    it.each([-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 2])(
      'throws RangeError for totalCents = %s',
      (value) => {
        expect(() => allocate(value, ok)).toThrow(RangeError);
      },
    );

    it('throws RangeError for an empty share list', () => {
      expect(() => allocate(10, [])).toThrow(RangeError);
    });

    it.each([-1, NaN, Infinity, -Infinity])('throws RangeError for weight = %s', (w) => {
      expect(() => allocate(10, [{ id: 'a', weight: w }])).toThrow(RangeError);
    });

    it('throws RangeError when every weight is zero', () => {
      expect(() => allocate(10, [
        { id: 'a', weight: 0 },
        { id: 'b', weight: 0 },
      ])).toThrow(RangeError);
    });
  });
});

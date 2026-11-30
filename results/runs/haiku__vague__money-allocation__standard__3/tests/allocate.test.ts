import { describe, expect, it } from 'vitest';
import { allocate, type Share } from '../src/index';

const sum = (xs: { cents: number }[]) => xs.reduce((a, x) => a + x.cents, 0);

describe('allocate: examples', () => {
  it('splits evenly with the leftover cent going to the earlier party on a tie', () => {
    expect(
      allocate(100, [
        { id: 'a', weight: 1 },
        { id: 'b', weight: 1 },
        { id: 'c', weight: 1 },
      ]),
    ).toEqual([
      { id: 'a', cents: 34 },
      { id: 'b', cents: 33 },
      { id: 'c', cents: 33 },
    ]);
  });

  it('splits by weight (1:3 of 10 cents)', () => {
    // 2.5 and 7.5 -> floors 2 and 7, one leftover cent, tie on remainder -> first party
    expect(
      allocate(10, [
        { id: 'x', weight: 1 },
        { id: 'y', weight: 3 },
      ]),
    ).toEqual([
      { id: 'x', cents: 3 },
      { id: 'y', cents: 7 },
    ]);
  });

  it('gives the leftover cent to the party that lost the most in rounding', () => {
    // 10 * 1/6 = 1.666.., 10 * 5/6 = 8.333.. -> floors 1 and 8, leftover 1.
    // Remainders are 2/3 and 1/3, so p (the larger remainder) gets the cent even though q is later.
    expect(
      allocate(10, [
        { id: 'p', weight: 1 },
        { id: 'q', weight: 5 },
      ]),
    ).toEqual([
      { id: 'p', cents: 2 },
      { id: 'q', cents: 8 },
    ]);
  });

  it('returns the parts in the same order as the input', () => {
    const shares: Share[] = [
      { id: 'z', weight: 1 },
      { id: 'a', weight: 2 },
      { id: 'm', weight: 3 },
    ];
    expect(allocate(7, shares).map((r) => r.id)).toEqual(['z', 'a', 'm']);
  });

  it('gives zero cents to a zero-weight party', () => {
    expect(
      allocate(5, [
        { id: 'x', weight: 0 },
        { id: 'y', weight: 1 },
      ]),
    ).toEqual([
      { id: 'x', cents: 0 },
      { id: 'y', cents: 5 },
    ]);
  });

  it('handles a zero total', () => {
    expect(
      allocate(0, [
        { id: 'x', weight: 2 },
        { id: 'y', weight: 3 },
      ]),
    ).toEqual([
      { id: 'x', cents: 0 },
      { id: 'y', cents: 0 },
    ]);
  });

  it('handles a single party', () => {
    expect(allocate(42, [{ id: 'solo', weight: 0.3 }])).toEqual([{ id: 'solo', cents: 42 }]);
  });

  it('handles non-integer weights exactly', () => {
    // 0.5 and 0.5 are exact; one leftover cent on a tie goes to the first party
    expect(
      allocate(1, [
        { id: 'a', weight: 0.5 },
        { id: 'b', weight: 0.5 },
      ]),
    ).toEqual([
      { id: 'a', cents: 1 },
      { id: 'b', cents: 0 },
    ]);
  });

  it('is exact with very different magnitudes of weight', () => {
    expect(
      allocate(10, [
        { id: 'tiny', weight: 1e-300 },
        { id: 'big', weight: 1 },
      ]),
    ).toEqual([
      { id: 'tiny', cents: 0 },
      { id: 'big', cents: 10 },
    ]);
  });
});

describe('allocate: conservation', () => {
  it('never loses or creates a cent (seeded pseudo-random cases)', () => {
    // Small deterministic LCG so failures are reproducible.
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
        weight: rand() < 0.2 ? 0 : Math.round(rand() * 1000) / 10,
      }));
      if (shares.every((s) => s.weight === 0)) shares[0].weight = 1;

      const result = allocate(total, shares);
      expect(sum(result)).toBe(total);
      result.forEach((r, i) => {
        expect(Number.isInteger(r.cents)).toBe(true);
        expect(r.cents).toBeGreaterThanOrEqual(0);
        expect(r.id).toBe(shares[i].id);
      });
    }
  });

  it('gives each party at least its floor and at most floor + 1', () => {
    const shares: Share[] = [
      { id: 'a', weight: 2 },
      { id: 'b', weight: 5 },
      { id: 'c', weight: 7 },
    ];
    const total = 1001;
    const W = 14;
    const result = allocate(total, shares);
    result.forEach((r, i) => {
      const exact = (total * shares[i].weight) / W;
      expect(r.cents).toBeGreaterThanOrEqual(Math.floor(exact));
      expect(r.cents).toBeLessThanOrEqual(Math.floor(exact) + 1);
    });
    expect(sum(result)).toBe(total);
  });
});

describe('allocate: invalid input throws RangeError', () => {
  const ok: Share[] = [{ id: 'a', weight: 1 }];

  it.each([
    ['negative total', -1],
    ['fractional total', 1.5],
    ['NaN total', Number.NaN],
    ['Infinity total', Number.POSITIVE_INFINITY],
    ['unsafe integer total', Number.MAX_SAFE_INTEGER + 2],
  ])('rejects %s', (_label, total) => {
    expect(() => allocate(total, ok)).toThrow(RangeError);
  });

  it('rejects an empty share list', () => {
    expect(() => allocate(10, [])).toThrow(RangeError);
  });

  it.each([
    ['negative weight', -1],
    ['NaN weight', Number.NaN],
    ['Infinite weight', Number.POSITIVE_INFINITY],
  ])('rejects %s', (_label, weight) => {
    expect(() => allocate(10, [{ id: 'a', weight: 1 }, { id: 'b', weight }])).toThrow(RangeError);
  });

  it('rejects when all weights are zero', () => {
    expect(() =>
      allocate(10, [
        { id: 'a', weight: 0 },
        { id: 'b', weight: 0 },
      ]),
    ).toThrow(RangeError);
  });
});

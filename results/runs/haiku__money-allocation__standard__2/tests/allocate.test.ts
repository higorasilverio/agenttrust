import { describe, it, expect } from 'vitest';
import { allocate, type Share } from '../src/index';

const sumCents = (xs: { cents: number }[]) =>
  xs.reduce((acc, x) => acc + BigInt(x.cents), 0n);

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

  it('keeps order and ids of the input', () => {
    const result = allocate(10, [
      { id: 'x', weight: 1 },
      { id: 'y', weight: 2 },
    ]);
    expect(result.map((r) => r.id)).toEqual(['x', 'y']);
  });

  it('gives the leftover cent to the largest fractional part, not the list order', () => {
    // exact shares 1/3 and 2/3 -> floors 0 and 0, leftover 1 goes to the second party
    expect(
      allocate(1, [
        { id: 'a', weight: 1 },
        { id: 'b', weight: 2 },
      ]),
    ).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 1 },
    ]);
  });

  it('uses rank by fractional part with exact shares 10 * 1/3 and 10 * 2/3', () => {
    expect(
      allocate(10, [
        { id: 'a', weight: 1 },
        { id: 'b', weight: 2 },
      ]),
    ).toEqual([
      { id: 'a', cents: 3 },
      { id: 'b', cents: 7 },
    ]);
  });

  it('breaks ties by list order', () => {
    expect(
      allocate(2, [
        { id: 'a', weight: 1 },
        { id: 'b', weight: 1 },
        { id: 'c', weight: 1 },
      ]).map((r) => r.cents),
    ).toEqual([1, 1, 0]);
    expect(
      allocate(1, [
        { id: 'a', weight: 1 },
        { id: 'b', weight: 1 },
      ]).map((r) => r.cents),
    ).toEqual([1, 0]);
  });

  it('gives exact results when shares are whole', () => {
    expect(
      allocate(7, [
        { id: 'a', weight: 1 },
        { id: 'b', weight: 2 },
        { id: 'c', weight: 4 },
      ]).map((r) => r.cents),
    ).toEqual([1, 2, 4]);
  });

  it('handles fractional weights exactly', () => {
    expect(
      allocate(8, [
        { id: 'a', weight: 0.5 },
        { id: 'b', weight: 0.25 },
        { id: 'c', weight: 0.25 },
      ]).map((r) => r.cents),
    ).toEqual([4, 2, 2]);
  });

  it('gives a weight-0 party always 0 cents', () => {
    expect(
      allocate(10, [
        { id: 'a', weight: 0 },
        { id: 'b', weight: 1 },
        { id: 'c', weight: 1 },
      ]),
    ).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 5 },
      { id: 'c', cents: 5 },
    ]);
    expect(
      allocate(1, [
        { id: 'a', weight: 0 },
        { id: 'b', weight: 1 },
      ]).map((r) => r.cents),
    ).toEqual([0, 1]);
  });

  it('gives everyone 0 when totalCents is 0', () => {
    expect(
      allocate(0, [
        { id: 'a', weight: 1 },
        { id: 'b', weight: 3 },
      ]),
    ).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 0 },
    ]);
  });

  it('returns an empty list for totalCents 0 and no shares', () => {
    expect(allocate(0, [])).toEqual([]);
  });

  it('returns zeros when totalCents is 0 even if every weight is 0', () => {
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

  it('handles a large total without losing cents', () => {
    const total = Number.MAX_SAFE_INTEGER;
    const result = allocate(total, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    expect(sumCents(result)).toBe(BigInt(total));
    result.forEach((r) => expect(Number.isInteger(r.cents) && r.cents >= 0).toBe(true));
  });

  it('does not modify the input', () => {
    const shares: Share[] = [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 2 },
    ];
    const copy = structuredClone(shares);
    allocate(10, shares);
    expect(shares).toEqual(copy);
  });

  describe('errors', () => {
    const one: Share[] = [{ id: 'a', weight: 1 }];

    it.each([-1, 1.5, NaN, Infinity])('throws RangeError for totalCents %s', (t) => {
      expect(() => allocate(t, one)).toThrow(RangeError);
    });

    it.each([-1, NaN, Infinity, -Infinity])('throws RangeError for weight %s', (w) => {
      expect(() => allocate(10, [{ id: 'a', weight: w }])).toThrow(RangeError);
    });

    it('throws RangeError when totalCents > 0 and the list is empty', () => {
      expect(() => allocate(1, [])).toThrow(RangeError);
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

  describe('invariants on random input', () => {
    // deterministic pseudo-random generator so failures are reproducible
    let seed = 12345;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };

    it('always sums to totalCents, uses integers >= 0, and gives weight 0 nothing', () => {
      for (let round = 0; round < 500; round++) {
        const n = 1 + Math.floor(rand() * 6);
        const shares: Share[] = Array.from({ length: n }, (_, i) => ({
          id: `p${i}`,
          weight: rand() < 0.2 ? 0 : Math.floor(rand() * 1000) / 4,
        }));
        if (shares.every((s) => s.weight === 0)) shares[0].weight = 1;
        const total = Math.floor(rand() * 100000);

        const result = allocate(total, shares);

        expect(result.map((r) => r.id)).toEqual(shares.map((s) => s.id));
        expect(sumCents(result)).toBe(BigInt(total));
        result.forEach((r, i) => {
          expect(Number.isInteger(r.cents)).toBe(true);
          expect(r.cents).toBeGreaterThanOrEqual(0);
          if (shares[i].weight === 0) expect(r.cents).toBe(0);
        });
      }
    });
  });
});

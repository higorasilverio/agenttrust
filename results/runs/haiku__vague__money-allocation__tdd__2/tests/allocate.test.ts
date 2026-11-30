import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

describe('allocate: proportional split', () => {
  it('splits 100 cents by weights 1 and 3 into 25 and 75, keeping order and ids', () => {
    expect(
      allocate(100, [
        { id: 'a', weight: 1 },
        { id: 'b', weight: 3 },
      ]),
    ).toEqual([
      { id: 'a', cents: 25 },
      { id: 'b', cents: 75 },
    ]);
  });
});

describe('allocate: leftover cents', () => {
  it('gives the leftover cent to the earliest party on a tie', () => {
    expect(
      allocate(10, [
        { id: 'a', weight: 1 },
        { id: 'b', weight: 1 },
        { id: 'c', weight: 1 },
      ]),
    ).toEqual([
      { id: 'a', cents: 4 },
      { id: 'b', cents: 3 },
      { id: 'c', cents: 3 },
    ]);
  });

  it('gives the leftover cent to the party that lost the most in rounding, not the earliest', () => {
    // exact quotas: 1/3 and 2/3 of one cent; the second party lost more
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
});

describe('allocate: edge cases', () => {
  it('gives every party zero when the total is zero', () => {
    expect(allocate(0, [{ id: 'a', weight: 1 }, { id: 'b', weight: 2 }])).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 0 },
    ]);
  });

  it('gives a zero-weight party nothing', () => {
    expect(allocate(7, [{ id: 'a', weight: 0 }, { id: 'b', weight: 1 }])).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 7 },
    ]);
  });
});

describe('allocate: no cent lost or created', () => {
  // Deterministic pseudo-random generator so failures are reproducible.
  function rng(seed: number) {
    let s = seed >>> 0;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 2 ** 32;
    };
  }

  it('always returns parts that sum exactly to the total, all non-negative', () => {
    const next = rng(12345);
    for (let trial = 0; trial < 2000; trial++) {
      const total = Math.floor(next() * 100000);
      const n = 1 + Math.floor(next() * 6);
      const shares = Array.from({ length: n }, (_, i) => ({
        id: `p${i}`,
        weight: next() < 0.2 ? 0 : Math.round(next() * 1000) / 10,
      }));
      if (shares.every((s) => s.weight === 0)) shares[0].weight = 1;

      const out = allocate(total, shares);
      expect(out.map((o) => o.id)).toEqual(shares.map((s) => s.id));
      expect(out.every((o) => Number.isInteger(o.cents) && o.cents >= 0)).toBe(true);
      expect(out.reduce((acc, o) => acc + o.cents, 0)).toBe(total);
    }
  });
});

describe('allocate: invalid input', () => {
  const ok = [{ id: 'a', weight: 1 }];

  it.each([
    ['negative total', () => allocate(-1, ok)],
    ['fractional total', () => allocate(1.5, ok)],
    ['NaN total', () => allocate(NaN, ok)],
    ['infinite total', () => allocate(Infinity, ok)],
    ['empty shares', () => allocate(10, [])],
    ['negative weight', () => allocate(10, [{ id: 'a', weight: -1 }, { id: 'b', weight: 2 }])],
    ['NaN weight', () => allocate(10, [{ id: 'a', weight: NaN }])],
    ['infinite weight', () => allocate(10, [{ id: 'a', weight: Infinity }])],
    ['all weights zero', () => allocate(10, [{ id: 'a', weight: 0 }, { id: 'b', weight: 0 }])],
  ])('throws RangeError for %s', (_name, run) => {
    expect(run).toThrow(RangeError);
  });
});

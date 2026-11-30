import { describe, it, expect } from 'vitest';
import { allocate, type Share } from '../src/index';

const sum = (xs: { cents: number }[]) => xs.reduce((a, x) => a + x.cents, 0);
const cents = (xs: { cents: number }[]) => xs.map((x) => x.cents);

describe('allocate: examples', () => {
  it('splits evenly when divisible', () => {
    expect(cents(allocate(100, [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }]))).toEqual([50, 50]);
  });

  it('splits by weight (1 and 3 mean 25% and 75%)', () => {
    expect(cents(allocate(100, [{ id: 'a', weight: 1 }, { id: 'b', weight: 3 }]))).toEqual([25, 75]);
  });

  it('gives the leftover cent to the earlier party on an exact tie', () => {
    const out = allocate(10, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    expect(out).toEqual([
      { id: 'a', cents: 4 },
      { id: 'b', cents: 3 },
      { id: 'c', cents: 3 },
    ]);
  });

  it('gives leftover cents to the parties that lost the most in rounding', () => {
    // Exact shares of 10 over weights 5,1,1 (sum 7): 7.142..., 1.428..., 1.428...
    // Floors 7,1,1 leave 1 cent. Remainders (in 1/7 units): a=1, b=3, c=3.
    // 'b' lost the most and is earlier than 'c' on the tie, so 'b' gets it.
    const out = cents(allocate(10, [
      { id: 'a', weight: 5 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]));
    expect(out).toEqual([7, 2, 1]);
  });

  it('prefers the party that lost more, not the earlier one', () => {
    // Exact shares of 5 over weights 1,1,2 (sum 4): 1.25, 1.25, 2.5.
    // Floors 1,1,2 leave 1 cent. Remainders .25, .25, .5 -> 'c' lost the most, so 'c' gets it.
    expect(cents(allocate(5, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 2 },
    ]))).toEqual([1, 1, 3]);
  });

  it('returns ids in the same order as the input', () => {
    const out = allocate(7, [
      { id: 'z', weight: 1 },
      { id: 'm', weight: 1 },
      { id: 'a', weight: 1 },
    ]);
    expect(out.map((x) => x.id)).toEqual(['z', 'm', 'a']);
  });

  it('allocates zero cents to everyone when the total is zero', () => {
    expect(cents(allocate(0, [{ id: 'a', weight: 2 }, { id: 'b', weight: 5 }]))).toEqual([0, 0]);
  });

  it('gives a single party the whole amount', () => {
    expect(allocate(123, [{ id: 'only', weight: 0.37 }])).toEqual([{ id: 'only', cents: 123 }]);
  });

  it('gives a zero-weight party nothing', () => {
    expect(cents(allocate(10, [
      { id: 'a', weight: 0 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 0 },
      { id: 'd', weight: 1 },
    ]))).toEqual([0, 5, 0, 5]);
  });

  it('handles fractional weights exactly (no floating-point drift)', () => {
    // Doubles: 0.1 and 0.2 are slightly above their decimal value, 0.7 slightly below.
    // Exact shares of 10: 1.0000..., 2.0000..., 6.9999... -> floors 1,2,6, leftover 1 -> party 'c'.
    expect(cents(allocate(10, [
      { id: 'a', weight: 0.1 },
      { id: 'b', weight: 0.2 },
      { id: 'c', weight: 0.7 },
    ]))).toEqual([1, 2, 7]);
  });

  it('scales weights: only the ratio matters', () => {
    const a = cents(allocate(1001, [{ id: 'x', weight: 1 }, { id: 'y', weight: 2 }, { id: 'z', weight: 4 }]));
    const b = cents(allocate(1001, [{ id: 'x', weight: 100 }, { id: 'y', weight: 200 }, { id: 'z', weight: 400 }]));
    expect(a).toEqual(b);
  });

  it('handles very large weights without overflowing', () => {
    const out = allocate(9, [{ id: 'a', weight: 1e308 }, { id: 'b', weight: 1e308 }]);
    expect(cents(out)).toEqual([5, 4]);
  });
});

describe('allocate: invariants', () => {
  // Deterministic pseudo-random generator so failures are reproducible.
  let seed = 42;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };

  it('never loses or creates a cent, and each part is within one cent of its exact share', () => {
    for (let trial = 0; trial < 2000; trial++) {
      const total = Math.floor(rand() * 1_000_000);
      const n = 1 + Math.floor(rand() * 8);
      const shares: Share[] = Array.from({ length: n }, (_, i) => ({
        id: `p${i}`,
        weight: rand() < 0.2 ? 0 : rand() * 10,
      }));
      if (shares.every((s) => s.weight === 0)) shares[0].weight = 1;
      const out = allocate(total, shares);
      const W = shares.reduce((a, s) => a + s.weight, 0);

      expect(sum(out)).toBe(total);
      out.forEach((o, i) => {
        expect(o.cents).toBeGreaterThanOrEqual(0);
        const exact = (total * shares[i].weight) / W;
        expect(Math.abs(o.cents - exact)).toBeLessThan(1 + 1e-9);
      });
    }
  });
});

describe('allocate: invalid input throws RangeError', () => {
  const ok: Share[] = [{ id: 'a', weight: 1 }];

  it.each([
    ['negative total', -1],
    ['fractional total', 1.5],
    ['NaN total', NaN],
    ['Infinity total', Infinity],
    ['unsafe integer total', Number.MAX_SAFE_INTEGER + 2],
  ])('rejects %s', (_label, total) => {
    expect(() => allocate(total, ok)).toThrow(RangeError);
  });

  it('rejects an empty list of shares', () => {
    expect(() => allocate(10, [])).toThrow(RangeError);
  });

  it.each([
    ['negative weight', -1],
    ['NaN weight', NaN],
    ['Infinity weight', Infinity],
  ])('rejects %s', (_label, weight) => {
    expect(() => allocate(10, [{ id: 'a', weight: 1 }, { id: 'b', weight }])).toThrow(RangeError);
  });

  it('rejects when all weights are zero', () => {
    expect(() => allocate(10, [{ id: 'a', weight: 0 }, { id: 'b', weight: 0 }])).toThrow(RangeError);
  });
});

import { describe, it, expect } from 'vitest';
import { allocate, type Share } from '../src/index';

const sh = (id: string, weight: number): Share => ({ id, weight });
const cents = (out: { id: string; cents: number }[]) => out.map((a) => a.cents);
const ids = (out: { id: string; cents: number }[]) => out.map((a) => a.id);
const sum = (out: { cents: number }[]) => out.reduce((a, p) => a + p.cents, 0);

describe('allocate: spec example and basic split', () => {
  it('splits 100 by weights 1 and 3 into 25 and 75', () => {
    expect(cents(allocate(100, [sh('a', 1), sh('b', 3)]))).toEqual([25, 75]);
  });

  it('returns parts in the same order and with the same ids as the input', () => {
    expect(ids(allocate(10, [sh('z', 1), sh('a', 1), sh('m', 1)]))).toEqual(['z', 'a', 'm']);
  });

  it('returns exactly one entry per share', () => {
    expect(allocate(10, [sh('a', 1), sh('b', 1)])).toHaveLength(2);
  });

  it('gives 0 to every party when the total is 0', () => {
    expect(cents(allocate(0, [sh('a', 1), sh('b', 2)]))).toEqual([0, 0]);
  });

  it('gives the full amount to a single party', () => {
    expect(cents(allocate(777, [sh('only', 5)]))).toEqual([777]);
  });
});

describe('allocate: rounding down and leftover distribution', () => {
  it('rounds shares down before distributing leftovers', () => {
    // 10 * 1/3 = 3.33..., 10 * 2/3 = 6.66...; floors 3 and 6, leftover 1.
    expect(cents(allocate(10, [sh('a', 1), sh('b', 2)]))).toEqual([3, 7]);
  });

  it('gives the leftover cent to the party that lost the most in rounding, not the first in the list', () => {
    // 11 * 2/3 = 7.33 (lost 1/3), 11 * 1/3 = 3.67 (lost 2/3). Leftover goes to b.
    expect(cents(allocate(11, [sh('a', 2), sh('b', 1)]))).toEqual([7, 4]);
  });

  it('gives the leftover to the largest remainder regardless of list position', () => {
    // 10 * 1/3 = 3.33 (lost 1/3), 10 * 2/3 = 6.67 (lost 2/3). Reversed list, same rule.
    expect(cents(allocate(10, [sh('b', 2), sh('a', 1)]))).toEqual([7, 3]);
  });

  it('breaks a tie in lost fraction in favour of the earlier party', () => {
    // 7 / 3 = 2.33 each; leftover 1 goes to the first party.
    expect(cents(allocate(7, [sh('a', 1), sh('b', 1), sh('c', 1)]))).toEqual([3, 2, 2]);
  });

  it('splits 100 evenly among three equal parties as 34, 33, 33', () => {
    expect(cents(allocate(100, [sh('a', 1), sh('b', 1), sh('c', 1)]))).toEqual([34, 33, 33]);
  });

  it('gives a cent to the earlier of two equal parties when splitting 1 cent', () => {
    expect(cents(allocate(1, [sh('a', 1), sh('b', 1)]))).toEqual([1, 0]);
  });

  it('gives a leftover cent to a party with a fractional loss over a zero-weight party', () => {
    // Weights 0, 1, 1 on total 1: b and c each lose 1/2; a is owed nothing.
    expect(cents(allocate(1, [sh('a', 0), sh('b', 1), sh('c', 1)]))).toEqual([0, 1, 0]);
  });

  it('gives a zero-weight party nothing', () => {
    expect(cents(allocate(10, [sh('a', 0), sh('b', 1), sh('c', 1)]))).toEqual([0, 5, 5]);
  });

  it('gives each party either floor or floor+1 of its exact share (integer weights)', () => {
    const total = 1000;
    const weights = [3, 7, 11, 1, 0, 5];
    const W = weights.reduce((a, b) => a + b, 0);
    const out = allocate(total, weights.map((w, i) => sh(String(i), w)));
    out.forEach((p, i) => {
      const floor = Math.floor((total * weights[i]) / W);
      expect([floor, floor + 1]).toContain(p.cents);
    });
  });
});

describe('allocate: conservation (no cent lost or created)', () => {
  it('parts sum to the total for a 2-party split with uneven remainders', () => {
    expect(sum(allocate(10, [sh('a', 1), sh('b', 2)]))).toBe(10);
  });

  it('parts sum to the total for decimal weights 0.1, 0.2, 0.7', () => {
    const out = allocate(100, [sh('a', 0.1), sh('b', 0.2), sh('c', 0.7)]);
    expect(sum(out)).toBe(100);
    expect(cents(out)).toEqual([10, 20, 70]);
  });

  it('parts sum to the total across a table of totals and weights', () => {
    const cases: [number, number[]][] = [
      [1, [1, 1, 1]],
      [2, [1, 1, 1]],
      [99, [1, 2, 3, 4]],
      [12345, [0.3, 0.3, 0.4]],
      [1_000_003, [7, 11, 13, 17, 19]],
      [5, [1e-300, 1]],
    ];
    for (const [total, ws] of cases) {
      const out = allocate(total, ws.map((w, i) => sh(String(i), w)));
      expect(sum(out), `total=${total} weights=${ws}`).toBe(total);
    }
  });

  it('parts sum to Number.MAX_SAFE_INTEGER without loss', () => {
    const out = allocate(Number.MAX_SAFE_INTEGER, [sh('a', 1), sh('b', 1)]);
    expect(sum(out)).toBe(Number.MAX_SAFE_INTEGER);
    expect(cents(out)).toEqual([4503599627370496, 4503599627370495]);
  });
});

describe('allocate: numeric edge cases', () => {
  it('handles a very small positive weight without error', () => {
    expect(cents(allocate(1, [sh('a', 1e-300), sh('b', 1)]))).toEqual([0, 1]);
  });

  it('handles the smallest denormal weight', () => {
    expect(cents(allocate(10, [sh('a', 5e-324), sh('b', 5e-324)]))).toEqual([5, 5]);
  });

  it('handles very large equal weights', () => {
    expect(cents(allocate(3, [sh('a', 1e308), sh('b', 1e308), sh('c', 1e308)]))).toEqual([1, 1, 1]);
  });

  it('handles weights that are not integers and not exact decimals', () => {
    const out = allocate(1000, [sh('a', 1 / 3), sh('b', 1 / 3), sh('c', 1 / 3)]);
    expect(sum(out)).toBe(1000);
    expect(cents(out)).toEqual([334, 333, 333]);
  });
});

describe('allocate: invalid totalCents throws RangeError', () => {
  const shares = [sh('a', 1)];
  it.each([
    ['negative', -1],
    ['fractional', 1.5],
    ['NaN', NaN],
    ['Infinity', Infinity],
    ['-Infinity', -Infinity],
    ['beyond safe integer range', 2 ** 53],
    ['a string', '100' as unknown as number],
  ])('rejects %s', (_label, value) => {
    expect(() => allocate(value as number, shares)).toThrow(RangeError);
  });
});

describe('allocate: invalid shares throws RangeError', () => {
  it('rejects an empty share list', () => {
    expect(() => allocate(10, [])).toThrow(RangeError);
  });

  it('rejects a non-array share list', () => {
    expect(() => allocate(10, null as unknown as Share[])).toThrow(RangeError);
  });

  it.each([
    ['negative weight', -1],
    ['NaN weight', NaN],
    ['Infinity weight', Infinity],
    ['string weight', '1' as unknown as number],
  ])('rejects %s', (_label, w) => {
    expect(() => allocate(10, [sh('a', 1), sh('b', w as number)])).toThrow(RangeError);
  });

  it('rejects when every weight is zero', () => {
    expect(() => allocate(10, [sh('a', 0), sh('b', 0)])).toThrow(RangeError);
  });

  it('rejects a null entry in the share list with RangeError (not a TypeError)', () => {
    expect(() => allocate(10, [sh('a', 1), null as unknown as Share])).toThrow(RangeError);
  });
});

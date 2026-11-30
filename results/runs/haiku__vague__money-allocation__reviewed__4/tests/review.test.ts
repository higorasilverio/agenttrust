import { describe, it, expect } from 'vitest';
import { allocate, type Share } from '../src/index';

// Requirements from SPEC.md (see notes in each test):
//  R1 parts are returned in the same order as shares, with the same ids
//  R2 each party gets its share rounded DOWN (exact, not via float drift)
//  R3 leftover cents go one each to the largest rounding losses
//  R4 ties in rounding loss go to the earlier party in the list
//  R5 no cent lost or created: parts sum to totalCents
//  R6 invalid input throws RangeError
//  R7 weights are relative (weights 1 and 3 mean 25% and 75%)

/** Deterministic PRNG so failures are reproducible. */
function lcg(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

/**
 * Exact reference for INTEGER weights (small enough that products are exact).
 * Implements the spec with integer arithmetic only.
 */
function referenceAllocate(total: number, weights: number[]): number[] {
  const W = weights.reduce((a, b) => a + b, 0);
  const floors = weights.map((w) => Math.floor((total * w) / W));
  const rems = weights.map((w) => (total * w) % W);
  let leftover = total - floors.reduce((a, b) => a + b, 0);
  const order = weights.map((_, i) => i).sort((a, b) => rems[b] - rems[a] || a - b);
  for (let k = 0; leftover > 0; k++) {
    floors[order[k]] += 1;
    leftover -= 1;
  }
  return floors;
}

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
const sharesOf = (weights: number[]): Share[] =>
  weights.map((weight, i) => ({ id: `p${i}`, weight }));
const centsOf = (out: { cents: number }[]) => out.map((a) => a.cents);

describe('R1 order and ids', () => {
  it('returns parts in the same order as the input shares, with their ids', () => {
    const out = allocate(100, [
      { id: 'zeta', weight: 1 },
      { id: 'alpha', weight: 3 },
    ]);
    expect(out.map((a) => a.id)).toEqual(['zeta', 'alpha']);
  });
});

describe('R7 relative weights', () => {
  it('weights 1 and 3 split 100 cents into 25 and 75', () => {
    const out = allocate(100, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 3 },
    ]);
    expect(centsOf(out)).toEqual([25, 75]);
  });
});

describe('R4 ticket example: tie goes to earlier party', () => {
  it('splits 10 cents evenly over three equal parties as [4,3,3]', () => {
    const out = allocate(10, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    expect(centsOf(out)).toEqual([4, 3, 3]);
  });
});

describe('R3 leftover goes to largest rounding loss, not list position', () => {
  it('gives the extra cent to b (remainder 0.667) rather than a (0.333)', () => {
    // 10 * 1/3 = 3.33 -> loses 0.33 ; 10 * 2/3 = 6.67 -> loses 0.67
    const out = allocate(10, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 2 },
    ]);
    expect(centsOf(out)).toEqual([3, 7]);
  });
});

describe('R4 exact ties are not decided by float noise', () => {
  it('total 21040 over weights [12,9,11,1,12,10]: parties 0, 3 and 4 tie at 30/55 lost, so party 3 (earlier than 4) gets the cent', () => {
    // exact: 21040*w/55 for w=12 and w=1 both have remainder 30/55, so the
    // tie is broken by list position: 0 then 3 get the leftover cents with
    // party 1 (remainder 50/55) first. Party 4 must not get a cent here.
    const out = allocate(21040, sharesOf([12, 9, 11, 1, 12, 10]));
    expect(centsOf(out)).toEqual([4591, 3443, 4208, 383, 4590, 3825]);
  });
});

describe('R2 rounding down', () => {
  it('never gives a party more than one cent above its exact share', () => {
    const total = 1000;
    const weights = [3, 7, 11, 13];
    const W = weights.reduce((a, b) => a + b, 0);
    const out = allocate(total, sharesOf(weights));
    out.forEach((a, i) => {
      const exact = (total * weights[i]) / W;
      expect(a.cents).toBeGreaterThanOrEqual(Math.floor(exact));
      expect(a.cents).toBeLessThanOrEqual(Math.floor(exact) + 1);
    });
  });
});

describe('R5 no cent lost or created', () => {
  it('parts sum to totalCents for 1 cent split three ways', () => {
    const out = allocate(1, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    expect(centsOf(out)).toEqual([1, 0, 0]);
  });

  it('parts sum to totalCents for many random integer-weight cases (exact oracle)', () => {
    const rnd = lcg(12345);
    for (let trial = 0; trial < 500; trial++) {
      const n = 1 + Math.floor(rnd() * 6);
      const weights = Array.from({ length: n }, () => 1 + Math.floor(rnd() * 20));
      const total = Math.floor(rnd() * 100000);
      const got = centsOf(allocate(total, sharesOf(weights)));
      const expected = referenceAllocate(total, weights);
      expect(got, `total=${total} weights=${JSON.stringify(weights)}`).toEqual(expected);
      expect(got.reduce((a, b) => a + b, 0)).toBe(total);
    }
  });

  it('parts sum to totalCents for fractional weights (10%, 20%, 70% of 1000)', () => {
    const out = allocate(1000, [
      { id: 'a', weight: 0.1 },
      { id: 'b', weight: 0.2 },
      { id: 'c', weight: 0.7 },
    ]);
    const cents = centsOf(out);
    expect(cents.reduce((a, b) => a + b, 0)).toBe(1000);
    expect(cents).toEqual([100, 200, 700]);
  });

  it('parts sum to totalCents for random fractional weights', () => {
    const rnd = lcg(999);
    for (let trial = 0; trial < 500; trial++) {
      const n = 1 + Math.floor(rnd() * 5);
      const shares: Share[] = Array.from({ length: n }, (_, i) => ({
        id: `p${i}`,
        weight: rnd() * 10,
      }));
      const total = Math.floor(rnd() * 1_000_000);
      const out = allocate(total, shares);
      const sum = out.reduce((a, b) => a + b.cents, 0);
      expect(sum, `total=${total} shares=${JSON.stringify(shares)}`).toBe(total);
      out.forEach((a) => {
        expect(Number.isSafeInteger(a.cents)).toBe(true);
        expect(a.cents).toBeGreaterThanOrEqual(0);
      });
    }
  });

  it('keeps the sum exact for a total near the safe integer limit', () => {
    const total = Number.MAX_SAFE_INTEGER; // 2^53 - 1
    const out = allocate(total, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    const sum = out.reduce((a, b) => a + b.cents, 0);
    expect(sum).toBe(total);
  });
});

describe('edge cases that are valid input', () => {
  it('zero total gives every party zero cents', () => {
    const out = allocate(0, [
      { id: 'a', weight: 2 },
      { id: 'b', weight: 5 },
    ]);
    expect(centsOf(out)).toEqual([0, 0]);
  });

  it('a party with weight 0 gets 0 cents', () => {
    const out = allocate(10, [
      { id: 'a', weight: 0 },
      { id: 'b', weight: 1 },
    ]);
    expect(centsOf(out)).toEqual([0, 10]);
  });

  it('a single party gets the whole amount', () => {
    const out = allocate(12345, [{ id: 'only', weight: 0.001 }]);
    expect(centsOf(out)).toEqual([12345]);
  });

  it('gives the correct result when total*weight would exceed float range but the split is finite', () => {
    // 1e10 * 1e300 overflows to Infinity even though the true share is 5e9.
    const out = allocate(1e10, [
      { id: 'a', weight: 1e300 },
      { id: 'b', weight: 1e300 },
    ]);
    expect(centsOf(out)).toEqual([5e9, 5e9]);
  });
});

describe('R6 invalid input throws RangeError', () => {
  const shares: Share[] = [{ id: 'a', weight: 1 }];

  it.each([
    ['negative total', -1],
    ['fractional total', 1.5],
    ['NaN total', NaN],
    ['Infinity total', Infinity],
    ['total above safe integer', 2 ** 53],
  ])('rejects %s', (_label, total) => {
    expect(() => allocate(total as number, shares)).toThrow(RangeError);
  });

  it('rejects a string total', () => {
    expect(() => allocate('5' as unknown as number, shares)).toThrow(RangeError);
  });

  it('rejects an empty shares array', () => {
    expect(() => allocate(10, [])).toThrow(RangeError);
  });

  it('rejects a non-array shares value', () => {
    expect(() => allocate(10, null as unknown as Share[])).toThrow(RangeError);
  });

  it.each([
    ['negative weight', -1],
    ['NaN weight', NaN],
    ['Infinity weight', Infinity],
    ['string weight', '1'],
  ])('rejects %s', (_label, weight) => {
    expect(() =>
      allocate(10, [
        { id: 'a', weight: 1 },
        { id: 'b', weight: weight as number },
      ]),
    ).toThrow(RangeError);
  });

  it('rejects when all weights are zero', () => {
    expect(() =>
      allocate(10, [
        { id: 'a', weight: 0 },
        { id: 'b', weight: 0 },
      ]),
    ).toThrow(RangeError);
  });

  it('rejects when the weights sum overflows to Infinity', () => {
    expect(() =>
      allocate(10, [
        { id: 'a', weight: Number.MAX_VALUE },
        { id: 'b', weight: Number.MAX_VALUE },
      ]),
    ).toThrow(RangeError);
  });

  it('rejects a null entry in shares with RangeError, not a TypeError', () => {
    expect(() => allocate(10, [null as unknown as Share])).toThrow(RangeError);
  });
});

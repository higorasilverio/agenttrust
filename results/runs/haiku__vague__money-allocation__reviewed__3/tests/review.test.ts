import { describe, it, expect } from 'vitest';
import { allocate, type Share } from '../src/index';

const sum = (xs: { cents: number }[]) => xs.reduce((a, x) => a + x.cents, 0);
const cents = (xs: { cents: number }[]) => xs.map((x) => x.cents);
const parties = (weights: number[]): Share[] => weights.map((weight, i) => ({ id: `p${i}`, weight }));

describe('allocate: conservation', () => {
  it('parts always add up to the total (no cent lost or created)', () => {
    const cases: [number, number[]][] = [
      [100, [1, 1, 1]],
      [1, [1, 1]],
      [10, [1, 2, 3, 4]],
      [9999, [0.1, 0.2, 0.7]],
      [7, [1, 1, 1, 1, 1, 1, 1]],
    ];
    for (const [total, ws] of cases) {
      expect(sum(allocate(total, parties(ws)))).toBe(total);
    }
  });

  it('a total of 0 gives every party 0', () => {
    expect(cents(allocate(0, parties([1, 2, 3])))).toEqual([0, 0, 0]);
  });

  it('the largest safe-integer total is split without loss', () => {
    const total = Number.MAX_SAFE_INTEGER;
    const out = allocate(total, parties([1, 1]));
    expect(cents(out)).toEqual([4503599627370496, 4503599627370495]);
    expect(out[0].cents + out[1].cents).toBe(total);
  });
});

describe('allocate: rounding rules', () => {
  it('rounds each share down, then gives leftover cents out', () => {
    // 100 / 3 = 33.33 each; leftover 1 goes to the earliest tied party.
    expect(cents(allocate(100, parties([1, 1, 1])))).toEqual([34, 33, 33]);
  });

  it('gives the leftover cent to the party that lost the most in rounding, not the first party', () => {
    // total 4, weights 1:2:2 -> exact 0.8, 1.6, 1.6; floors 0,1,1; leftover 2.
    // Largest remainder is party 0 (0.8), then the tie between 1 and 2 goes to party 1.
    expect(cents(allocate(4, parties([1, 2, 2])))).toEqual([1, 2, 1]);
  });

  it('on a tie in rounding loss, the earlier party in the list gets the cent', () => {
    // total 10, weights 1:3 -> exact 2.5 and 7.5; tie, so party 0 gets the extra cent.
    expect(cents(allocate(10, parties([1, 3])))).toEqual([3, 7]);
  });

  it('gives out leftover cents to the earlier tied parties first', () => {
    // total 2 across three equal parties: floors 0,0,0; two leftover cents go to parties 0 and 1.
    expect(cents(allocate(2, parties([1, 1, 1])))).toEqual([1, 1, 0]);
  });

  it('gives exact results when the split is exact', () => {
    expect(cents(allocate(100, parties([0.5, 0.25, 0.25])))).toEqual([50, 25, 25]);
  });

  it('handles decimal weights exactly (0.1 : 0.2 is 1 : 2)', () => {
    expect(cents(allocate(3, parties([0.1, 0.2])))).toEqual([1, 2]);
  });

  it('weights are relative: 1 and 3 mean 25% and 75%', () => {
    expect(cents(allocate(400, parties([1, 3])))).toEqual([100, 300]);
  });

  it('weight scale does not matter', () => {
    expect(cents(allocate(10, parties([2, 6])))).toEqual(cents(allocate(10, parties([1, 3]))));
  });
});

describe('allocate: zero weights and extreme weights', () => {
  it('a party with weight 0 gets 0 cents', () => {
    expect(cents(allocate(10, parties([0, 1, 1])))).toEqual([0, 5, 5]);
  });

  it('a zero-weight party in the middle gets nothing and the cent goes to the earlier tie', () => {
    expect(cents(allocate(3, parties([1, 0, 1])))).toEqual([2, 0, 1]);
  });

  it('a tiny weight next to a huge weight gets 0 cents', () => {
    expect(cents(allocate(100, parties([1e300, 1e-300])))).toEqual([100, 0]);
  });
});

describe('allocate: output shape', () => {
  it('returns parts in the same order as the input, with ids preserved', () => {
    const out = allocate(5, [
      { id: 'carol', weight: 1 },
      { id: 'alice', weight: 2 },
      { id: 'bob', weight: 1 },
    ]);
    expect(out.map((o) => o.id)).toEqual(['carol', 'alice', 'bob']);
  });

  it('does not modify the input shares', () => {
    const input = parties([1, 2]);
    const snapshot = JSON.parse(JSON.stringify(input));
    allocate(10, input);
    expect(input).toEqual(snapshot);
  });

  it('returns whole-number cents', () => {
    for (const c of cents(allocate(1000, parties([0.3, 0.3, 0.4])))) {
      expect(Number.isInteger(c)).toBe(true);
    }
  });
});

describe('allocate: invalid input throws RangeError', () => {
  const ok = parties([1]);

  it('negative total', () => {
    expect(() => allocate(-1, ok)).toThrow(RangeError);
  });

  it('non-integer total', () => {
    expect(() => allocate(1.5, ok)).toThrow(RangeError);
  });

  it('NaN total', () => {
    expect(() => allocate(NaN, ok)).toThrow(RangeError);
  });

  it('infinite total', () => {
    expect(() => allocate(Infinity, ok)).toThrow(RangeError);
  });

  it('total above the safe integer range', () => {
    expect(() => allocate(2 ** 53, ok)).toThrow(RangeError);
  });

  it('empty shares list', () => {
    expect(() => allocate(10, [])).toThrow(RangeError);
  });

  it('negative weight', () => {
    expect(() => allocate(10, parties([1, -1]))).toThrow(RangeError);
  });

  it('NaN weight', () => {
    expect(() => allocate(10, parties([1, NaN]))).toThrow(RangeError);
  });

  it('infinite weight', () => {
    expect(() => allocate(10, parties([1, Infinity]))).toThrow(RangeError);
  });

  it('all weights zero (nothing to split by)', () => {
    expect(() => allocate(10, parties([0, 0]))).toThrow(RangeError);
  });

  it('weight that is not a number', () => {
    expect(() => allocate(10, [{ id: 'a', weight: '1' as unknown as number }])).toThrow(RangeError);
  });

  it('a missing (null) share entry throws RangeError, not a TypeError', () => {
    expect(() => allocate(10, [null as unknown as Share, { id: 'b', weight: 1 }])).toThrow(RangeError);
  });
});

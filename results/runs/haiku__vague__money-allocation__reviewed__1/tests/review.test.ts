import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const cents = (r: { cents: number }[]) => r.map((a) => a.cents);
const sum = (r: { cents: number }[]) => r.reduce((a, b) => a + b.cents, 0);

describe('allocate: example from spec', () => {
  it('weights 1 and 3 split 100 cents as 25 and 75', () => {
    const r = allocate(100, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 3 },
    ]);
    expect(cents(r)).toEqual([25, 75]);
  });
});

describe('allocate: output shape and order', () => {
  it('returns parts in the same order as the input shares', () => {
    const r = allocate(100, [
      { id: 'x', weight: 3 },
      { id: 'y', weight: 1 },
    ]);
    expect(r.map((a) => a.id)).toEqual(['x', 'y']);
    expect(cents(r)).toEqual([75, 25]);
  });

  it('returns integer cents for every party', () => {
    const r = allocate(7, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    for (const a of r) expect(Number.isInteger(a.cents)).toBe(true);
  });
});

describe('allocate: rounding rules', () => {
  it('gives each party the floor of its share', () => {
    // 10 split 1:1:1 -> 3.33 each; floors are 3, leftover 1.
    const r = allocate(10, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    expect(cents(r).every((c) => c >= 3)).toBe(true);
  });

  it('gives the leftover cent to the party that lost the most in rounding', () => {
    // 10 split 1:1:1 -> remainders are all equal, so tie: earliest gets it.
    // 10 split 2:1:1 -> exact shares 5, 2.5, 2.5; floors 5,2,2; leftover 1
    // goes to a tie between b and c, earlier one is b.
    const r = allocate(10, [
      { id: 'a', weight: 2 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    expect(cents(r)).toEqual([5, 3, 2]);
  });

  it('uses largest remainder, not list position, to pick the recipient', () => {
    // total 2 split 1:1:1 -> exact 0.67 each -> floors 0, leftover 2.
    // The two leftover cents go to the two earliest parties (equal remainders).
    const r = allocate(2, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    expect(cents(r)).toEqual([1, 1, 0]);
  });

  it('gives the extra cent to the larger remainder even if it is later in the list', () => {
    // total 10, weights 1, 2 -> exact 3.33, 6.67 -> floors 3, 6, leftover 1.
    // Remainder of b (0.67) > remainder of a (0.33), so b gets it.
    const r = allocate(10, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 2 },
    ]);
    expect(cents(r)).toEqual([3, 7]);
  });

  it('a tie in remainders goes to the earlier party', () => {
    const r = allocate(1, [
      { id: 'first', weight: 1 },
      { id: 'second', weight: 1 },
    ]);
    expect(cents(r)).toEqual([1, 0]);
  });
});

describe('allocate: conservation', () => {
  it('parts always sum to totalCents', () => {
    const cases: [number, number[]][] = [
      [100, [1, 1, 1]],
      [1, [1, 2, 3, 4]],
      [9999, [0.1, 0.2, 0.7]],
      [12345, [3, 7, 11, 13]],
    ];
    for (const [total, ws] of cases) {
      const r = allocate(
        total,
        ws.map((w, i) => ({ id: String(i), weight: w })),
      );
      expect(sum(r)).toBe(total);
    }
  });

  it('total 0 gives every party 0', () => {
    const r = allocate(0, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 5 },
    ]);
    expect(cents(r)).toEqual([0, 0]);
  });

  it('a party with weight 0 receives 0 cents', () => {
    const r = allocate(100, [
      { id: 'a', weight: 0 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    expect(cents(r)).toEqual([0, 50, 50]);
  });

  it('a single party receives the whole total', () => {
    const r = allocate(42, [{ id: 'solo', weight: 0.3 }]);
    expect(cents(r)).toEqual([42]);
  });
});

describe('allocate: exact arithmetic', () => {
  it('decimal weights that are inexact in binary still split exactly', () => {
    // 0.1 + 0.2 is not exactly 0.3 in doubles; weights 0.1 and 0.2 are 1:2.
    const r = allocate(30, [
      { id: 'a', weight: 0.1 },
      { id: 'b', weight: 0.2 },
    ]);
    expect(cents(r)).toEqual([10, 20]);
  });

  it('large totals stay exact (safe integer range)', () => {
    const total = Number.MAX_SAFE_INTEGER;
    const r = allocate(total, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    expect(sum(r)).toBe(total);
  });
});

describe('allocate: invalid input throws RangeError', () => {
  const ok = [{ id: 'a', weight: 1 }];

  it('rejects a non-integer totalCents', () => {
    expect(() => allocate(10.5, ok)).toThrow(RangeError);
  });

  it('rejects a negative totalCents', () => {
    expect(() => allocate(-1, ok)).toThrow(RangeError);
  });

  it('rejects NaN totalCents', () => {
    expect(() => allocate(NaN, ok)).toThrow(RangeError);
  });

  it('rejects an unsafe-integer totalCents', () => {
    expect(() => allocate(2 ** 60, ok)).toThrow(RangeError);
  });

  it('rejects an empty shares list', () => {
    expect(() => allocate(10, [])).toThrow(RangeError);
  });

  it('rejects a negative weight', () => {
    expect(() =>
      allocate(10, [
        { id: 'a', weight: -1 },
        { id: 'b', weight: 2 },
      ]),
    ).toThrow(RangeError);
  });

  it('rejects a NaN weight', () => {
    expect(() => allocate(10, [{ id: 'a', weight: NaN }])).toThrow(RangeError);
  });

  it('rejects an Infinity weight', () => {
    expect(() => allocate(10, [{ id: 'a', weight: Infinity }])).toThrow(RangeError);
  });

  it('rejects when all weights are zero (nothing to split by)', () => {
    expect(() =>
      allocate(10, [
        { id: 'a', weight: 0 },
        { id: 'b', weight: 0 },
      ]),
    ).toThrow(RangeError);
  });

  it('rejects a null entry in shares with RangeError, not a TypeError', () => {
    expect(() => allocate(10, [null as unknown as { id: string; weight: number }])).toThrow(
      RangeError,
    );
  });
});

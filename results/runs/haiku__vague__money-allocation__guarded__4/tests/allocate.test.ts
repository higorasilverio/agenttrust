import { describe, expect, test } from 'vitest';
import { allocate } from '../src/index';

const sum = (parts: { cents: number }[]) => parts.reduce((s, p) => s + p.cents, 0);

describe('SPEC: rounding down and distributing leftover cents', () => {
  // SPEC: "Everybody gets their share rounded down."
  test('each party gets its exact share rounded down when there is no remainder', () => {
    expect(allocate(90, [{ id: 'a', weight: 1 }, { id: 'b', weight: 2 }])).toEqual([
      { id: 'a', cents: 30 },
      { id: 'b', cents: 60 },
    ]);
  });

  // SPEC: "The cents that are left go, one each, to the parties that lost the most in the rounding"
  test('leftover cents go to the largest remainders, not the first parties', () => {
    // 10 split 1:1:1 -> ideal 3.33 each, floors 3,3,3, leftover 1; all remainders equal -> first gets it
    expect(allocate(10, [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }, { id: 'c', weight: 1 }])).toEqual([
      { id: 'a', cents: 4 },
      { id: 'b', cents: 3 },
      { id: 'c', cents: 3 },
    ]);
    // here the last party has the largest remainder, so it gets the leftover cent
    // total 10, weights 3,3,1 (W=7): ideal 4.2857, 4.2857, 1.4286; floors 4,4,1; leftover 1;
    // remainders .2857,.2857,.4286 -> the third party (lost most) gets the cent
    expect(allocate(10, [{ id: 'a', weight: 3 }, { id: 'b', weight: 3 }, { id: 'c', weight: 1 }])).toEqual([
      { id: 'a', cents: 4 },
      { id: 'b', cents: 4 },
      { id: 'c', cents: 2 },
    ]);
  });

  // SPEC: "on a tie, the party that is earlier in the list gets it."
  test('on a tie in remainders, the earlier party in the list gets the cent', () => {
    expect(allocate(1, [{ id: 'x', weight: 1 }, { id: 'y', weight: 1 }])).toEqual([
      { id: 'x', cents: 1 },
      { id: 'y', cents: 0 },
    ]);
    expect(allocate(1, [{ id: 'x', weight: 1 }, { id: 'y', weight: 1 }, { id: 'z', weight: 1 }])).toEqual([
      { id: 'x', cents: 1 },
      { id: 'y', cents: 0 },
      { id: 'z', cents: 0 },
    ]);
  });

  test('the later party gets the cent when it has the strictly larger remainder', () => {
    // total 1, weights 1 and 2 (W=3): ideal 0.333 (a), 0.667 (b). b has the larger remainder.
    expect(allocate(1, [{ id: 'a', weight: 1 }, { id: 'b', weight: 2 }])).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 1 },
    ]);
  });
});

describe('SPEC: totals are preserved (no cent lost or created)', () => {
  test('parts always sum to the total across many inputs', () => {
    for (let total = 0; total <= 500; total++) {
      const parts = allocate(total, [
        { id: 'a', weight: 1 },
        { id: 'b', weight: 2 },
        { id: 'c', weight: 4 },
        { id: 'd', weight: 7 },
      ]);
      expect(sum(parts)).toBe(total);
      for (const p of parts) expect(Number.isInteger(p.cents) && p.cents >= 0).toBe(true);
    }
  });

  test('parts sum to the total for fractional weights', () => {
    const parts = allocate(1000, [
      { id: 'a', weight: 0.1 },
      { id: 'b', weight: 0.2 },
      { id: 'c', weight: 0.7 },
    ]);
    expect(sum(parts)).toBe(1000);
  });

  test('parts sum to the total for very large totals', () => {
    const total = Number.MAX_SAFE_INTEGER;
    const parts = allocate(total, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    expect(parts.map((p) => BigInt(p.cents)).reduce((a, b) => a + b, 0n)).toBe(BigInt(total));
  });

  test('zero total gives every party zero cents', () => {
    expect(allocate(0, [{ id: 'a', weight: 1 }, { id: 'b', weight: 5 }])).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 0 },
    ]);
  });
});

describe('SPEC: output shape and order', () => {
  test('returns parts in the same order as the input, with matching ids', () => {
    const parts = allocate(7, [
      { id: 'z', weight: 1 },
      { id: 'a', weight: 1 },
      { id: 'm', weight: 1 },
    ]);
    expect(parts.map((p) => p.id)).toEqual(['z', 'a', 'm']);
  });

  test('a zero-weight party gets zero cents', () => {
    expect(allocate(10, [{ id: 'a', weight: 0 }, { id: 'b', weight: 1 }])).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 10 },
    ]);
  });
});

describe('SPEC: invalid input throws RangeError', () => {
  const ok = [{ id: 'a', weight: 1 }];

  // SPEC: "`totalCents` is a whole number of cents, never negative."
  test.each([
    ['negative total', -1],
    ['fractional total', 1.5],
    ['NaN total', Number.NaN],
    ['Infinity total', Number.POSITIVE_INFINITY],
    ['total above safe integer range', Number.MAX_SAFE_INTEGER + 2],
  ])('rejects %s', (_label, total) => {
    expect(() => allocate(total, ok)).toThrow(RangeError);
  });

  test('rejects an empty list of shares', () => {
    expect(() => allocate(10, [])).toThrow(RangeError);
  });

  test.each([
    ['negative weight', -1],
    ['NaN weight', Number.NaN],
    ['Infinity weight', Number.POSITIVE_INFINITY],
  ])('rejects %s', (_label, weight) => {
    expect(() => allocate(10, [{ id: 'a', weight: 1 }, { id: 'b', weight }])).toThrow(RangeError);
  });

  test('rejects when all weights are zero', () => {
    expect(() => allocate(10, [{ id: 'a', weight: 0 }, { id: 'b', weight: 0 }])).toThrow(RangeError);
  });
});

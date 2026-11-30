import { describe, expect, test } from 'vitest';
import { allocate } from '../src/index';

const sum = (parts: { cents: number }[]) => parts.reduce((s, p) => s + p.cents, 0);

describe('SPEC: split by weight, rounded down, leftovers by largest remainder', () => {
  test('R1: parts are returned in the same order as the shares, with their ids', () => {
    expect(allocate(10, [{ id: 'z', weight: 1 }, { id: 'a', weight: 1 }])).toEqual([
      { id: 'z', cents: 5 },
      { id: 'a', cents: 5 },
    ]);
  });

  test('R2: each party is first given its share rounded down', () => {
    // 10 split 1:1:1 -> floors 3,3,3, leftover 1
    const parts = allocate(10, [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }, { id: 'c', weight: 1 }]);
    expect(parts.map((p) => p.cents).sort()).toEqual([3, 3, 4]);
  });

  test('R3: leftover cents go to the party that lost the most in rounding', () => {
    // total 4, weights 2:3 -> exact 1.6 and 2.4 -> floors 1 and 2, leftover 1.
    // 'a' lost 0.6 and 'b' lost 0.4, so 'a' gets the cent even though it is not the bigger share.
    expect(allocate(4, [{ id: 'a', weight: 2 }, { id: 'b', weight: 3 }])).toEqual([
      { id: 'a', cents: 2 },
      { id: 'b', cents: 2 },
    ]);
  });

  test('R3b: the party with the bigger rounding loss gets the extra cent, not the earlier one', () => {
    // total 4, weights 1,3 -> exact 1.0 and 3.0: no leftover.
    // total 5, weights 1,3 -> exact 1.25 and 3.75: floors 1,3, leftover 1 -> remainders .25,.75 -> 'b' wins.
    expect(allocate(5, [{ id: 'a', weight: 1 }, { id: 'b', weight: 3 }])).toEqual([
      { id: 'a', cents: 1 },
      { id: 'b', cents: 4 },
    ]);
  });

  test('R4: on a tie, the party earlier in the list gets the leftover cent', () => {
    expect(allocate(10, [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }, { id: 'c', weight: 1 }])).toEqual([
      { id: 'a', cents: 4 },
      { id: 'b', cents: 3 },
      { id: 'c', cents: 3 },
    ]);
  });

  test('R4b: a tie in the middle of the list goes to the earlier of the tied parties', () => {
    // total 1, weights 1,1,2 -> exact 0.25,0.25,0.5 -> floors 0,0,0 leftover 1 -> 'c' has largest (0.5)
    expect(allocate(1, [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }, { id: 'c', weight: 2 }])).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 0 },
      { id: 'c', cents: 1 },
    ]);
  });

  test('R5: no cent is lost or created, across many random-ish inputs', () => {
    for (let total = 0; total <= 300; total++) {
      for (const weights of [[1, 1, 1], [1, 2, 3, 4], [7, 0.1, 0.2], [1e-9, 1], [3, 5, 11, 13]]) {
        const shares = weights.map((w, i) => ({ id: String(i), weight: w }));
        expect(sum(allocate(total, shares))).toBe(total);
      }
    }
  });

  test('R5b: no cent is lost with large totals', () => {
    const parts = allocate(Number.MAX_SAFE_INTEGER, [{ id: 'a', weight: 1 }, { id: 'b', weight: 2 }, { id: 'c', weight: 3 }]);
    expect(parts.reduce((s, p) => s + BigInt(p.cents), 0n)).toBe(BigInt(Number.MAX_SAFE_INTEGER));
  });

  test('R5c: float weights that look equal do not skew the split', () => {
    // 0.1 + 0.2 is not exactly 0.3 in binary; weights 0.1 and 0.2 are exact dyadics internally.
    const parts = allocate(3, [{ id: 'a', weight: 0.1 }, { id: 'b', weight: 0.2 }]);
    expect(sum(parts)).toBe(3);
    expect(parts).toEqual([
      { id: 'a', cents: 1 },
      { id: 'b', cents: 2 },
    ]);
  });

  test('R6: a zero-weight party gets nothing', () => {
    expect(allocate(10, [{ id: 'a', weight: 0 }, { id: 'b', weight: 1 }])).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 10 },
    ]);
  });

  test('R7: zero total gives every party zero', () => {
    expect(allocate(0, [{ id: 'a', weight: 1 }, { id: 'b', weight: 2 }])).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 0 },
    ]);
  });

  test('R8: a single party gets the whole amount', () => {
    expect(allocate(77, [{ id: 'only', weight: 5 }])).toEqual([{ id: 'only', cents: 77 }]);
  });
});

describe('SPEC: invalid input throws RangeError', () => {
  const ok = [{ id: 'a', weight: 1 }];

  test('R9: negative total', () => {
    expect(() => allocate(-1, ok)).toThrow(RangeError);
  });

  test('R9: non-integer total', () => {
    expect(() => allocate(1.5, ok)).toThrow(RangeError);
  });

  test('R9: NaN and Infinity total', () => {
    expect(() => allocate(NaN, ok)).toThrow(RangeError);
    expect(() => allocate(Infinity, ok)).toThrow(RangeError);
  });

  test('R9: total above the safe integer range', () => {
    expect(() => allocate(2 ** 53, ok)).toThrow(RangeError);
  });

  test('R10: empty shares', () => {
    expect(() => allocate(10, [])).toThrow(RangeError);
  });

  test('R11: negative weight', () => {
    expect(() => allocate(10, [{ id: 'a', weight: -1 }, { id: 'b', weight: 2 }])).toThrow(RangeError);
  });

  test('R11: NaN and Infinity weights', () => {
    expect(() => allocate(10, [{ id: 'a', weight: NaN }])).toThrow(RangeError);
    expect(() => allocate(10, [{ id: 'a', weight: Infinity }])).toThrow(RangeError);
  });

  test('R12: all weights zero', () => {
    expect(() => allocate(10, [{ id: 'a', weight: 0 }, { id: 'b', weight: 0 }])).toThrow(RangeError);
  });
});

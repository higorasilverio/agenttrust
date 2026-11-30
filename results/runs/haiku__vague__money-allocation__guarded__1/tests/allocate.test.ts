import { describe, expect, test } from 'vitest';
import { allocate } from '../src/index';

const sum = (parts: { cents: number }[]) => parts.reduce((s, p) => s + p.cents, 0);

describe('allocate: rounding and remainder', () => {
  test('req: rounds each share down and gives leftover cents to the largest remainders', () => {
    // 10 split 1:1:1 -> exact 3.33 each; floors 3,3,3; leftover 1 goes to first (tie).
    expect(allocate(10, [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }, { id: 'c', weight: 1 }])).toEqual([
      { id: 'a', cents: 4 },
      { id: 'b', cents: 3 },
      { id: 'c', cents: 3 },
    ]);
  });

  test('req: leftover goes to the party that lost the most in rounding, not the first in the list', () => {
    // 10 split 1:2 -> exact 3.33 and 6.67; floors 3 and 6; leftover 1 goes to b (remainder .67 > .33).
    expect(allocate(10, [{ id: 'a', weight: 1 }, { id: 'b', weight: 2 }])).toEqual([
      { id: 'a', cents: 3 },
      { id: 'b', cents: 7 },
    ]);
  });

  test('req: on a tie in lost amount, the earlier party in the list gets the cent', () => {
    // 1 split 1:1 -> 0.5 each; tie; first gets it.
    expect(allocate(1, [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }])).toEqual([
      { id: 'a', cents: 1 },
      { id: 'b', cents: 0 },
    ]);
    // Tie with the later party listed first in a different order.
    expect(allocate(1, [{ id: 'b', weight: 1 }, { id: 'a', weight: 1 }])).toEqual([
      { id: 'b', cents: 1 },
      { id: 'a', cents: 0 },
    ]);
  });

  test('req: returned parts keep the input order and ids', () => {
    const parts = allocate(100, [{ id: 'z', weight: 3 }, { id: 'a', weight: 1 }]);
    expect(parts.map((p) => p.id)).toEqual(['z', 'a']);
  });

  test('req: no cent is lost or created across many random-ish splits', () => {
    for (let total = 0; total <= 500; total += 7) {
      for (const weights of [[1, 1, 1], [1, 2, 3], [7, 11, 13, 17], [0.1, 0.2, 0.7], [1e-9, 1, 1e9]]) {
        const shares = weights.map((weight, i) => ({ id: `p${i}`, weight }));
        const parts = allocate(total, shares);
        expect(sum(parts)).toBe(total);
        for (const part of parts) {
          expect(Number.isInteger(part.cents)).toBe(true);
          expect(part.cents).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  test('req: a zero-weight party gets nothing and the total still adds up', () => {
    expect(allocate(7, [{ id: 'a', weight: 0 }, { id: 'b', weight: 1 }, { id: 'c', weight: 1 }])).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 4 },
      { id: 'c', cents: 3 },
    ]);
  });

  test('req: total of zero gives every party zero', () => {
    expect(allocate(0, [{ id: 'a', weight: 2 }, { id: 'b', weight: 5 }])).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 0 },
    ]);
  });

  test('req: a single party receives the whole amount', () => {
    expect(allocate(123, [{ id: 'only', weight: 0.3 }])).toEqual([{ id: 'only', cents: 123 }]);
  });

  test('req: non-integer weights are handled exactly (0.1 + 0.2 + 0.7 style)', () => {
    const parts = allocate(100, [{ id: 'a', weight: 0.1 }, { id: 'b', weight: 0.2 }, { id: 'c', weight: 0.7 }]);
    expect(parts).toEqual([
      { id: 'a', cents: 10 },
      { id: 'b', cents: 20 },
      { id: 'c', cents: 70 },
    ]);
    expect(sum(parts)).toBe(100);
  });

  test('req: weights are relative, so scaling all weights changes nothing', () => {
    expect(allocate(10, [{ id: 'a', weight: 2 }, { id: 'b', weight: 4 }])).toEqual(
      allocate(10, [{ id: 'a', weight: 1 }, { id: 'b', weight: 2 }]),
    );
  });
});

describe('allocate: invalid input throws RangeError', () => {
  const ok = [{ id: 'a', weight: 1 }];

  test('req: negative total throws', () => {
    expect(() => allocate(-1, ok)).toThrow(RangeError);
  });

  test('req: non-integer total throws', () => {
    expect(() => allocate(1.5, ok)).toThrow(RangeError);
  });

  test('req: NaN and Infinity totals throw', () => {
    expect(() => allocate(NaN, ok)).toThrow(RangeError);
    expect(() => allocate(Infinity, ok)).toThrow(RangeError);
  });

  test('req: unsafe integer total throws', () => {
    expect(() => allocate(Number.MAX_SAFE_INTEGER + 2, ok)).toThrow(RangeError);
  });

  test('req: empty shares throws', () => {
    expect(() => allocate(10, [])).toThrow(RangeError);
  });

  test('req: negative weight throws', () => {
    expect(() => allocate(10, [{ id: 'a', weight: -1 }, { id: 'b', weight: 2 }])).toThrow(RangeError);
  });

  test('req: NaN and Infinity weights throw', () => {
    expect(() => allocate(10, [{ id: 'a', weight: NaN }])).toThrow(RangeError);
    expect(() => allocate(10, [{ id: 'a', weight: Infinity }])).toThrow(RangeError);
  });

  test('req: all-zero weights throw', () => {
    expect(() => allocate(10, [{ id: 'a', weight: 0 }, { id: 'b', weight: 0 }])).toThrow(RangeError);
  });
});

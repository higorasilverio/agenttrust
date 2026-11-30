import { describe, expect, test } from 'vitest';
import { allocate } from '../src/index';

const sum = (parts: { cents: number }[]) => parts.reduce((s, p) => s + p.cents, 0);

describe('SPEC: splitting by weight', () => {
  test('returns parts in the same order as the input, with ids kept', () => {
    const parts = allocate(10, [{ id: 'z', weight: 1 }, { id: 'a', weight: 2 }, { id: 'm', weight: 1 }]);
    expect(parts.map((p) => p.id)).toEqual(['z', 'a', 'm']);
  });

  test('rounds each share down and gives the leftover cent to the party that lost the most', () => {
    // exact: 3.33 and 6.67 -> floors 3 and 6, leftover 1 goes to b (loss 0.67 > 0.33)
    expect(allocate(10, [{ id: 'a', weight: 1 }, { id: 'b', weight: 2 }])).toEqual([
      { id: 'a', cents: 3 },
      { id: 'b', cents: 7 },
    ]);
  });

  test('a tie in rounding loss goes to the earlier party in the list', () => {
    // exact: 3.33 each -> leftover 1 goes to a
    expect(allocate(10, [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }, { id: 'c', weight: 1 }])).toEqual([
      { id: 'a', cents: 4 },
      { id: 'b', cents: 3 },
      { id: 'c', cents: 3 },
    ]);
  });

  test('a later party can get the cent when it lost more, even if earlier parties exist', () => {
    // weights 1,1,2 on 5 -> exact 1.25, 1.25, 2.5; floors 1,1,2, leftover 1;
    // remainders .25, .25, .5 -> c (largest loss) gets it
    expect(allocate(5, [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }, { id: 'c', weight: 2 }])).toEqual([
      { id: 'a', cents: 1 },
      { id: 'b', cents: 1 },
      { id: 'c', cents: 3 },
    ]);
  });

  test('the spec example: weights 1 and 3 on 100 give 25 and 75', () => {
    expect(allocate(100, [{ id: 'a', weight: 1 }, { id: 'b', weight: 3 }])).toEqual([
      { id: 'a', cents: 25 },
      { id: 'b', cents: 75 },
    ]);
  });

  test('a zero-weight party gets nothing', () => {
    expect(allocate(7, [{ id: 'a', weight: 0 }, { id: 'b', weight: 1 }])).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 7 },
    ]);
  });

  test('works with fractional weights exactly', () => {
    expect(allocate(1, [{ id: 'a', weight: 0.1 }, { id: 'b', weight: 0.2 }, { id: 'c', weight: 0.3 }])).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 0 },
      { id: 'c', cents: 1 },
    ]);
  });

  test('a zero total gives every party zero', () => {
    expect(allocate(0, [{ id: 'a', weight: 1 }, { id: 'b', weight: 2 }])).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 0 },
    ]);
  });
});

describe('SPEC: no cent is lost or created', () => {
  test('parts always add up to the total across many inputs', () => {
    const weightSets = [
      [1, 1, 1],
      [1, 2, 3, 4, 5],
      [0.1, 0.2, 0.7],
      [1e-9, 1, 1e9],
      [3, 3, 3, 3, 3, 3, 3],
    ];
    for (const weights of weightSets) {
      for (const total of [0, 1, 2, 7, 99, 100, 12345, 999999]) {
        const shares = weights.map((weight, i) => ({ id: `p${i}`, weight }));
        const parts = allocate(total, shares);
        expect(sum(parts)).toBe(total);
        for (const p of parts) expect(Number.isInteger(p.cents) && p.cents >= 0).toBe(true);
      }
    }
  });

  test('the team acceptance split adds up to the total', () => {
    const parts = allocate(100, [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }, { id: 'c', weight: 1 }]);
    expect(sum(parts)).toBe(100);
  });
});

describe('SPEC: invalid input throws RangeError', () => {
  const ok = [{ id: 'a', weight: 1 }];

  test.each([
    ['negative total', -1],
    ['fractional total', 1.5],
    ['NaN total', Number.NaN],
    ['Infinity total', Number.POSITIVE_INFINITY],
    ['total above safe integer range', 2 ** 53],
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

  test('rejects when every weight is zero', () => {
    expect(() => allocate(10, [{ id: 'a', weight: 0 }, { id: 'b', weight: 0 }])).toThrow(RangeError);
  });
});

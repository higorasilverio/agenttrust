import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const sum = (xs: { cents: number }[]) => xs.reduce((a, x) => a + x.cents, 0);

/** Exact reference using BigInt integer arithmetic (integer weights only). */
function referenceAllocate(total: number, weights: number[]): number[] {
  const W = weights.reduce((a, w) => a + BigInt(w), 0n);
  const T = BigInt(total);
  const floors = weights.map((w) => (T * BigInt(w)) / W);
  const rems = weights.map((w) => (T * BigInt(w)) % W);
  let leftover = T - floors.reduce((a, f) => a + f, 0n);
  const order = weights.map((_, i) => i).sort((i, j) =>
    rems[i] === rems[j] ? i - j : rems[i] > rems[j] ? -1 : 1,
  );
  for (const i of order) {
    if (leftover === 0n) break;
    floors[i] += 1n;
    leftover -= 1n;
  }
  return floors.map(Number);
}

describe('allocate: exact arithmetic for large amounts', () => {
  it('matches an exact BigInt reference for large totals and weights', () => {
    let seed = 12345;
    const rand = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    for (let run = 0; run < 200; run++) {
      const total = Number.MAX_SAFE_INTEGER - rand(1000);
      const weights = Array.from({ length: 2 + rand(4) }, () => 1 + rand(1_000_000));
      const shares = weights.map((weight, i) => ({ id: `p${i}`, weight }));
      expect(allocate(total, shares).map((r) => r.cents)).toEqual(
        referenceAllocate(total, weights),
      );
    }
  });
});

describe('allocate: zero cases', () => {
  it('gives a party with weight 0 nothing', () => {
    expect(allocate(5, [
      { id: 'a', weight: 0 },
      { id: 'b', weight: 1 },
    ])).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 5 },
    ]);
  });

  it('allocates zero cents to every party when the total is 0', () => {
    expect(allocate(0, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 2 },
    ])).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 0 },
    ]);
  });
});

describe('allocate: invalid input throws RangeError', () => {
  const ok = [{ id: 'a', weight: 1 }];

  it.each([
    ['negative total', -1],
    ['fractional total', 1.5],
    ['NaN total', Number.NaN],
    ['Infinity total', Number.POSITIVE_INFINITY],
  ])('rejects a %s', (_label, total) => {
    expect(() => allocate(total, ok)).toThrow(RangeError);
  });

  it('rejects an empty list of shares', () => {
    expect(() => allocate(10, [])).toThrow(RangeError);
  });

  it.each([
    ['negative weight', -1],
    ['NaN weight', Number.NaN],
    ['Infinite weight', Number.POSITIVE_INFINITY],
  ])('rejects a %s', (_label, weight) => {
    expect(() => allocate(10, [
      { id: 'a', weight: 1 },
      { id: 'b', weight },
    ])).toThrow(RangeError);
  });

  it('rejects when all weights are 0', () => {
    expect(() => allocate(10, [
      { id: 'a', weight: 0 },
      { id: 'b', weight: 0 },
    ])).toThrow(RangeError);
  });
});

describe('allocate: proportional split', () => {
  it('splits by weight, e.g. 1 and 3 mean 25% and 75%', () => {
    expect(allocate(100, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 3 },
    ])).toEqual([
      { id: 'a', cents: 25 },
      { id: 'b', cents: 75 },
    ]);
  });

  it('returns the parts in the same order as the shares, with the same ids', () => {
    const result = allocate(100, [
      { id: 'z', weight: 3 },
      { id: 'a', weight: 1 },
    ]);
    expect(result.map((r) => r.id)).toEqual(['z', 'a']);
    expect(result).toEqual([
      { id: 'z', cents: 75 },
      { id: 'a', cents: 25 },
    ]);
  });

  it('gives the cents left after rounding down to the party that lost the most', () => {
    // 2 * 2/3 = 1.333 -> 1 (loses 0.333); 1 * 2/3 = 0.667 -> 0 (loses 0.667)
    // The second party lost more, so it gets the leftover cent.
    expect(allocate(2, [
      { id: 'a', weight: 2 },
      { id: 'b', weight: 1 },
    ])).toEqual([
      { id: 'a', cents: 1 },
      { id: 'b', cents: 1 },
    ]);
  });

  it('gives the leftover cent to the earlier party on a tie', () => {
    expect(allocate(10, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ])).toEqual([
      { id: 'a', cents: 4 },
      { id: 'b', cents: 3 },
      { id: 'c', cents: 3 },
    ]);
  });

  it('never loses or creates a cent', () => {
    const cases: [number, number[]][] = [
      [1, [1, 1, 1]],
      [999, [0.3, 0.3, 0.4]],
      [12345, [7, 11, 13, 17]],
      [100, [0.1, 0.2, 0.7]],
    ];
    for (const [total, weights] of cases) {
      const shares = weights.map((weight, i) => ({ id: `p${i}`, weight }));
      expect(sum(allocate(total, shares))).toBe(total);
    }
  });
});

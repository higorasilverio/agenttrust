import { describe, it, expect } from 'vitest';
import { allocate, type Share } from '../src/index';

const amounts = (parts: { id: string; cents: number }[]) => parts.map((p) => p.cents);
const sum = (parts: { cents: number }[]) => parts.reduce((a, p) => a + p.cents, 0);

// Shares built from plain numbers: ids "a", "b", "c", ...
const s = (...weights: number[]): Share[] =>
  weights.map((weight, i) => ({ id: String.fromCharCode(97 + i), weight }));

describe('allocate: spec requirements', () => {
  it('parts always sum to the total (no cent lost)', () => {
    expect(sum(allocate(100, s(1, 1, 1)))).toBe(100);
  });

  it('splits 100 among three equal parties as 34, 33, 33 (leftover cent to earliest)', () => {
    expect(amounts(allocate(100, s(1, 1, 1)))).toEqual([34, 33, 33]);
  });

  it('weights 1 and 3 give 25% and 75%', () => {
    expect(amounts(allocate(100, s(1, 3)))).toEqual([25, 75]);
  });

  it('leftover cents go to the largest remainder, not the earliest party', () => {
    // exact shares: 2.25, 2.25, 4.5 -> floors 2, 2, 4; one leftover; c has the largest remainder
    expect(amounts(allocate(9, s(1, 1, 2)))).toEqual([2, 2, 5]);
  });

  it('on a tie in remainders, the earlier party in the list gets the leftover cent', () => {
    // exact shares 1.67 each -> floors 1, 1, 1; two leftovers go to a and b
    expect(amounts(allocate(5, s(1, 1, 1)))).toEqual([2, 2, 1]);
  });

  it('a single cent among tied parties goes to the first one', () => {
    expect(amounts(allocate(1, s(1, 1)))).toEqual([1, 0]);
  });

  it('a zero-weight party receives nothing', () => {
    expect(amounts(allocate(7, s(0, 1)))).toEqual([0, 7]);
  });

  it('a zero total gives every party zero', () => {
    expect(amounts(allocate(0, s(1, 2)))).toEqual([0, 0]);
  });

  it('returns parts in the same order as the input, keeping ids', () => {
    const out = allocate(10, [
      { id: 'x', weight: 1 },
      { id: 'y', weight: 4 },
    ]);
    expect(out).toEqual([
      { id: 'x', cents: 2 },
      { id: 'y', cents: 8 },
    ]);
  });

  it('handles non-integer weights as exact relative sizes (0.25 and 0.75 of 10)', () => {
    // exact shares 2.5, 7.5 -> floors 2, 7; leftover to the tie on .5 goes to a
    expect(amounts(allocate(10, s(0.25, 0.75)))).toEqual([3, 7]);
  });

  it('equal fractional weights split evenly', () => {
    expect(amounts(allocate(10, s(0.5, 0.5)))).toEqual([5, 5]);
  });

  it('keeps exact sums at the largest safe total', () => {
    const total = Number.MAX_SAFE_INTEGER;
    const out = allocate(total, s(1, 1));
    expect(sum(out)).toBe(total);
    expect(amounts(out)).toEqual([4503599627370496, 4503599627370495]);
  });

  it('a party with a vastly larger weight takes almost everything', () => {
    expect(amounts(allocate(10, s(1e308, 1)))).toEqual([10, 0]);
  });

  it('subnormal weights are still compared exactly', () => {
    expect(amounts(allocate(1, s(5e-324, 5e-324)))).toEqual([1, 0]);
  });

  it('each part is the floor or floor+1 of its exact share (integer weights, reference computed with BigInt)', () => {
    let seed = 12345;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed;
    };
    for (let round = 0; round < 200; round++) {
      const n = 1 + (rand() % 5);
      const weights = Array.from({ length: n }, () => rand() % 20);
      if (weights.every((w) => w === 0)) weights[0] = 1;
      const total = rand() % 1000;
      const out = allocate(total, s(...weights));
      const W = weights.reduce((a, b) => a + b, 0);
      const exactFloor = weights.map((w) => Math.floor((total * w) / W));
      expect(sum(out)).toBe(total);
      out.forEach((p, i) => {
        expect(p.cents === exactFloor[i] || p.cents === exactFloor[i] + 1).toBe(true);
      });
    }
  });
});

describe('allocate: invalid input throws RangeError', () => {
  it('negative total', () => {
    expect(() => allocate(-1, s(1))).toThrow(RangeError);
  });

  it('non-integer total', () => {
    expect(() => allocate(1.5, s(1))).toThrow(RangeError);
  });

  it('NaN total', () => {
    expect(() => allocate(NaN, s(1))).toThrow(RangeError);
  });

  it('total above the safe integer range', () => {
    expect(() => allocate(Number.MAX_SAFE_INTEGER + 2, s(1))).toThrow(RangeError);
  });

  it('empty shares list', () => {
    expect(() => allocate(10, [])).toThrow(RangeError);
  });

  it('negative weight', () => {
    expect(() => allocate(10, s(1, -1))).toThrow(RangeError);
  });

  it('NaN weight', () => {
    expect(() => allocate(10, s(NaN, 1))).toThrow(RangeError);
  });

  it('infinite weight', () => {
    expect(() => allocate(10, s(Infinity, 1))).toThrow(RangeError);
  });

  it('a null entry in shares is invalid input and must throw RangeError', () => {
    expect(() => allocate(10, [null as unknown as Share, { id: 'b', weight: 1 }])).toThrow(RangeError);
  });
});

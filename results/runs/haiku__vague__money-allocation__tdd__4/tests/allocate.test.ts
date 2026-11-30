import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

describe('allocate: proportional split', () => {
  it('splits by weight and returns parts in input order with their ids', () => {
    expect(
      allocate(100, [
        { id: 'a', weight: 1 },
        { id: 'b', weight: 3 },
      ]),
    ).toEqual([
      { id: 'a', cents: 25 },
      { id: 'b', cents: 75 },
    ]);
  });
});

describe('allocate: leftover cents', () => {
  it('gives the leftover cent to the earliest party on a tie', () => {
    // 10 / 3 = 3.33 each; the one leftover cent goes to 'a' (earliest).
    expect(
      allocate(10, [
        { id: 'a', weight: 1 },
        { id: 'b', weight: 1 },
        { id: 'c', weight: 1 },
      ]),
    ).toEqual([
      { id: 'a', cents: 4 },
      { id: 'b', cents: 3 },
      { id: 'c', cents: 3 },
    ]);
  });

  it('gives the leftover cent to the party that lost the most in rounding, not the first one', () => {
    // 5 * 1/3 = 1.67 (loses 2/3), 5 * 2/3 = 3.33 (loses 1/3).
    // 'x' lost more, so it gets the extra cent even though 'y' is not first.
    expect(
      allocate(5, [
        { id: 'y', weight: 2 },
        { id: 'x', weight: 1 },
      ]),
    ).toEqual([
      { id: 'y', cents: 3 },
      { id: 'x', cents: 2 },
    ]);
  });

  it('never loses or creates a cent', () => {
    const cases: [number, number[]][] = [
      [1, [1, 1, 1]],
      [100, [1, 1, 1]],
      [999, [7, 3, 11, 2]],
      [12345, [0.3, 0.3, 0.4]],
    ];
    for (const [total, weights] of cases) {
      const parts = allocate(
        total,
        weights.map((weight, i) => ({ id: `p${i}`, weight })),
      );
      const sum = parts.reduce((acc, p) => acc + p.cents, 0);
      expect(sum).toBe(total);
    }
  });
});

describe('allocate: exact arithmetic', () => {
  it('is exact for the largest safe total with weights 2 and 1', () => {
    // T = 2^53 - 1. Exact: 2T/3 = 6004799503160660.67, T/3 = 3002399751580330.33.
    // Two cents are left after flooring; 'a' has the larger remainder (2/3) and gets one.
    const T = Number.MAX_SAFE_INTEGER;
    expect(
      allocate(T, [
        { id: 'a', weight: 2 },
        { id: 'b', weight: 1 },
      ]),
    ).toEqual([
      { id: 'a', cents: 6004799503160661 },
      { id: 'b', cents: 3002399751580330 },
    ]);
  });

  it('is exact when a share is just below a whole cent', () => {
    // T = 2^53 - 1, weights T and 1. Exact: a = T - 1 + 1/(T+1), b = T/(T+1) < 1.
    // a keeps T - 1 and b gets the single leftover cent.
    const T = Number.MAX_SAFE_INTEGER;
    expect(
      allocate(T, [
        { id: 'a', weight: T },
        { id: 'b', weight: 1 },
      ]),
    ).toEqual([
      { id: 'a', cents: T - 1 },
      { id: 'b', cents: 1 },
    ]);
  });
});

describe('allocate: invalid input', () => {
  const two = [
    { id: 'a', weight: 1 },
    { id: 'b', weight: 1 },
  ];

  it.each([-1, 1.5, NaN, Infinity, -Infinity, 2 ** 53])(
    'throws RangeError for totalCents = %s',
    (total) => {
      expect(() => allocate(total, two)).toThrow(RangeError);
    },
  );

  it('throws RangeError for an empty list of shares', () => {
    expect(() => allocate(10, [])).toThrow(RangeError);
  });

  it.each([-1, NaN, Infinity])('throws RangeError for weight = %s', (weight) => {
    expect(() =>
      allocate(10, [
        { id: 'a', weight: 1 },
        { id: 'b', weight },
      ]),
    ).toThrow(RangeError);
  });

  it('throws RangeError when all weights are zero', () => {
    expect(() =>
      allocate(10, [
        { id: 'a', weight: 0 },
        { id: 'b', weight: 0 },
      ]),
    ).toThrow(RangeError);
  });

  it('gives a zero-weight party nothing and does not throw', () => {
    expect(
      allocate(10, [
        { id: 'a', weight: 0 },
        { id: 'b', weight: 1 },
      ]),
    ).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 10 },
    ]);
  });
});

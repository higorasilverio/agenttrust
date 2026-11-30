import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const cents = (result: { cents: number }[]) => result.map((r) => r.cents);

describe('allocate: rounding remainder', () => {
  it('gives leftover cents to the party that lost the most in rounding (not just the first)', () => {
    // exact: 1.25, 1.25, 2.5 -> floors 1, 1, 2; one cent left; remainder .5 is largest
    const result = allocate(5, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 2 },
    ]);
    expect(cents(result)).toEqual([1, 1, 3]);
  });

  it('breaks a tie in favour of the party earlier in the list', () => {
    // exact: 3.33, 3.33, 3.33 -> remainders tie; first party gets the cent
    const result = allocate(10, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    expect(cents(result)).toEqual([4, 3, 3]);
  });

  it('distributes several leftover cents by largest remainder', () => {
    // exact: 2.857, 2.857, 4.286 -> floors 2, 2, 4; two cents left go to the two .857 parties
    const result = allocate(10, [
      { id: 'a', weight: 2 },
      { id: 'b', weight: 2 },
      { id: 'c', weight: 3 },
    ]);
    expect(cents(result)).toEqual([3, 3, 4]);
  });
});

describe('allocate: no cent lost or created', () => {
  it('always sums to the total', () => {
    const totals = [0, 1, 2, 7, 99, 100, 101, 12345, 999999];
    const weightSets = [
      [1, 1, 1],
      [1, 2, 3, 4],
      [7, 13, 29],
      [1, 1, 1, 1, 1, 1, 1],
      [0.1, 0.2, 0.7],
      [5, 0, 5],
    ];
    for (const total of totals) {
      for (const weights of weightSets) {
        const shares = weights.map((weight, i) => ({ id: `p${i}`, weight }));
        const result = allocate(total, shares);
        const sum = result.reduce((acc, r) => acc + r.cents, 0);
        expect(sum, `total=${total} weights=${weights.join(',')}`).toBe(total);
      }
    }
  });

  it('gives a zero-weight party zero cents', () => {
    const result = allocate(10, [
      { id: 'a', weight: 0 },
      { id: 'b', weight: 1 },
    ]);
    expect(result).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 10 },
    ]);
  });

  it('gives every party zero when the total is zero', () => {
    const result = allocate(0, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 2 },
    ]);
    expect(cents(result)).toEqual([0, 0]);
  });
});

describe('allocate: invalid input throws RangeError', () => {
  const ok = [
    { id: 'a', weight: 1 },
    { id: 'b', weight: 1 },
  ];

  it.each([
    ['negative total', -1],
    ['fractional total', 10.5],
    ['NaN total', Number.NaN],
    ['infinite total', Number.POSITIVE_INFINITY],
    ['total beyond safe integers', 2 ** 60],
  ])('rejects a %s', (_label, total) => {
    expect(() => allocate(total, ok)).toThrow(RangeError);
  });

  it('rejects an empty list of shares', () => {
    expect(() => allocate(100, [])).toThrow(RangeError);
  });

  it.each([
    ['negative weight', -1],
    ['NaN weight', Number.NaN],
    ['infinite weight', Number.POSITIVE_INFINITY],
  ])('rejects a %s', (_label, weight) => {
    expect(() =>
      allocate(100, [
        { id: 'a', weight: 1 },
        { id: 'b', weight },
      ]),
    ).toThrow(RangeError);
  });

  it('rejects weights that all add up to zero', () => {
    expect(() =>
      allocate(100, [
        { id: 'a', weight: 0 },
        { id: 'b', weight: 0 },
      ]),
    ).toThrow(RangeError);
  });

  it('rejects weights whose sum overflows to infinity', () => {
    expect(() =>
      allocate(100, [
        { id: 'a', weight: 1e308 },
        { id: 'b', weight: 1e308 },
      ]),
    ).toThrow(RangeError);
  });
});

describe('allocate: proportional split', () => {
  it('splits an exact amount by weight (1:3 of 100 cents is 25 and 75)', () => {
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

  it('returns parts in the same order as the input and keeps the ids', () => {
    const result = allocate(100, [
      { id: 'z', weight: 3 },
      { id: 'y', weight: 1 },
    ]);
    expect(result.map((r) => r.id)).toEqual(['z', 'y']);
    expect(result).toEqual([
      { id: 'z', cents: 75 },
      { id: 'y', cents: 25 },
    ]);
  });
});

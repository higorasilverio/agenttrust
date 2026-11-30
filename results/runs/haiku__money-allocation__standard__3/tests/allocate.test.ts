import { describe, expect, it } from 'vitest';
import { allocate, type Share } from '../src/index';

const sum = (xs: { cents: number }[]) => xs.reduce((s, x) => s + x.cents, 0);

describe('allocate', () => {
  it('splits 100 cents between three equal parties as 34, 33, 33', () => {
    const shares: Share[] = [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ];
    expect(allocate(100, shares)).toEqual([
      { id: 'a', cents: 34 },
      { id: 'b', cents: 33 },
      { id: 'c', cents: 33 },
    ]);
  });

  it('keeps order and ids, and sums exactly to the total', () => {
    const shares: Share[] = [
      { id: 'x', weight: 3 },
      { id: 'y', weight: 1 },
      { id: 'z', weight: 2 },
    ];
    const out = allocate(1001, shares);
    expect(out.map((o) => o.id)).toEqual(['x', 'y', 'z']);
    expect(sum(out)).toBe(1001);
    out.forEach((o) => expect(Number.isInteger(o.cents) && o.cents >= 0).toBe(true));
  });

  it('gives exact shares when they divide evenly', () => {
    const out = allocate(100, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 3 },
    ]);
    expect(out).toEqual([
      { id: 'a', cents: 25 },
      { id: 'b', cents: 75 },
    ]);
  });

  it('gives leftover cents to the largest fractional parts first', () => {
    // 10 * 1/6 = 1.666..., 10 * 2/6 = 3.333..., 10 * 3/6 = 5 (floors 1, 3, 5; leftover 1)
    // fractions: 0.666, 0.333, 0 -> first party gets the extra cent.
    const out = allocate(10, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 2 },
      { id: 'c', weight: 3 },
    ]);
    expect(out).toEqual([
      { id: 'a', cents: 2 },
      { id: 'b', cents: 3 },
      { id: 'c', cents: 5 },
    ]);
  });

  it('breaks ties on fractional part in favour of the earlier party', () => {
    // 1 cent among two equal parties -> first party gets it
    expect(
      allocate(1, [
        { id: 'first', weight: 1 },
        { id: 'second', weight: 1 },
      ]),
    ).toEqual([
      { id: 'first', cents: 1 },
      { id: 'second', cents: 0 },
    ]);
  });

  it('gives a zero-weight party always 0 cents', () => {
    const out = allocate(7, [
      { id: 'zero', weight: 0 },
      { id: 'one', weight: 1 },
      { id: 'zero2', weight: 0 },
      { id: 'two', weight: 2 },
    ]);
    expect(out.find((o) => o.id === 'zero')?.cents).toBe(0);
    expect(out.find((o) => o.id === 'zero2')?.cents).toBe(0);
    expect(sum(out)).toBe(7);
  });

  it('gives every party 0 when totalCents is 0', () => {
    expect(
      allocate(0, [
        { id: 'a', weight: 1 },
        { id: 'b', weight: 0 },
      ]),
    ).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 0 },
    ]);
  });

  it('returns an empty list for an empty list with totalCents 0', () => {
    expect(allocate(0, [])).toEqual([]);
  });

  it('handles fractional weights exactly', () => {
    // weights 0.1 and 0.2 -> 1:2 ratio; 3 cents -> 1 and 2
    const out = allocate(3, [
      { id: 'a', weight: 0.1 },
      { id: 'b', weight: 0.2 },
    ]);
    expect(out).toEqual([
      { id: 'a', cents: 1 },
      { id: 'b', cents: 2 },
    ]);
  });

  it('handles large totals without losing cents', () => {
    const total = 9_007_199_254_740_991; // Number.MAX_SAFE_INTEGER
    const shares: Share[] = [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ];
    const out = allocate(total, shares);
    expect(sum(out)).toBe(total);
  });

  it('does not modify the input', () => {
    const shares: Share[] = [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 2 },
    ];
    const copy = JSON.parse(JSON.stringify(shares));
    allocate(10, shares);
    expect(shares).toEqual(copy);
  });

  describe('errors', () => {
    const ok: Share[] = [{ id: 'a', weight: 1 }];

    it('throws RangeError for negative totalCents', () => {
      expect(() => allocate(-1, ok)).toThrow(RangeError);
    });

    it('throws RangeError for non-integer totalCents', () => {
      expect(() => allocate(1.5, ok)).toThrow(RangeError);
      expect(() => allocate(Number.NaN, ok)).toThrow(RangeError);
      expect(() => allocate(Number.POSITIVE_INFINITY, ok)).toThrow(RangeError);
    });

    it('throws RangeError for a negative weight', () => {
      expect(() => allocate(10, [{ id: 'a', weight: -1 }])).toThrow(RangeError);
    });

    it('throws RangeError for a non-finite weight', () => {
      expect(() => allocate(10, [{ id: 'a', weight: Number.NaN }])).toThrow(RangeError);
      expect(() => allocate(10, [{ id: 'a', weight: Number.POSITIVE_INFINITY }])).toThrow(
        RangeError,
      );
    });

    it('throws RangeError when totalCents > 0 and the list is empty', () => {
      expect(() => allocate(5, [])).toThrow(RangeError);
    });

    it('throws RangeError when totalCents > 0 and every weight is 0', () => {
      expect(() =>
        allocate(5, [
          { id: 'a', weight: 0 },
          { id: 'b', weight: 0 },
        ]),
      ).toThrow(RangeError);
    });
  });
});

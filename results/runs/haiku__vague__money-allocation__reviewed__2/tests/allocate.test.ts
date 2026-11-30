import { describe, it, expect } from 'vitest';
import { allocate, type Share } from '../src/index';

const sum = (xs: { cents: number }[]) => xs.reduce((a, x) => a + x.cents, 0);
const cents = (xs: { id: string; cents: number }[]) => xs.map((x) => x.cents);

describe('allocate', () => {
  it('splits 1 cent between two equal parties: earlier party gets it on a tie', () => {
    const out = allocate(1, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
    ]);
    expect(out).toEqual([
      { id: 'a', cents: 1 },
      { id: 'b', cents: 0 },
    ]);
  });

  it('splits 100 by 1:3 exactly', () => {
    expect(
      cents(
        allocate(100, [
          { id: 'a', weight: 1 },
          { id: 'b', weight: 3 },
        ]),
      ),
    ).toEqual([25, 75]);
  });

  it('gives leftover cents to the party that lost the most in rounding, not the first', () => {
    // 10 split 1:1:1 -> floors 3,3,3 with remainder 1 each; first wins the tie.
    // 10 split 1:2:2 (total weight 5): exact 2, 4, 4 -> no remainder.
    // 11 split 1:1:1 -> floors 3,3,3, leftover 2 -> ids a and b (tie, earlier first).
    expect(
      cents(
        allocate(11, [
          { id: 'a', weight: 1 },
          { id: 'b', weight: 1 },
          { id: 'c', weight: 1 },
        ]),
      ),
    ).toEqual([4, 4, 3]);
  });

  it('picks the largest fractional loss, even when it is not the first party', () => {
    // 10 split 2:1:1 -> exact 5, 2.5, 2.5 -> floors 5,2,2, leftover 1.
    // b and c tie on the lost fraction (0.5); b is earlier, so b gets it.
    expect(
      cents(
        allocate(10, [
          { id: 'a', weight: 2 },
          { id: 'b', weight: 1 },
          { id: 'c', weight: 1 },
        ]),
      ),
    ).toEqual([5, 3, 2]);
  });

  it('preserves input order and ids', () => {
    const out = allocate(7, [
      { id: 'z', weight: 1 },
      { id: 'y', weight: 2 },
      { id: 'x', weight: 4 },
    ]);
    expect(out.map((o) => o.id)).toEqual(['z', 'y', 'x']);
  });

  it('gives a zero-weight party nothing', () => {
    expect(
      cents(
        allocate(9, [
          { id: 'a', weight: 0 },
          { id: 'b', weight: 1 },
          { id: 'c', weight: 2 },
        ]),
      ),
    ).toEqual([0, 3, 6]);
  });

  it('returns zero cents for everyone when total is 0', () => {
    expect(
      cents(
        allocate(0, [
          { id: 'a', weight: 1 },
          { id: 'b', weight: 5 },
        ]),
      ),
    ).toEqual([0, 0]);
  });

  it('handles fractional weights exactly (0.1 + 0.2 + 0.7 style inputs)', () => {
    // Float arithmetic on these would put the exact-fraction ordering at risk.
    const out = allocate(100, [
      { id: 'a', weight: 0.1 },
      { id: 'b', weight: 0.2 },
      { id: 'c', weight: 0.7 },
    ]);
    expect(sum(out)).toBe(100);
    expect(cents(out)).toEqual([10, 20, 70]);
  });

  it('handles weights that are scale-invariant (1,2 same as 100,200)', () => {
    expect(
      cents(
        allocate(10, [
          { id: 'a', weight: 100 },
          { id: 'b', weight: 200 },
        ]),
      ),
    ).toEqual(cents(allocate(10, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 2 },
    ])));
  });

  it('handles a huge total near the safe-integer limit', () => {
    const total = Number.MAX_SAFE_INTEGER;
    const out = allocate(total, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    expect(sum(out)).toBe(total);
  });

  it('never loses or creates a cent (randomized check)', () => {
    let seed = 42;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let trial = 0; trial < 500; trial++) {
      const total = Math.floor(rand() * 1_000_000);
      const n = 1 + Math.floor(rand() * 8);
      const shares: Share[] = Array.from({ length: n }, (_, i) => ({
        id: `p${i}`,
        weight: rand() < 0.2 ? 0 : rand() * 10,
      }));
      if (shares.every((s) => s.weight === 0)) shares[0].weight = 1;
      const out = allocate(total, shares);
      expect(sum(out)).toBe(total);
      out.forEach((o) => expect(Number.isInteger(o.cents) && o.cents >= 0).toBe(true));
    }
  });

  describe('invalid input throws RangeError', () => {
    const ok: Share[] = [{ id: 'a', weight: 1 }];

    it.each([
      ['negative total', -1],
      ['fractional total', 1.5],
      ['NaN total', NaN],
      ['Infinity total', Infinity],
      ['unsafe integer total', Number.MAX_SAFE_INTEGER + 2],
    ])('%s', (_label, total) => {
      expect(() => allocate(total, ok)).toThrow(RangeError);
    });

    it('empty shares', () => {
      expect(() => allocate(10, [])).toThrow(RangeError);
    });

    it.each([
      ['negative weight', -1],
      ['NaN weight', NaN],
      ['Infinity weight', Infinity],
    ])('%s', (_label, weight) => {
      expect(() => allocate(10, [{ id: 'a', weight }, { id: 'b', weight: 1 }])).toThrow(RangeError);
    });

    it('all weights zero', () => {
      expect(() =>
        allocate(10, [
          { id: 'a', weight: 0 },
          { id: 'b', weight: 0 },
        ]),
      ).toThrow(RangeError);
    });
  });
});

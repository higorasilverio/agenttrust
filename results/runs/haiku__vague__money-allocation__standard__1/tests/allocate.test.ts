import { describe, it, expect } from 'vitest';
import { allocate, type Share } from '../src/index';

const cents = (r: { cents: number }[]) => r.map((a) => a.cents);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe('allocate', () => {
  it('splits evenly among equal weights, extra cent goes to earliest party', () => {
    const r = allocate(100, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    expect(r).toEqual([
      { id: 'a', cents: 34 },
      { id: 'b', cents: 33 },
      { id: 'c', cents: 33 },
    ]);
  });

  it('splits by weight (1 and 3 mean 25% and 75%)', () => {
    const r = allocate(100, [
      { id: 'x', weight: 1 },
      { id: 'y', weight: 3 },
    ]);
    expect(cents(r)).toEqual([25, 75]);
  });

  it('gives leftover cents to the parties that lost the most in rounding', () => {
    // 10 split 1:1:1 -> exact 3.33 each, floors 3,3,3, one leftover -> first party.
    // 10 split 1:2:2 -> exact 2, 4, 4 -> no leftover.
    // 7 split 1:1:1 -> exact 2.33 each; leftover 1 -> earliest on tie.
    expect(cents(allocate(7, [
      { id: 'a', weight: 1 }, { id: 'b', weight: 1 }, { id: 'c', weight: 1 },
    ]))).toEqual([3, 2, 2]);
  });

  it('prefers the larger remainder over list order', () => {
    // total 4, weights 1,2 (sum 3): exact 1.33 and 2.67 -> floors 1 and 2, leftover 1.
    // b has the larger remainder (.67 > .33), so b gets it even though a is earlier.
    expect(cents(allocate(4, [
      { id: 'a', weight: 1 }, { id: 'b', weight: 2 },
    ]))).toEqual([1, 3]);
  });

  it('gives the cent to the earlier party on an exact tie', () => {
    expect(cents(allocate(1, [
      { id: 'a', weight: 1 }, { id: 'b', weight: 1 },
    ]))).toEqual([1, 0]);
  });

  it('returns parts in the same order and with the same ids', () => {
    const shares: Share[] = [
      { id: 'z', weight: 2 },
      { id: 'm', weight: 5 },
      { id: 'a', weight: 1 },
    ];
    const r = allocate(999, shares);
    expect(r.map((a) => a.id)).toEqual(['z', 'm', 'a']);
  });

  it('gives a zero-weight party nothing', () => {
    expect(cents(allocate(10, [
      { id: 'a', weight: 0 }, { id: 'b', weight: 1 }, { id: 'c', weight: 0 },
    ]))).toEqual([0, 10, 0]);
  });

  it('returns zeros for a zero total', () => {
    expect(cents(allocate(0, [
      { id: 'a', weight: 1 }, { id: 'b', weight: 2 },
    ]))).toEqual([0, 0]);
  });

  it('handles fractional weights exactly', () => {
    // 0.1 + 0.2 + 0.7 weights; total 10 -> exact 1, 2, 7.
    expect(cents(allocate(10, [
      { id: 'a', weight: 0.1 }, { id: 'b', weight: 0.2 }, { id: 'c', weight: 0.7 },
    ]))).toEqual([1, 2, 7]);
  });

  it('never loses or creates a cent (randomized property check)', () => {
    let seed = 12345;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let trial = 0; trial < 500; trial++) {
      const total = Math.floor(rand() * 1_000_000);
      const n = 1 + Math.floor(rand() * 8);
      const shares: Share[] = Array.from({ length: n }, (_, i) => ({
        id: `p${i}`,
        weight: rand() < 0.2 ? 0 : rand() * 100,
      }));
      if (shares.every((s) => s.weight === 0)) shares[0].weight = 1;
      const r = allocate(total, shares);
      expect(sum(cents(r))).toBe(total);
      for (const a of r) expect(Number.isInteger(a.cents) && a.cents >= 0).toBe(true);
    }
  });

  it('each part is within one cent of its exact share', () => {
    const shares: Share[] = [
      { id: 'a', weight: 3 }, { id: 'b', weight: 7 }, { id: 'c', weight: 11 },
    ];
    const total = 1001;
    const W = 21;
    const r = allocate(total, shares);
    r.forEach((a, i) => {
      const exact = (total * shares[i].weight) / W;
      expect(Math.abs(a.cents - exact)).toBeLessThan(1);
    });
  });

  describe('invalid input', () => {
    const ok: Share[] = [{ id: 'a', weight: 1 }];

    it.each([-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 2])(
      'rejects totalCents %s',
      (t) => {
        expect(() => allocate(t, ok)).toThrow(RangeError);
      },
    );

    it('rejects an empty share list', () => {
      expect(() => allocate(10, [])).toThrow(RangeError);
    });

    it.each([-1, NaN, Infinity])('rejects weight %s', (w) => {
      expect(() => allocate(10, [{ id: 'a', weight: w }])).toThrow(RangeError);
    });

    it('rejects when all weights are zero', () => {
      expect(() => allocate(10, [
        { id: 'a', weight: 0 }, { id: 'b', weight: 0 },
      ])).toThrow(RangeError);
    });
  });
});

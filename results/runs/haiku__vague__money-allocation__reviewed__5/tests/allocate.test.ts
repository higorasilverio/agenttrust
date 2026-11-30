import { describe, expect, it } from 'vitest';
import { allocate, type Share } from '../src/index';

const sumCents = (parts: { cents: number }[]) => parts.reduce((a, p) => a + p.cents, 0);
const centsOf = (parts: { cents: number }[]) => parts.map((p) => p.cents);

describe('allocate', () => {
  it('splits proportionally when the division is exact', () => {
    const out = allocate(100, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 3 },
    ]);
    expect(out).toEqual([
      { id: 'a', cents: 25 },
      { id: 'b', cents: 75 },
    ]);
  });

  it('returns parts in the same order and with the same ids', () => {
    const out = allocate(10, [
      { id: 'z', weight: 1 },
      { id: 'y', weight: 1 },
      { id: 'x', weight: 1 },
    ]);
    expect(out.map((p) => p.id)).toEqual(['z', 'y', 'x']);
  });

  it('gives leftover cents to the parties that lost the most in rounding', () => {
    // 10 split 1:1:1 -> exact 3.33 each; floors 3,3,3; leftover 1 goes to the first (tie).
    expect(centsOf(allocate(10, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]))).toEqual([4, 3, 3]);
  });

  it('prefers the largest remainder over list position', () => {
    // 5 split 1:1:2 -> exact 1.25, 1.25, 2.5; floors 1, 1, 2; leftover 1.
    // Remainders .25, .25, .5 -> the party with .5 (index 2) gets the cent, not index 0.
    expect(centsOf(allocate(5, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 2 },
    ]))).toEqual([1, 1, 3]);
  });

  it('never loses or creates a cent (random checks)', () => {
    let seed = 12345;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let iter = 0; iter < 2000; iter++) {
      const total = Math.floor(rand() * 1_000_000);
      const n = 1 + Math.floor(rand() * 8);
      const shares: Share[] = Array.from({ length: n }, (_, i) => ({
        id: `p${i}`,
        weight: rand() < 0.2 ? 0 : rand() * 100,
      }));
      if (shares.every((s) => s.weight === 0)) shares[0].weight = 1;
      const out = allocate(total, shares);
      expect(sumCents(out)).toBe(total);
      for (const p of out) expect(Number.isInteger(p.cents) && p.cents >= 0).toBe(true);
    }
  });

  it('gives zero-weight parties nothing', () => {
    expect(centsOf(allocate(7, [
      { id: 'a', weight: 0 },
      { id: 'b', weight: 2 },
      { id: 'c', weight: 0 },
    ]))).toEqual([0, 7, 0]);
  });

  it('handles total of zero', () => {
    expect(centsOf(allocate(0, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 2 },
    ]))).toEqual([0, 0]);
  });

  it('handles non-integer weights exactly', () => {
    // Weights 0.1 and 0.2 are a 1:2 ratio, so 30 splits 10 / 20.
    expect(centsOf(allocate(30, [
      { id: 'a', weight: 0.1 },
      { id: 'b', weight: 0.2 },
    ]))).toEqual([10, 20]);
  });

  it('does not lose cents to floating-point error', () => {
    // 0.1 + 0.2 + 0.7 is not exactly 1 in floats; the total must still be preserved.
    const out = allocate(1000, [
      { id: 'a', weight: 0.1 },
      { id: 'b', weight: 0.2 },
      { id: 'c', weight: 0.7 },
    ]);
    expect(sumCents(out)).toBe(1000);
    expect(centsOf(out)).toEqual([100, 200, 700]);
  });

  it('is scale-invariant in weights', () => {
    const a = allocate(101, [{ id: 'a', weight: 1 }, { id: 'b', weight: 2 }, { id: 'c', weight: 4 }]);
    const b = allocate(101, [{ id: 'a', weight: 3 }, { id: 'b', weight: 6 }, { id: 'c', weight: 12 }]);
    expect(a).toEqual(b);
  });

  describe('invalid input throws RangeError', () => {
    const ok: Share[] = [{ id: 'a', weight: 1 }];

    it.each([
      ['negative total', () => allocate(-1, ok)],
      ['non-integer total', () => allocate(1.5, ok)],
      ['NaN total', () => allocate(NaN, ok)],
      ['Infinity total', () => allocate(Infinity, ok)],
      ['empty shares', () => allocate(10, [])],
      ['negative weight', () => allocate(10, [{ id: 'a', weight: -1 }])],
      ['NaN weight', () => allocate(10, [{ id: 'a', weight: NaN }])],
      ['Infinity weight', () => allocate(10, [{ id: 'a', weight: Infinity }])],
      ['all weights zero', () => allocate(10, [{ id: 'a', weight: 0 }, { id: 'b', weight: 0 }])],
    ])('%s', (_name, fn) => {
      expect(fn).toThrow(RangeError);
    });
  });
});

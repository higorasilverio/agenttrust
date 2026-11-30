import { describe, expect, it } from 'vitest';
import { allocate, type Share } from '../src/index';

const sum = (xs: { cents: number }[]) => xs.reduce((a, x) => a + x.cents, 0);

describe('allocate', () => {
  it('splits evenly when divisible', () => {
    expect(allocate(300, [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }, { id: 'c', weight: 1 }])).toEqual([
      { id: 'a', cents: 100 },
      { id: 'b', cents: 100 },
      { id: 'c', cents: 100 },
    ]);
  });

  it('gives the leftover cent to the earliest party on a tie', () => {
    // 100 / 3 = 33.33 each -> floors 33,33,33, one leftover cent -> first party
    expect(allocate(100, [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }, { id: 'c', weight: 1 }])).toEqual([
      { id: 'a', cents: 34 },
      { id: 'b', cents: 33 },
      { id: 'c', cents: 33 },
    ]);
  });

  it('respects weights 1 and 3', () => {
    expect(allocate(1001, [{ id: 'a', weight: 1 }, { id: 'b', weight: 3 }])).toEqual([
      { id: 'a', cents: 250 },
      { id: 'b', cents: 751 },
    ]);
  });

  it('gives the cent to the party that lost the most, not the first in list', () => {
    // 10 split 1:1:2 -> exact 2.5, 2.5, 5 -> floors 2,2,5, leftover 1 -> remainders .5,.5,0 -> a wins
    expect(allocate(10, [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }, { id: 'c', weight: 2 }])).toEqual([
      { id: 'a', cents: 3 },
      { id: 'b', cents: 2 },
      { id: 'c', cents: 5 },
    ]);
    // 10 split 2:1:1 -> exact 5, 2.5, 2.5 -> floors 5,2,2, leftover 1 -> remainders 0,.5,.5 -> b wins (earlier of tie)
    expect(allocate(10, [{ id: 'a', weight: 2 }, { id: 'b', weight: 1 }, { id: 'c', weight: 1 }])).toEqual([
      { id: 'a', cents: 5 },
      { id: 'b', cents: 3 },
      { id: 'c', cents: 2 },
    ]);
  });

  it('preserves input order and ids', () => {
    const out = allocate(7, [{ id: 'z', weight: 1 }, { id: 'a', weight: 2 }]);
    expect(out.map((r) => r.id)).toEqual(['z', 'a']);
  });

  it('handles zero total and zero-weight parties', () => {
    expect(allocate(0, [{ id: 'a', weight: 1 }, { id: 'b', weight: 2 }])).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 0 },
    ]);
    expect(allocate(5, [{ id: 'a', weight: 0 }, { id: 'b', weight: 1 }])).toEqual([
      { id: 'a', cents: 0 },
      { id: 'b', cents: 5 },
    ]);
  });

  it('handles fractional weights exactly', () => {
    const out = allocate(1000, [{ id: 'a', weight: 0.1 }, { id: 'b', weight: 0.2 }, { id: 'c', weight: 0.7 }]);
    expect(sum(out)).toBe(1000);
    expect(out.map((r) => r.cents)).toEqual([100, 200, 700]);
  });

  it('never loses or creates cents (property check)', () => {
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
        weight: rand() < 0.1 ? 0 : rand() * 100,
      }));
      if (shares.every((s) => s.weight === 0)) shares[0].weight = 1;
      const out = allocate(total, shares);
      expect(sum(out)).toBe(total);
      out.forEach((r, i) => {
        expect(r.id).toBe(shares[i].id);
        expect(Number.isInteger(r.cents) && r.cents >= 0).toBe(true);
      });
    }
  });

  it('throws RangeError on invalid input', () => {
    const ok: Share[] = [{ id: 'a', weight: 1 }];
    expect(() => allocate(-1, ok)).toThrow(RangeError);
    expect(() => allocate(1.5, ok)).toThrow(RangeError);
    expect(() => allocate(NaN, ok)).toThrow(RangeError);
    expect(() => allocate(10, [])).toThrow(RangeError);
    expect(() => allocate(10, [{ id: 'a', weight: -1 }])).toThrow(RangeError);
    expect(() => allocate(10, [{ id: 'a', weight: NaN }])).toThrow(RangeError);
    expect(() => allocate(10, [{ id: 'a', weight: Infinity }])).toThrow(RangeError);
    expect(() => allocate(10, [{ id: 'a', weight: 0 }])).toThrow(RangeError);
  });
});

import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

const S = (...w: number[]) => w.map((weight, i) => ({ id: 'p' + i, weight }));
const cents = (t: number, w: number[]) => allocate(t, S(...w)).map((a) => a.cents);

describe('basic', () => {
  it('splits by weight, keeps order and ids', () => {
    expect(allocate(100, [{ id: 'a', weight: 1 }, { id: 'b', weight: 3 }])).toEqual([
      { id: 'a', cents: 25 },
      { id: 'b', cents: 75 },
    ]);
  });
  it('total 0 gives all zeros', () => {
    expect(cents(0, [1, 2])).toEqual([0, 0]);
  });
  it('single party gets everything', () => {
    expect(cents(7, [5])).toEqual([7]);
  });
  it('does not mutate input', () => {
    const s = S(1, 1, 1);
    const copy = JSON.parse(JSON.stringify(s));
    allocate(100, s);
    expect(s).toEqual(copy);
  });
});

describe('remainder rules', () => {
  it('tie: earlier party gets the cent', () => {
    expect(cents(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(cents(2, [1, 1, 1])).toEqual([1, 1, 0]);
  });
  it('largest loss first, not list order', () => {
    // exact: 0.3, 0.7 -> floors 0,0 ; one cent to the larger loss (second)
    expect(cents(1, [3, 7])).toEqual([0, 1]);
    // exact 3.33, 3.33, 3.34 -> 3,3,3 ; 1 left to the third
    expect(cents(10, [1, 1, 1.0001])).toEqual([3, 3, 4]);
  });
  it('multiple leftover cents go to the biggest losses', () => {
    // exact: 1.2, 1.5, 1.3 ... total 4 weights 12,15,13 /40 *4 -> 1.2,1.5,1.3 =>floors 1,1,1 left 1 -> second
    expect(cents(4, [12, 15, 13])).toEqual([1, 2, 1]);
    // exact 0.9*... weights 1,2,3,4 total 3 -> .3,.6,.9,1.2 -> 0,0,0,1 left 2 -> third, second
    expect(cents(3, [1, 2, 3, 4])).toEqual([0, 1, 1, 1]);
  });
  it('zero-weight party gets nothing, even with leftovers', () => {
    expect(cents(1, [0, 1, 1])).toEqual([0, 1, 0]);
    expect(cents(5, [1, 0, 1])).toEqual([3, 0, 2]);
    expect(cents(10, [0, 0, 1])).toEqual([0, 0, 10]);
  });
  it('exact ties despite decimal weights favour earlier party', () => {
    expect(cents(1, [0.1, 0.1, 0.1])).toEqual([1, 0, 0]);
    expect(cents(1, [0.1, 0.2, 0.3, 0.2, 0.2].map((x) => x))).toEqual([0, 0, 1, 0, 0]);
    expect(cents(2, [0.7, 0.7, 0.7])).toEqual([1, 1, 0]);
    expect(cents(1, [0.3, 0.3, 0.3, 0.3])).toEqual([1, 0, 0, 0]);
  });
  it('scale invariance: scaling weights does not change result', () => {
    const base = [1, 1, 1, 1, 1, 1, 1];
    for (const k of [0.1, 0.3, 3, 7, 1e-9, 1e9]) {
      expect(cents(100, base.map((x) => x * k))).toEqual(cents(100, base));
    }
  });
});

describe('conservation', () => {
  it('sum equals total for many random inputs', () => {
    let seed = 12345;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let i = 0; i < 3000; i++) {
      const n = 1 + Math.floor(rnd() * 12);
      const w = Array.from({ length: n }, () => (rnd() < 0.15 ? 0 : rnd() * 10));
      if (w.every((x) => x === 0)) w[0] = 1;
      const total = Math.floor(rnd() * 100000);
      const r = cents(total, w);
      expect(r.reduce((a, b) => a + b, 0)).toBe(total);
      r.forEach((c, j) => {
        expect(Number.isInteger(c)).toBe(true);
        expect(c).toBeGreaterThanOrEqual(0);
        if (w[j] === 0) expect(c).toBe(0);
      });
    }
  });
  it('each part is within 1 cent of the exact share', () => {
    const w = [3, 5, 7, 11, 13];
    const r = cents(1001, w);
    const sum = w.reduce((a, b) => a + b);
    r.forEach((c, i) => expect(Math.abs(c - (1001 * w[i]) / sum)).toBeLessThan(1));
  });
  it('large totals stay exact', () => {
    const t = Number.MAX_SAFE_INTEGER;
    const r = cents(t, [1, 1]);
    expect(r).toEqual([4503599627370496, 4503599627370495]);
    const r3 = cents(t, [1, 1, 1]);
    expect(r3.reduce((a, b) => a + b, 0)).toBe(t);
    expect(r3).toEqual([3002399751580331, 3002399751580330, 3002399751580330]);
  });
  it('large total, uneven weights: floor is correct', () => {
    // 2^52 * 3 / 4 exact
    const t = 2 ** 52;
    expect(cents(t, [1, 3])).toEqual([t / 4, (t * 3) / 4]);
    const t2 = 9007199254740881; // large, not divisible
    const r = cents(t2, [1, 2, 3]);
    expect(r.reduce((a, b) => a + b, 0)).toBe(t2);
  });
  it('many parties with huge weights', () => {
    const r = cents(1000, [1e300, 1e300, 1e300]);
    expect(r).toEqual([334, 333, 333]);
  });
  it('weights whose sum overflows to Infinity are still valid input (or RangeError), never wrong', () => {
    let r: number[] | undefined;
    try {
      r = cents(10, [1.7e308, 1.7e308]);
    } catch (e) {
      expect(e).toBeInstanceOf(RangeError);
      return;
    }
    expect(r).toEqual([5, 5]);
  });
  it('tiny weights (subnormal) work', () => {
    expect(cents(10, [5e-324, 5e-324])).toEqual([5, 5]);
  });
});

describe('invalid input throws RangeError', () => {
  const bad = (t: any, s: any) => expect(() => allocate(t, s)).toThrow(RangeError);
  it('bad totals', () => {
    for (const t of [-1, 1.5, NaN, Infinity, -Infinity, 2 ** 53, '10' as any, null, undefined]) bad(t, S(1));
  });
  it('-0 total is accepted as 0', () => {
    expect(cents(-0, [1])).toEqual([0]);
  });
  it('empty or non-array shares', () => {
    bad(10, []);
    bad(10, null);
    bad(10, undefined);
    bad(10, 'ab');
  });
  it('bad weights', () => {
    for (const w of [-1, NaN, Infinity, -Infinity, '1' as any, null, undefined]) bad(10, [{ id: 'a', weight: w }, { id: 'b', weight: 1 }]);
  });
  it('all weights zero', () => bad(10, S(0, 0)));
  it('all zero weights throw even when total is 0', () => bad(0, S(0)));
  it('null entry in shares', () => bad(10, [null, { id: 'a', weight: 1 }]));
  it('sparse array', () => bad(10, [, { id: 'a', weight: 1 }] as any));
});

describe('reference comparison (integer weights, BigInt exact)', () => {
  function ref(total: number, w: number[]): number[] {
    const T = BigInt(total), W = w.map(BigInt), sum = W.reduce((a, b) => a + b, 0n);
    const fl = W.map((x) => (T * x) / sum);
    const rem = W.map((x) => (T * x) % sum);
    let left = Number(T - fl.reduce((a, b) => a + b, 0n));
    const ord = w.map((x, i) => i).filter((i) => w[i] > 0).sort((a, b) => (rem[a] === rem[b] ? a - b : rem[a] > rem[b] ? -1 : 1));
    const out = fl.map(Number);
    for (const i of ord) { if (left-- <= 0) break; out[i]++; }
    return out;
  }
  it('matches exact arithmetic, including large totals', () => {
    let seed = 99;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let i = 0; i < 3000; i++) {
      const n = 1 + Math.floor(rnd() * 8);
      const w = Array.from({ length: n }, () => Math.floor(rnd() * 20));
      if (w.every((x) => x === 0)) w[0] = 1;
      const total = i % 2 ? Math.floor(rnd() * 1e6) : Math.floor(rnd() * Number.MAX_SAFE_INTEGER);
      expect(cents(total, w), JSON.stringify({ total, w })).toEqual(ref(total, w));
    }
  });
});

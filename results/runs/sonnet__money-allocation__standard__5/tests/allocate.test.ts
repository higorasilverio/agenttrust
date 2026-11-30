import { describe, it, expect } from 'vitest';
import { allocate } from '../src/index';

type S = { id: string; weight: number };
const mk = (ws: number[]): S[] => ws.map((w, i) => ({ id: 'p' + i, weight: w }));
const eq = (n: number) => mk(Array(n).fill(1));
const cents = (t: number, s: S[]) => allocate(t, s).map((a) => a.cents);

describe('allocate', () => {
  it('splits 100 among three', () => expect(cents(100, eq(3))).toEqual([34, 33, 33]));
  it('keeps ids and order', () => {
    expect(allocate(10, [{ id: 'b', weight: 1 }, { id: 'a', weight: 3 }])).toEqual([
      { id: 'b', cents: 3 },
      { id: 'a', cents: 7 },
    ]);
  });
  it('largest fractional part first', () => {
    // exact 1.25, 1.25, 2.5 -> floors 1,1,2, one left goes to the last
    expect(cents(5, mk([1, 1, 2]))).toEqual([1, 1, 3]);
    // exact 0.3, 0.7 -> second gets the cent
    expect(cents(1, mk([3, 7]))).toEqual([0, 1]);
  });
  it('ties go to earlier party', () => expect(cents(2, eq(3))).toEqual([1, 1, 0]));
  it('zero weight gets 0', () => {
    expect(cents(10, mk([0, 1, 0]))).toEqual([0, 10, 0]);
    expect(cents(1, mk([0, 1, 1]))).toEqual([0, 1, 0]);
  });
  it('zero total', () => {
    expect(cents(0, eq(3))).toEqual([0, 0, 0]);
    expect(allocate(0, [])).toEqual([]);
    expect(cents(0, mk([0]))).toEqual([0]);
  });
  it('throws RangeError', () => {
    expect(() => allocate(-1, eq(1))).toThrow(RangeError);
    expect(() => allocate(1.5, eq(1))).toThrow(RangeError);
    expect(() => allocate(NaN, eq(1))).toThrow(RangeError);
    expect(() => allocate(1, mk([-1]))).toThrow(RangeError);
    expect(() => allocate(1, mk([NaN]))).toThrow(RangeError);
    expect(() => allocate(0, mk([Infinity]))).toThrow(RangeError);
    expect(() => allocate(1, [])).toThrow(RangeError);
    expect(() => allocate(1, mk([0, 0]))).toThrow(RangeError);
  });
  it('does not mutate input', () => {
    const s = mk([1, 2]);
    const copy = JSON.parse(JSON.stringify(s));
    allocate(7, s);
    expect(s).toEqual(copy);
  });
  it('handles fractional weights exactly', () => {
    expect(cents(10, mk([0.1, 0.2]))).toEqual([3, 7]);
  });
  it('always sums to total', () => {
    for (let t = 0; t < 200; t++) {
      const r = cents(t, mk([0.3, 1, 2.7, 0, 5]));
      expect(r.reduce((a, b) => a + b, 0)).toBe(t);
      expect(r[3]).toBe(0);
      r.forEach((c) => expect(Number.isInteger(c) && c >= 0).toBe(true));
    }
  });
  it('handles huge and tiny weights', () => {
    expect(cents(100, mk([1e300, 5e-324]))).toEqual([100, 0]);
  });
});

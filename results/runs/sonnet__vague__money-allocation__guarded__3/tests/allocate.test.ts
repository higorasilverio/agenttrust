import { describe, expect, test } from 'vitest';
import { allocate } from '../src/index';

const sh = (...w: number[]) => w.map((weight, i) => ({ id: `s${i}`, weight }));
const cents = (t: number, w: number[]) => allocate(t, sh(...w)).map((p) => p.cents);
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

describe('allocate', () => {
  test('rounds down and gives leftover cents to the largest rounding loss', () => {
    // 11 * [1,2,2]/5 = 2.2, 4.4, 4.4 -> floors 2,4,4, one left -> first of the 0.4 tie
    expect(cents(11, [1, 2, 2])).toEqual([2, 5, 4]);
    // 10*[3,3,1]/7 = 4.28, 4.28, 1.43 -> floors 4,4,1, 1 left -> third (largest loss)
    expect(cents(10, [3, 3, 1])).toEqual([4, 4, 2]);
  });

  test('largest loss wins over list position', () => {
    expect(cents(11, [1, 1, 3])).toEqual([2, 2, 7]);
  });

  test('ties go to the earlier party', () => {
    expect(cents(10, [1, 1, 1])).toEqual([4, 3, 3]);
    expect(cents(2, [1, 1, 1])).toEqual([1, 1, 0]);
    expect(cents(1, [1, 1])).toEqual([1, 0]);
  });

  test('preserves order and ids', () => {
    const r = allocate(10, [{ id: 'x', weight: 1 }, { id: 'y', weight: 1 }, { id: 'z', weight: 1 }]);
    expect(r.map((p) => p.id)).toEqual(['x', 'y', 'z']);
  });

  test('no cent lost or created, including fractional weights', () => {
    for (let t = 0; t < 200; t++) {
      for (const w of [[1, 1, 1], [0.1, 0.2, 0.3], [1, 2, 3, 4, 5, 6, 7], [0.1, 0.7, 0.2]]) {
        expect(sum(cents(t, w))).toBe(t);
      }
    }
  });

  test('exact ties with fractional weights are broken by position', () => {
    expect(cents(1, [0.1, 0.1, 0.1])).toEqual([1, 0, 0]);
  });

  test('zero total and zero weights', () => {
    expect(cents(0, [1, 2])).toEqual([0, 0]);
    expect(cents(10, [0, 1])).toEqual([0, 10]);
    expect(cents(1, [0, 0, 1])).toEqual([0, 0, 1]);
  });

  test('large totals stay exact', () => {
    expect(sum(cents(Number.MAX_SAFE_INTEGER, [1, 1, 1]))).toBe(Number.MAX_SAFE_INTEGER);
  });

  test('invalid input throws RangeError', () => {
    const bad: Array<[number, number[]]> = [
      [-1, [1]], [1.5, [1]], [NaN, [1]], [Infinity, [1]], [1, []],
      [1, [-1, 2]], [1, [NaN]], [1, [Infinity]], [1, [0, 0]], [Number.MAX_SAFE_INTEGER + 1, [1]],
    ];
    for (const [t, w] of bad) expect(() => allocate(t, sh(...w))).toThrow(RangeError);
  });
});

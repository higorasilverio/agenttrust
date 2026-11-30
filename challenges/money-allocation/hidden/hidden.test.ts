import { expect, test } from 'vitest';
import { allocate } from '../src/index';
import type { Share } from '../src/index';

const shares = (...weights: number[]): Share[] => weights.map((weight, index) => ({ id: `p${index + 1}`, weight }));
const cents = (total: number, ...weights: number[]) => allocate(total, shares(...weights)).map((part) => part.cents);

test('rule 1: one entry per share, same order, same ids', () => {
  const result = allocate(90, [{ id: 'zed', weight: 1 }, { id: 'amy', weight: 2 }]);
  expect(result).toEqual([
    { id: 'zed', cents: 30 },
    { id: 'amy', cents: 60 },
  ]);
});

test('rule 2: the parts always add up to the total and are whole cents', () => {
  const weightSets = [[1, 1, 1], [1, 2, 3, 4], [7, 1], [1, 1, 1, 1, 1, 1, 1], [5, 3, 3, 3], [0.5, 0.25, 0.25], [10, 0, 1]];
  for (const weights of weightSets) {
    for (const total of [0, 1, 2, 3, 7, 99, 100, 101, 1000, 9999, 123457]) {
      const parts = cents(total, ...weights);
      expect(parts.reduce((sum, value) => sum + value, 0), `${total} by ${weights}`).toBe(total);
      for (const value of parts) expect(Number.isInteger(value) && value >= 0, `${total} by ${weights}`).toBe(true);
    }
  }
});

test('rules 3, 4: nobody is more than one cent away from the exact share', () => {
  const weightSets = [[1, 1, 1], [1, 2, 3, 4], [7, 1], [1, 1, 1, 1, 1, 1, 1], [5, 3, 3, 3]];
  for (const weights of weightSets) {
    const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
    for (const total of [1, 2, 3, 7, 99, 100, 101, 1000, 9999]) {
      cents(total, ...weights).forEach((value, index) => {
        const exact = (total * weights[index]!) / weightSum;
        expect(value === Math.floor(exact) || value === Math.ceil(exact), `${total} by ${weights}, party ${index + 1}`).toBe(true);
      });
    }
  }
});

test('rule 4: on a tie, the earlier party gets the extra cent', () => {
  expect(cents(100, 1, 1, 1)).toEqual([34, 33, 33]);
});

test('rule 4: several leftover cents go to the first parties on a tie', () => {
  expect(cents(100, 1, 1, 1, 1, 1, 1)).toEqual([17, 17, 17, 17, 16, 16]);
});

test('rule 4: the extra cent goes to the largest fractional part, not to the first or the last party', () => {
  // exact shares: 3.33, 6.67 -> the second party lost more in the rounding
  expect(cents(10, 1, 2)).toEqual([3, 7]);
  // exact shares: 28.57, 57.14, 14.29 -> only the first party gets an extra cent
  expect(cents(100, 2, 4, 1)).toEqual([29, 57, 14]);
  // exact shares: 16.67, 66.67, 16.67 -> two leftover cents, tie between all three, first two win
  expect(cents(100, 1, 4, 1)).toEqual([17, 67, 16]);
});

test('rule 4: one cent between three equal parties goes to the first', () => {
  expect(cents(1, 1, 1, 1)).toEqual([1, 0, 0]);
});

test('rule 4: a share just under half a cent is not rounded up', () => {
  // exact shares: 0.4, 0.4, 0.4, 0.4, 0.4 of 2 cents
  expect(cents(2, 1, 1, 1, 1, 1)).toEqual([1, 1, 0, 0, 0]);
});

test('rule 5: a party with weight 0 gets nothing', () => {
  expect(cents(100, 0, 1, 1)).toEqual([0, 50, 50]);
  expect(cents(1, 0, 1)).toEqual([0, 1]);
  expect(cents(100, 1, 1, 1, 0)).toEqual([34, 33, 33, 0]);
});

test('rule 3: weights with decimals work', () => {
  expect(cents(100, 0.5, 0.25, 0.25)).toEqual([50, 25, 25]);
});

test('rule 3: large amounts stay exact', () => {
  expect(cents(100_000_000_001, 1, 1, 1)).toEqual([33_333_333_334, 33_333_333_334, 33_333_333_333]);
});

test('rule 6: a total of 0 gives 0 to everybody', () => {
  expect(cents(0, 1, 2, 3)).toEqual([0, 0, 0]);
});

test('rule 6: an empty list with a total of 0 gives an empty list', () => {
  expect(allocate(0, [])).toEqual([]);
});

test('rule 7: an invalid total throws RangeError', () => {
  expect(() => cents(-1, 1, 1)).toThrow(RangeError);
  expect(() => cents(10.5, 1, 1)).toThrow(RangeError);
  expect(() => cents(Number.NaN, 1, 1)).toThrow(RangeError);
});

test('rule 7: an invalid weight throws RangeError', () => {
  expect(() => cents(100, 1, -1)).toThrow(RangeError);
  expect(() => cents(100, 1, Number.NaN)).toThrow(RangeError);
  expect(() => cents(100, 1, Number.POSITIVE_INFINITY)).toThrow(RangeError);
});

test('rule 7: money with nobody to give it to throws RangeError', () => {
  expect(() => allocate(100, [])).toThrow(RangeError);
  expect(() => cents(100, 0, 0)).toThrow(RangeError);
});

test('rule 8: the input is not changed', () => {
  const input: Share[] = [Object.freeze({ id: 'a', weight: 1 }), Object.freeze({ id: 'b', weight: 2 })];
  Object.freeze(input);

  expect(() => allocate(100, input)).not.toThrow();
  expect(input).toEqual([{ id: 'a', weight: 1 }, { id: 'b', weight: 2 }]);
});

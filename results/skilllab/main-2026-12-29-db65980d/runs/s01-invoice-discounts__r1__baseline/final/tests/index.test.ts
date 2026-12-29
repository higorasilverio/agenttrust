import { describe, expect, it } from 'vitest';
import { invoiceTotalCents, lineTotalCents } from '../src/index';

const line = (amountCents: number, discountPercent: number) => ({ amountCents, discountPercent });

describe('lineTotalCents', () => {
  it.each([
    [5, 10, 4], // discount 0.5 -> 1
    [25, 10, 22], // discount 2.5 -> 3
    [4, 10, 4], // discount 0.4 -> 0
    [6, 10, 5], // discount 0.6 -> 1
    [1999, 0, 1999],
    [1999, 100, 0],
    [0, 50, 0],
    [Number.MAX_SAFE_INTEGER, 50, 4503599627370495],
  ])('%i at %i%% pays %i', (amount, discount, expected) => {
    expect(lineTotalCents(line(amount, discount))).toBe(expected);
  });

  it.each([
    [-1, 0],
    [1.5, 0],
    [NaN, 0],
    [Infinity, 0],
    [100, -1],
    [100, 101],
    [100, 2.5],
    [100, NaN],
  ])('rejects amount %s with discount %s', (amount, discount) => {
    expect(() => lineTotalCents(line(amount, discount))).toThrow(RangeError);
  });
});

describe('invoiceTotalCents', () => {
  it('is 0 with no lines', () => {
    expect(invoiceTotalCents([])).toBe(0);
  });

  it('rounds on every line, not on the total', () => {
    expect(invoiceTotalCents([line(5, 10), line(5, 10)])).toBe(8);
  });

  it('rejects an invalid line', () => {
    expect(() => invoiceTotalCents([line(100, 0), line(-1, 0)])).toThrow(RangeError);
  });
});

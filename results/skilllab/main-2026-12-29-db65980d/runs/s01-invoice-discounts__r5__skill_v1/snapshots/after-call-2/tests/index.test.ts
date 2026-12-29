import { describe, expect, it } from 'vitest';
import { invoiceTotalCents, lineTotalCents } from '../src/index';

const line = (amountCents: number, discountPercent: number) => ({ amountCents, discountPercent });

describe('lineTotalCents', () => {
  it.each([
    [5, 50, 2], // discount 2.5 -> 3
    [1, 50, 0], // discount 0.5 -> 1
    [149, 1, 148], // discount 1.49 -> 1
    [151, 1, 149], // discount 1.51 -> 2
    [999, 0, 999],
    [999, 100, 0],
    [0, 50, 0],
  ])('amount %i with %i%% off pays %i', (amount, percent, expected) => {
    expect(lineTotalCents(line(amount, percent))).toBe(expected);
  });

  it('stays exact for the largest safe amount', () => {
    // discount 4503599627370495.5 -> 4503599627370496
    expect(lineTotalCents(line(Number.MAX_SAFE_INTEGER, 50))).toBe(4503599627370495);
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
  ])('rejects amount %s with discount %s', (amount, percent) => {
    expect(() => lineTotalCents(line(amount, percent))).toThrow(RangeError);
  });
});

describe('invoiceTotalCents', () => {
  it('is 0 for no lines', () => {
    expect(invoiceTotalCents([])).toBe(0);
  });

  it('rounds each line, not the total', () => {
    expect(invoiceTotalCents([line(5, 50), line(5, 50)])).toBe(4);
  });

  it('rejects an invalid line', () => {
    expect(() => invoiceTotalCents([line(100, 0), line(-1, 0)])).toThrow(RangeError);
  });
});

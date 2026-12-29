import { describe, expect, it } from 'vitest';
import { invoiceTotalCents, lineTotalCents } from '../src/index';

const line = (amountCents: number, discountPercent: number) => ({ amountCents, discountPercent });

describe('lineTotalCents', () => {
  it.each([
    [5, 10, 4], // discount 0.5 -> 1
    [15, 10, 13], // discount 1.5 -> 2
    [4, 10, 4], // discount 0.4 -> 0
    [6, 10, 5], // discount 0.6 -> 1
    [1, 50, 0],
    [999, 0, 999],
    [999, 100, 0],
    [0, 50, 0],
    [Number.MAX_SAFE_INTEGER, 50, 4503599627370495], // discount ends in .5
  ])('%i cents at %i%% costs %i', (amount, percent, expected) => {
    expect(lineTotalCents(line(amount, percent))).toBe(expected);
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
  ])('rejects amount %s, discount %s', (amount, percent) => {
    expect(() => lineTotalCents(line(amount, percent))).toThrow(RangeError);
  });
});

describe('invoiceTotalCents', () => {
  it('is 0 with no lines', () => {
    expect(invoiceTotalCents([])).toBe(0);
  });

  it('rounds each line, not the total', () => {
    // Rounding the discount once on the total would give 9.
    expect(invoiceTotalCents([line(5, 10), line(5, 10)])).toBe(8);
  });

  it('rejects an invalid line', () => {
    expect(() => invoiceTotalCents([line(100, 0), line(-1, 0)])).toThrow(RangeError);
  });
});

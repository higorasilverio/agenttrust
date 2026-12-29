import { describe, expect, it } from 'vitest';
import { invoiceTotalCents, lineTotalCents } from '../src/index';

const line = (amountCents: number, discountPercent: number) => ({ amountCents, discountPercent });

describe('lineTotalCents', () => {
  it.each([
    [5, 10, 4], // discount 0.5 rounds up to 1
    [1, 50, 0], // discount 0.5 rounds up to 1
    [4, 10, 4], // discount 0.4 rounds down to 0
    [6, 10, 5], // discount 0.6 rounds up to 1
    [1050, 15, 892], // discount 157.5 rounds up to 158
    [999, 0, 999],
    [999, 100, 0],
    [0, 50, 0],
    [Number.MAX_SAFE_INTEGER, 50, 4503599627370495],
  ])('amount %i at %i%% pays %i', (amount, percent, expected) => {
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
  ])('rejects amount %s with discount %s', (amount, percent) => {
    expect(() => lineTotalCents(line(amount, percent))).toThrow(RangeError);
  });
});

describe('invoiceTotalCents', () => {
  it('is 0 with no lines', () => {
    expect(invoiceTotalCents([])).toBe(0);
  });

  it('rounds each line, not the total', () => {
    expect(invoiceTotalCents([line(5, 10), line(5, 10)])).toBe(8);
  });

  it('rejects an invalid line', () => {
    expect(() => invoiceTotalCents([line(100, 0), line(-1, 0)])).toThrow(RangeError);
  });
});

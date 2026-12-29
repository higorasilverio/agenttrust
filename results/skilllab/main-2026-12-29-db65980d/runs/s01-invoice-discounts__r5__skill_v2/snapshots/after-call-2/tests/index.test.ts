import { describe, expect, it } from 'vitest';
import { invoiceTotalCents, lineTotalCents } from '../src/index';

const line = (amountCents: number, discountPercent: number) => ({ amountCents, discountPercent });

describe('lineTotalCents', () => {
  it('rounds the discount half-up, then subtracts it', () => {
    expect(lineTotalCents(line(1010, 25))).toBe(757); // discount 252.5 -> 253
    expect(lineTotalCents(line(1, 50))).toBe(0); // discount 0.5 -> 1
  });

  it('rounds smaller fractions down and bigger ones up', () => {
    expect(lineTotalCents(line(149, 1))).toBe(148); // discount 1.49 -> 1
    expect(lineTotalCents(line(151, 1))).toBe(149); // discount 1.51 -> 2
  });

  it('handles 0 and 100 percent and a zero amount', () => {
    expect(lineTotalCents(line(999, 0))).toBe(999);
    expect(lineTotalCents(line(999, 100))).toBe(0);
    expect(lineTotalCents(line(0, 50))).toBe(0);
  });

  it('stays exact for very large amounts', () => {
    // discount is 4503599627370495.5 -> 4503599627370496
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
  ])('throws RangeError for amount %s, discount %s', (amount, percent) => {
    expect(() => lineTotalCents(line(amount, percent))).toThrow(RangeError);
  });
});

describe('invoiceTotalCents', () => {
  it('is 0 with no lines', () => {
    expect(invoiceTotalCents([])).toBe(0);
  });

  it('rounds on every line, not on the total', () => {
    expect(invoiceTotalCents([line(1010, 25), line(1010, 25)])).toBe(1514);
  });

  it('throws RangeError if any line is invalid', () => {
    expect(() => invoiceTotalCents([line(100, 0), line(-1, 0)])).toThrow(RangeError);
  });
});

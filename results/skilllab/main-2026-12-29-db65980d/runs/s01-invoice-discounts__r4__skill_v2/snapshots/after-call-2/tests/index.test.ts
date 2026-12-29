import { describe, expect, it } from 'vitest';
import { invoiceTotalCents, lineTotalCents } from '../src/index';

const line = (amountCents: number, discountPercent: number) => ({ amountCents, discountPercent });

describe('lineTotalCents', () => {
  it('rounds the amount paid half-up, not the discount', () => {
    expect(lineTotalCents(line(105, 10))).toBe(95); // 94.5
  });

  it('rounds smaller fractions down and bigger ones up', () => {
    expect(lineTotalCents(line(104, 10))).toBe(94); // 93.6
    expect(lineTotalCents(line(103, 10))).toBe(93); // 92.7
    expect(lineTotalCents(line(101, 10))).toBe(91); // 90.9
    expect(lineTotalCents(line(102, 10))).toBe(92); // 91.8
    expect(lineTotalCents(line(99, 33))).toBe(66); // 66.33
  });

  it('handles 0 and 100 percent discounts and a zero amount', () => {
    expect(lineTotalCents(line(999, 0))).toBe(999);
    expect(lineTotalCents(line(999, 100))).toBe(0);
    expect(lineTotalCents(line(0, 50))).toBe(0);
  });

  it('stays exact for large amounts', () => {
    expect(lineTotalCents(line(Number.MAX_SAFE_INTEGER, 50))).toBe(4503599627370496);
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
  ])('throws RangeError for amount %s, discount %s', (amount, discount) => {
    expect(() => lineTotalCents(line(amount, discount))).toThrow(RangeError);
  });
});

describe('invoiceTotalCents', () => {
  it('is 0 with no lines', () => {
    expect(invoiceTotalCents([])).toBe(0);
  });

  it('sums rounded line totals', () => {
    // Rounding only the total would give 189.
    expect(invoiceTotalCents([line(105, 10), line(105, 10)])).toBe(190);
  });

  it('throws RangeError if any line is invalid', () => {
    expect(() => invoiceTotalCents([line(100, 0), line(-1, 0)])).toThrow(RangeError);
  });
});

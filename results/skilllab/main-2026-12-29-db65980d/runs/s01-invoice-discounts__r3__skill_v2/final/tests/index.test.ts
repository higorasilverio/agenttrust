import { describe, expect, it } from 'vitest';
import { invoiceTotalCents, lineTotalCents } from '../src/index';

const line = (amountCents: number, discountPercent: number) => ({ amountCents, discountPercent });

describe('lineTotalCents', () => {
  it('rounds a half-cent discount up, then subtracts it', () => {
    expect(lineTotalCents(line(5, 50))).toBe(2);
    expect(lineTotalCents(line(1, 50))).toBe(0);
  });

  it('rounds smaller fractions down and bigger ones up', () => {
    expect(lineTotalCents(line(149, 1))).toBe(148); // discount 1.49
    expect(lineTotalCents(line(151, 1))).toBe(149); // discount 1.51
  });

  it('handles 0 and 100 percent discounts and a zero amount', () => {
    expect(lineTotalCents(line(999, 0))).toBe(999);
    expect(lineTotalCents(line(999, 100))).toBe(0);
    expect(lineTotalCents(line(0, 50))).toBe(0);
  });

  it('stays exact for very large amounts', () => {
    // discount = 4503599627370495.5, rounded up
    expect(lineTotalCents(line(Number.MAX_SAFE_INTEGER, 50))).toBe(4503599627370495);
  });

  it.each([-1, 1.5, NaN, Infinity])('rejects amountCents %s', (amount) => {
    expect(() => lineTotalCents(line(amount, 10))).toThrow(RangeError);
  });

  it.each([-1, 101, 2.5, NaN, Infinity])('rejects discountPercent %s', (percent) => {
    expect(() => lineTotalCents(line(100, percent))).toThrow(RangeError);
  });
});

describe('invoiceTotalCents', () => {
  it('is 0 for no lines', () => {
    expect(invoiceTotalCents([])).toBe(0);
  });

  it('rounds each line, not the total', () => {
    // Rounding once on the total would give 5.
    expect(invoiceTotalCents([line(5, 50), line(5, 50)])).toBe(4);
  });

  it('rejects an invoice with an invalid line', () => {
    expect(() => invoiceTotalCents([line(100, 0), line(100, 101)])).toThrow(RangeError);
  });
});

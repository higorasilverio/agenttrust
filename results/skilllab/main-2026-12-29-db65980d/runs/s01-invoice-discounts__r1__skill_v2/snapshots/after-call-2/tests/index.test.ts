import { describe, expect, it } from 'vitest';
import { invoiceTotalCents, lineTotalCents } from '../src/index';

const line = (amountCents: number, discountPercent: number) => ({ amountCents, discountPercent });

describe('lineTotalCents', () => {
  it('rounds a half-cent discount up, so the customer pays less', () => {
    expect(lineTotalCents(line(101, 50))).toBe(50);
    expect(lineTotalCents(line(10, 25))).toBe(7);
  });

  it('rounds the discount to the nearest cent', () => {
    expect(lineTotalCents(line(149, 1))).toBe(148); // discount 1.49
    expect(lineTotalCents(line(151, 1))).toBe(149); // discount 1.51
  });

  it('handles 0% and 100% discounts and a zero amount', () => {
    expect(lineTotalCents(line(999, 0))).toBe(999);
    expect(lineTotalCents(line(999, 100))).toBe(0);
    expect(lineTotalCents(line(0, 50))).toBe(0);
  });

  it('stays exact for large amounts', () => {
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
    expect(invoiceTotalCents([line(101, 50), line(101, 50)])).toBe(100);
  });

  it('rejects an invalid line', () => {
    expect(() => invoiceTotalCents([line(100, 0), line(-1, 0)])).toThrow(RangeError);
  });
});

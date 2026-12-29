import { describe, expect, it } from 'vitest';
import { invoiceTotalCents, lineTotalCents } from '../src/index';

const line = (amountCents: number, discountPercent: number) => ({ amountCents, discountPercent });

describe('lineTotalCents', () => {
  it('rounds the amount left after the discount half-up', () => {
    expect(lineTotalCents(line(50, 1))).toBe(50); // 49.5
    expect(lineTotalCents(line(10, 25))).toBe(8); // 7.5
  });

  it('rounds smaller fractions down and bigger ones up', () => {
    expect(lineTotalCents(line(49, 1))).toBe(49); // 48.51
    expect(lineTotalCents(line(51, 1))).toBe(50); // 50.49
  });

  it('handles 0 and 100 percent discounts and a zero amount', () => {
    expect(lineTotalCents(line(1234, 0))).toBe(1234);
    expect(lineTotalCents(line(1234, 100))).toBe(0);
    expect(lineTotalCents(line(0, 50))).toBe(0);
  });

  it('stays exact for large amounts', () => {
    expect(lineTotalCents(line(Number.MAX_SAFE_INTEGER, 0))).toBe(Number.MAX_SAFE_INTEGER);
  });

  it.each([-1, 1.5, NaN, Infinity])('rejects amountCents %s', (amount) => {
    expect(() => lineTotalCents(line(amount, 0))).toThrow(RangeError);
  });

  it.each([-1, 101, 1.5, NaN, Infinity])('rejects discountPercent %s', (percent) => {
    expect(() => lineTotalCents(line(100, percent))).toThrow(RangeError);
  });
});

describe('invoiceTotalCents', () => {
  it('is 0 for no lines', () => {
    expect(invoiceTotalCents([])).toBe(0);
  });

  it('rounds each line, not the total', () => {
    // 49.5 + 49.5 = 99, but each line rounds to 50.
    expect(invoiceTotalCents([line(50, 1), line(50, 1)])).toBe(100);
  });

  it('rejects an invalid line', () => {
    expect(() => invoiceTotalCents([line(100, 0), line(-1, 0)])).toThrow(RangeError);
  });
});

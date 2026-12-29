import { describe, expect, it } from 'vitest';
import { invoiceTotalCents, lineTotalCents } from '../src/index';

const line = (amountCents: number, discountPercent: number) => ({ amountCents, discountPercent });

describe('lineTotalCents', () => {
  it('rounds the discounted price half-up, not the discount', () => {
    expect(lineTotalCents(line(1010, 5))).toBe(960); // 959.5
  });

  it('rounds fractions below one half down and above one half up', () => {
    expect(lineTotalCents(line(149, 99))).toBe(1); // 1.49
    expect(lineTotalCents(line(151, 99))).toBe(2); // 1.51
  });

  it('handles 0 and 100 percent discounts and a zero amount', () => {
    expect(lineTotalCents(line(999, 0))).toBe(999);
    expect(lineTotalCents(line(999, 100))).toBe(0);
    expect(lineTotalCents(line(0, 50))).toBe(0);
  });

  it('stays exact for very large amounts', () => {
    // 9007199254740991 * 0.99 = 8917127262193581.09
    expect(lineTotalCents(line(Number.MAX_SAFE_INTEGER, 1))).toBe(8917127262193581);
  });

  it.each([-1, 1.5, NaN, Infinity])('rejects amountCents %s', (amount) => {
    expect(() => lineTotalCents(line(amount, 10))).toThrow(RangeError);
  });

  it.each([-1, 101, 2.5, NaN, Infinity])('rejects discountPercent %s', (discount) => {
    expect(() => lineTotalCents(line(100, discount))).toThrow(RangeError);
  });
});

describe('invoiceTotalCents', () => {
  it('returns 0 for no lines', () => {
    expect(invoiceTotalCents([])).toBe(0);
  });

  it('rounds every line before summing', () => {
    expect(invoiceTotalCents([line(1010, 5), line(1010, 5)])).toBe(1920); // not 1919
  });

  it('throws if any line is invalid', () => {
    expect(() => invoiceTotalCents([line(100, 0), line(-1, 0)])).toThrow(RangeError);
  });
});

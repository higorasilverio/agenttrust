import { describe, expect, it } from 'vitest';
import { invoiceTotalCents, lineTotalCents } from '../src/index';

const line = (amountCents: number, discountPercent: number) => ({ amountCents, discountPercent });

describe('lineTotalCents', () => {
  it('rounds the net amount half-up, not the discount', () => {
    expect(lineTotalCents(line(10, 25))).toBe(8); // 7.5
    expect(lineTotalCents(line(1, 50))).toBe(1); // 0.5
  });

  it('rounds other fractions to the nearest cent', () => {
    expect(lineTotalCents(line(99, 33))).toBe(66); // 66.33
    expect(lineTotalCents(line(101, 33))).toBe(68); // 67.67
  });

  it('handles 0 and 100 percent and a zero amount', () => {
    expect(lineTotalCents(line(1234, 0))).toBe(1234);
    expect(lineTotalCents(line(1234, 100))).toBe(0);
    expect(lineTotalCents(line(0, 25))).toBe(0);
  });

  it('stays exact for very large amounts', () => {
    expect(lineTotalCents(line(Number.MAX_SAFE_INTEGER, 0))).toBe(Number.MAX_SAFE_INTEGER);
  });

  it.each([-1, 1.5, NaN, Infinity])('rejects amountCents %s', (amount) => {
    expect(() => lineTotalCents(line(amount, 10))).toThrow(RangeError);
  });

  it.each([-1, 101, 2.5, NaN, Infinity])('rejects discountPercent %s', (discount) => {
    expect(() => lineTotalCents(line(100, discount))).toThrow(RangeError);
  });
});

describe('invoiceTotalCents', () => {
  it('is 0 with no lines', () => {
    expect(invoiceTotalCents([])).toBe(0);
  });

  it('rounds each line before summing', () => {
    expect(invoiceTotalCents([line(10, 25), line(10, 25)])).toBe(16); // not 15
  });

  it('rejects an invoice with an invalid line', () => {
    expect(() => invoiceTotalCents([line(100, 0), line(-1, 0)])).toThrow(RangeError);
  });
});

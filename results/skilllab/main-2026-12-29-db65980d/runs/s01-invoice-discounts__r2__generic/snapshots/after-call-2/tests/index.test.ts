import { describe, expect, it } from 'vitest';
import { invoiceTotalCents, lineTotalCents } from '../src/index';

const line = (amountCents: number, discountPercent: number) => ({ amountCents, discountPercent });

describe('lineTotalCents', () => {
  it('rounds the payable amount half-up', () => {
    expect(lineTotalCents(line(999, 50))).toBe(500);
    expect(lineTotalCents(line(1, 50))).toBe(1);
  });

  it('rounds other fractions to the nearest cent', () => {
    expect(lineTotalCents(line(149, 99))).toBe(1); // 1.49
    expect(lineTotalCents(line(151, 99))).toBe(2); // 1.51
  });

  it('handles 0 and 100 percent and a zero amount', () => {
    expect(lineTotalCents(line(1234, 0))).toBe(1234);
    expect(lineTotalCents(line(1234, 100))).toBe(0);
    expect(lineTotalCents(line(0, 50))).toBe(0);
  });

  it('stays exact for large amounts', () => {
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

  it('rounds each line, not the total', () => {
    expect(invoiceTotalCents([line(1, 50), line(1, 50)])).toBe(2);
  });

  it('rejects an invalid line', () => {
    expect(() => invoiceTotalCents([line(100, 0), line(-1, 0)])).toThrow(RangeError);
  });
});

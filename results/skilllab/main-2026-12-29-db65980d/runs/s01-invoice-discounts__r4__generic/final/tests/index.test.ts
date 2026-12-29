import { describe, expect, it } from 'vitest';
import { invoiceTotalCents, lineTotalCents } from '../src/index';

const line = (amountCents: number, discountPercent: number) => ({ amountCents, discountPercent });

describe('lineTotalCents', () => {
  it('rounds the payable amount half-up, not the discount', () => {
    expect(lineTotalCents(line(5, 10))).toBe(5); // 4.5
    expect(lineTotalCents(line(1, 50))).toBe(1); // 0.5
  });

  it('rounds smaller fractions down and bigger ones up', () => {
    expect(lineTotalCents(line(1, 51))).toBe(0); // 0.49
    expect(lineTotalCents(line(1, 49))).toBe(1); // 0.51
  });

  it('handles 0% and 100% discounts and a zero amount', () => {
    expect(lineTotalCents(line(999, 0))).toBe(999);
    expect(lineTotalCents(line(999, 100))).toBe(0);
    expect(lineTotalCents(line(0, 33))).toBe(0);
  });

  it('stays exact for large amounts', () => {
    const amount = Number.MAX_SAFE_INTEGER;
    const expected = Number((BigInt(amount) * 67n + 50n) / 100n);
    expect(lineTotalCents(line(amount, 33))).toBe(expected);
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

  it('rounds every line, not the total', () => {
    expect(invoiceTotalCents([line(5, 10), line(5, 10)])).toBe(10); // exact total is 9
  });

  it('throws RangeError for an invalid line', () => {
    expect(() => invoiceTotalCents([line(100, 0), line(-1, 0)])).toThrow(RangeError);
  });
});

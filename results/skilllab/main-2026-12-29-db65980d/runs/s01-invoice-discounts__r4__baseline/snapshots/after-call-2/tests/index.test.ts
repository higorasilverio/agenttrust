import { describe, expect, it } from 'vitest';
import { invoiceTotalCents, lineTotalCents } from '../src/index';

const line = (amountCents: number, discountPercent: number) => ({ amountCents, discountPercent });

describe('lineTotalCents', () => {
  it.each([
    [999, 50, 500], // 499.5 goes up; the discount is not rounded by itself
    [1, 50, 1],
    [149, 1, 148], // 147.51
    [151, 1, 149], // 149.49
    [1000, 0, 1000],
    [1000, 100, 0],
    [0, 37, 0],
    [Number.MAX_SAFE_INTEGER, 0, Number.MAX_SAFE_INTEGER],
  ])('amount %i with discount %i is %i', (amount, discount, expected) => {
    expect(lineTotalCents(line(amount, discount))).toBe(expected);
  });

  it.each([
    [-1, 0],
    [1.5, 0],
    [NaN, 0],
    [Infinity, 0],
    [100, -1],
    [100, 101],
    [100, 0.5],
    [100, NaN],
  ])('rejects amount %d with discount %d', (amount, discount) => {
    expect(() => lineTotalCents(line(amount, discount))).toThrow(RangeError);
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

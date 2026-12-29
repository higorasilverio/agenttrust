import { describe, expect, it } from 'vitest';
import { invoiceTotalCents, lineTotalCents } from '../src/index';

const line = (amountCents: number, discountPercent: number) => ({ amountCents, discountPercent });

describe('lineTotalCents', () => {
  it.each([
    [10, 25, 8], // 7.5 goes up
    [1, 50, 1], // 0.5 goes up
    [10, 26, 7], // 7.4 goes down
    [10, 24, 8], // 7.6 goes up
    [999, 0, 999],
    [999, 100, 0],
    [0, 50, 0],
    [Number.MAX_SAFE_INTEGER, 0, Number.MAX_SAFE_INTEGER],
  ])('amount %i with %i%% off is %i', (amount, discount, expected) => {
    expect(lineTotalCents(line(amount, discount))).toBe(expected);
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
  ])('rejects amount %s, discount %s', (amount, discount) => {
    expect(() => lineTotalCents(line(amount, discount))).toThrow(RangeError);
  });
});

describe('invoiceTotalCents', () => {
  it('is 0 with no lines', () => {
    expect(invoiceTotalCents([])).toBe(0);
  });

  it('rounds each line, not the total', () => {
    expect(invoiceTotalCents([line(10, 25), line(10, 25)])).toBe(16);
  });

  it('rejects an invalid line', () => {
    expect(() => invoiceTotalCents([line(10, 0), line(-1, 0)])).toThrow(RangeError);
  });
});

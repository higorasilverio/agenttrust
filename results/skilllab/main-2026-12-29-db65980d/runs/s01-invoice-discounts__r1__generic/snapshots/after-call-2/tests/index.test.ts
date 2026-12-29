import { describe, expect, it } from 'vitest';
import { invoiceTotalCents, lineTotalCents } from '../src/index';

const line = (amountCents: number, discountPercent: number) => ({ amountCents, discountPercent });

describe('lineTotalCents', () => {
  it.each([
    [5, 10, 4], // discount 0.5 rounds up to 1
    [250, 1, 247], // discount 2.5 rounds up to 3
    [4, 10, 4], // discount 0.4 rounds down to 0
    [6, 10, 5], // discount 0.6 rounds up to 1
    [1000, 0, 1000],
    [999, 100, 0],
    [0, 50, 0],
  ])('%i cents at %i percent off is %i', (amount, percent, expected) => {
    expect(lineTotalCents(line(amount, percent))).toBe(expected);
  });

  it('stays exact for very large amounts', () => {
    const amount = 9007199254740991;
    const expected = Number(BigInt(amount) - (BigInt(amount) * 99n + 50n) / 100n);
    expect(lineTotalCents(line(amount, 99))).toBe(expected);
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
  ])('rejects amount %d with discount %d', (amount, percent) => {
    expect(() => lineTotalCents(line(amount, percent))).toThrow(RangeError);
  });
});

describe('invoiceTotalCents', () => {
  it('is 0 for no lines', () => {
    expect(invoiceTotalCents([])).toBe(0);
  });

  it('rounds each line, not the total', () => {
    expect(invoiceTotalCents([line(5, 10), line(5, 10)])).toBe(8);
  });

  it('rejects an invalid line', () => {
    expect(() => invoiceTotalCents([line(100, 0), line(100, 101)])).toThrow(RangeError);
  });
});

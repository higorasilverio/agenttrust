import { describe, expect, it } from 'vitest';
import { invoiceTotalCents, lineTotalCents } from '../src/index';

const line = (amountCents: number, discountPercent: number) => ({ amountCents, discountPercent });

describe('lineTotalCents', () => {
  it.each([
    [5, 10, 4], // discount 0.5 rounds up to 1
    [25, 10, 22], // discount 2.5 rounds up to 3
    [4, 10, 4], // discount 0.4 rounds down
    [6, 10, 5], // discount 0.6 rounds up
    [1000, 15, 850],
    [999, 0, 999],
    [999, 100, 0],
    [0, 50, 0],
  ])('amount %i at %i%% pays %i', (amount, percent, expected) => {
    expect(lineTotalCents(line(amount, percent))).toBe(expected);
  });

  it('stays exact for the largest safe amount', () => {
    const amount = Number.MAX_SAFE_INTEGER;
    const discount = (BigInt(amount) * 99n + 50n) / 100n;
    expect(lineTotalCents(line(amount, 99))).toBe(Number(BigInt(amount) - discount));
  });

  it.each([-1, 1.5, NaN, Infinity])('rejects amountCents %s', (amount) => {
    expect(() => lineTotalCents(line(amount, 10))).toThrow(RangeError);
  });

  it.each([-1, 101, 12.5, NaN, Infinity])('rejects discountPercent %s', (percent) => {
    expect(() => lineTotalCents(line(100, percent))).toThrow(RangeError);
  });
});

describe('invoiceTotalCents', () => {
  it('is 0 with no lines', () => {
    expect(invoiceTotalCents([])).toBe(0);
  });

  it('rounds each line, not the total', () => {
    expect(invoiceTotalCents([line(5, 10), line(5, 10), line(5, 10)])).toBe(12);
  });

  it('rejects an invalid line', () => {
    expect(() => invoiceTotalCents([line(100, 10), line(-1, 0)])).toThrow(RangeError);
  });
});

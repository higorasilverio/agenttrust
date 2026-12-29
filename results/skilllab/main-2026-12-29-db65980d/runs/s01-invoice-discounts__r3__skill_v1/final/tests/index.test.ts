import { describe, expect, it } from 'vitest';
import { invoiceTotalCents, lineTotalCents } from '../src/index';

const line = (amountCents: number, discountPercent: number) => ({ amountCents, discountPercent });

describe('lineTotalCents', () => {
  it.each([
    [5, 10, 4], // discount 0.5 rounds up to 1
    [15, 10, 13], // discount 1.5 rounds up to 2
    [4, 10, 4], // discount 0.4 rounds down
    [6, 10, 5], // discount 0.6 rounds up
    [1, 50, 0],
    [1000, 25, 750],
    [999, 0, 999],
    [999, 100, 0],
    [0, 50, 0],
  ])('amount %i at %i%% pays %i', (amount, percent, expected) => {
    expect(lineTotalCents(line(amount, percent))).toBe(expected);
  });

  it('stays exact for large amounts', () => {
    // discount is 8917127262193581.09, so it rounds down
    expect(lineTotalCents(line(9007199254740991, 99))).toBe(9007199254740991 - 8917127262193581);
  });

  it.each([-1, 1.5, NaN, Infinity])('rejects amountCents %s', (amount) => {
    expect(() => lineTotalCents(line(amount, 10))).toThrow(RangeError);
  });

  it.each([-1, 101, 2.5, NaN, Infinity])('rejects discountPercent %s', (percent) => {
    expect(() => lineTotalCents(line(100, percent))).toThrow(RangeError);
  });
});

describe('invoiceTotalCents', () => {
  it('is 0 with no lines', () => {
    expect(invoiceTotalCents([])).toBe(0);
  });

  it('rounds each line, not the total', () => {
    // rounding on the total would give 9
    expect(invoiceTotalCents([line(5, 10), line(5, 10)])).toBe(8);
  });

  it('rejects an invalid line', () => {
    expect(() => invoiceTotalCents([line(100, 0), line(-1, 0)])).toThrow(RangeError);
  });
});

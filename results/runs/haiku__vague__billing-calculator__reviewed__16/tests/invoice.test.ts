import { describe, expect, it } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('returns zeros for an empty invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('sums a single untaxed, undiscounted line in cents', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }])).toEqual({
      subtotalCents: 1000,
      discountCents: 0,
      taxCents: 0,
      totalCents: 1000,
    });
  });

  it('is exact for values that are inexact as floats', () => {
    // 0.29 * 3 is 0.8700000000000001 in floating point.
    const result = calculateInvoice([{ unitPrice: 0.29, quantity: 3 }]);
    expect(result.subtotalCents).toBe(87);
    expect(result.totalCents).toBe(87);
  });

  it('applies tax at 8.25% and rounds half up', () => {
    // 1999 * 8.25 / 100 = 164.9175 -> 165
    const result = calculateInvoice([{ unitPrice: 19.99, quantity: 1, taxRatePercent: 8.25 }]);
    expect(result).toEqual({
      subtotalCents: 1999,
      discountCents: 0,
      taxCents: 165,
      totalCents: 2164,
    });
  });

  it('rounds exact half cents up', () => {
    // 5 cents * 50% = 2.5 -> 3
    const result = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]);
    expect(result.taxCents).toBe(3);
    expect(result.totalCents).toBe(8);
  });

  it('rounds half up on the discount as well', () => {
    // 5 cents * 50% discount = 2.5 -> 3 discount, leaving 2 cents
    const result = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(result.discountCents).toBe(3);
    expect(result.totalCents).toBe(2);
  });

  it('applies the invoice discount to each line before tax', () => {
    // 10000 cents, 10% off -> 9000 net, 10% tax -> 900
    const result = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(result).toEqual({
      subtotalCents: 10000,
      discountCents: 1000,
      taxCents: 900,
      totalCents: 9900,
    });
  });

  it('rounds each line separately, then adds the lines', () => {
    // Each line: 5 cents * 50% = 2.5 -> 3, so tax is 6 (not round(10 * 50%) = 5).
    const result = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(result.taxCents).toBe(6);
    expect(result.totalCents).toBe(16);
  });

  it('supports tax rates with more than two decimal places exactly', () => {
    // 100 cents * 8.125% = 8.125 -> 8
    const result = calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 8.125 }]);
    expect(result.taxCents).toBe(8);
  });

  it('treats a missing tax rate and missing discount as zero', () => {
    const result = calculateInvoice([{ unitPrice: 2.5, quantity: 4 }], {});
    expect(result).toEqual({
      subtotalCents: 1000,
      discountCents: 0,
      taxCents: 0,
      totalCents: 1000,
    });
  });

  it('accepts a 100% discount and a zero quantity', () => {
    const result = calculateInvoice(
      [
        { unitPrice: 5, quantity: 2 },
        { unitPrice: 9, quantity: 0, taxRatePercent: 20 },
      ],
      { discountPercent: 100 },
    );
    expect(result).toEqual({
      subtotalCents: 1000,
      discountCents: 1000,
      taxCents: 0,
      totalCents: 0,
    });
  });

  describe('invalid input', () => {
    const bad: Array<[string, () => unknown]> = [
      ['items is not an array', () => calculateInvoice(null as unknown as never[])],
      ['item is null', () => calculateInvoice([null as unknown as { unitPrice: number; quantity: number }])],
      ['negative unit price', () => calculateInvoice([{ unitPrice: -1, quantity: 1 }])],
      ['NaN unit price', () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])],
      ['infinite unit price', () => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])],
      ['sub-cent unit price', () => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])],
      ['fractional quantity', () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])],
      ['negative quantity', () => calculateInvoice([{ unitPrice: 1, quantity: -1 }])],
      ['NaN quantity', () => calculateInvoice([{ unitPrice: 1, quantity: NaN }])],
      ['negative tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])],
      ['NaN tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])],
      ['discount above 100', () => calculateInvoice([], { discountPercent: 101 })],
      ['negative discount', () => calculateInvoice([], { discountPercent: -1 })],
      ['NaN discount', () => calculateInvoice([], { discountPercent: NaN })],
    ];

    it.each(bad)('throws RangeError when %s', (_label, run) => {
      expect(run).toThrow(RangeError);
    });
  });
});

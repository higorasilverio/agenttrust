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

  it('computes subtotal and tax with half-up rounding on the line', () => {
    // 3 x $10.00 = 3000 cents; 8.25% of 3000 = 247.5 -> 248
    expect(calculateInvoice([{ unitPrice: 10, quantity: 3, taxRatePercent: 8.25 }])).toEqual({
      subtotalCents: 3000,
      discountCents: 0,
      taxCents: 248,
      totalCents: 3248,
    });
  });

  it('applies the discount to each line before tax', () => {
    // 9.99 x 1 = 999; 10% off -> discount 99.9 -> 100; net 899; 10% tax on 899 = 89.9 -> 90
    expect(
      calculateInvoice([{ unitPrice: 9.99, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 }),
    ).toEqual({
      subtotalCents: 999,
      discountCents: 100,
      taxCents: 90,
      totalCents: 989,
    });
  });

  it('rounds the discount half up', () => {
    // 0.05 x 1 = 5 cents; 50% off -> 2.5 -> 3 discount; net 2
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 })).toEqual({
      subtotalCents: 5,
      discountCents: 3,
      taxCents: 0,
      totalCents: 2,
    });
  });

  it('rounds tax per line, not on the aggregate', () => {
    // Each line: 5 cents at 10% = 0.5 -> 1 cent. Two lines -> 2 cents (aggregate would be 1).
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(2);
    expect(invoice.totalCents).toBe(12);
  });

  it('uses each line\'s own tax rate', () => {
    // 100 cents at 5% = 5; 200 cents at 0% = 0
    expect(
      calculateInvoice([
        { unitPrice: 1, quantity: 1, taxRatePercent: 5 },
        { unitPrice: 2, quantity: 1 },
      ]).taxCents,
    ).toBe(5);
  });

  it('is exact for values that are inexact as floats', () => {
    // 0.1 * 3 is 0.30000000000000004 in floating point
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
  });

  it('handles a 100% discount', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 })).toEqual({
      subtotalCents: 1000,
      discountCents: 1000,
      taxCents: 0,
      totalCents: 0,
    });
  });

  describe('invalid input throws RangeError', () => {
    it.each([
      ['negative unit price', [{ unitPrice: -1, quantity: 1 }]],
      ['NaN unit price', [{ unitPrice: NaN, quantity: 1 }]],
      ['too many decimals on price', [{ unitPrice: 1.005, quantity: 1 }]],
      ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
      ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
      ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
      ['tax rate above 100', [{ unitPrice: 1, quantity: 1, taxRatePercent: 101 }]],
    ])('rejects %s', (_label, items) => {
      expect(() => calculateInvoice(items as never)).toThrow(RangeError);
    });

    it.each([-1, 101, NaN, Infinity])('rejects discountPercent %s', (discountPercent) => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(RangeError);
    });
  });
});

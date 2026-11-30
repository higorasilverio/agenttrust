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

  it('computes subtotal and total with no tax or discount', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }])).toEqual({
      subtotalCents: 5997,
      discountCents: 0,
      taxCents: 0,
      totalCents: 5997,
    });
  });

  it('rounds tax half up on a line (0.05 at 50% -> 0.025 -> 3 cents)', () => {
    // 5 cents * 50% = 2.5 cents -> 3 cents
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }])).toEqual({
      subtotalCents: 5,
      discountCents: 0,
      taxCents: 3,
      totalCents: 8,
    });
  });

  it('rounds tax down when below half a cent', () => {
    // 597 cents * 8.25% = 49.2525 -> 49 cents
    expect(
      calculateInvoice([{ unitPrice: 1.99, quantity: 3, taxRatePercent: 8.25 }]),
    ).toEqual({
      subtotalCents: 597,
      discountCents: 0,
      taxCents: 49,
      totalCents: 646,
    });
  });

  it('rounds each line before summing tax (not on the total)', () => {
    // Each line: 0.05 * 10% = 0.5 cents -> 1 cent each, so 2 cents total.
    // Rounding the aggregate (1 cent) would be wrong.
    const result = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(result.taxCents).toBe(2);
    expect(result.totalCents).toBe(12);
  });

  it('applies the discount to each line before tax', () => {
    // 10.00 with 10% off -> discount 1.00, net 9.00, tax 9.00 * 10% = 0.90
    expect(
      calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], {
        discountPercent: 10,
      }),
    ).toEqual({
      subtotalCents: 1000,
      discountCents: 100,
      taxCents: 90,
      totalCents: 990,
    });
  });

  it('rounds the discount half up per line', () => {
    // 0.15 * 10% = 1.5 cents -> discount 2 cents, net 13 cents, no tax
    expect(calculateInvoice([{ unitPrice: 0.15, quantity: 1 }], { discountPercent: 10 })).toEqual({
      subtotalCents: 15,
      discountCents: 2,
      taxCents: 0,
      totalCents: 13,
    });
  });

  it('uses exact arithmetic for values that are inexact as floats', () => {
    // 19.99 * 100 is not exactly 1999 in floating point
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 1 }]).subtotalCents).toBe(1999);
  });

  it('handles a 100% discount', () => {
    expect(
      calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 7 }], {
        discountPercent: 100,
      }),
    ).toEqual({
      subtotalCents: 1000,
      discountCents: 1000,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('treats a missing tax rate and discount as zero', () => {
    expect(calculateInvoice([{ unitPrice: 2, quantity: 2 }], {})).toEqual({
      subtotalCents: 400,
      discountCents: 0,
      taxCents: 0,
      totalCents: 400,
    });
  });

  describe('invalid input', () => {
    it('throws RangeError for a negative unit price', () => {
      expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    });

    it('throws RangeError for a non-finite unit price', () => {
      expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    });

    it('throws RangeError for a unit price with more than 2 decimal places', () => {
      expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
    });

    it('throws RangeError for a negative or fractional quantity', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    });

    it('throws RangeError for a negative or non-finite tax rate', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(
        RangeError,
      );
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])).toThrow(
        RangeError,
      );
    });

    it('throws RangeError for a discount outside 0 to 100', () => {
      expect(() => calculateInvoice([], { discountPercent: -1 })).toThrow(RangeError);
      expect(() => calculateInvoice([], { discountPercent: 100.5 })).toThrow(RangeError);
      expect(() => calculateInvoice([], { discountPercent: NaN })).toThrow(RangeError);
    });
  });
});

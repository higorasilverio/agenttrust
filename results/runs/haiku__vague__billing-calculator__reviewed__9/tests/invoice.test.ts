import { describe, it, expect } from 'vitest';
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

  it('computes a single line with tax and no discount', () => {
    // 2 x $10.00 = $20.00; 8.25% tax = 165 cents
    expect(calculateInvoice([{ unitPrice: 10, quantity: 2, taxRatePercent: 8.25 }])).toEqual({
      subtotalCents: 2000,
      discountCents: 0,
      taxCents: 165,
      totalCents: 2165,
    });
  });

  it('defaults tax and discount to zero', () => {
    expect(calculateInvoice([{ unitPrice: 4.5, quantity: 2 }])).toEqual({
      subtotalCents: 900,
      discountCents: 0,
      taxCents: 0,
      totalCents: 900,
    });
  });

  it('applies the discount before tax', () => {
    // $100.00, 10% off -> $90.00, 10% tax on $90.00 -> $9.00
    expect(
      calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 }),
    ).toEqual({
      subtotalCents: 10000,
      discountCents: 1000,
      taxCents: 900,
      totalCents: 9900,
    });
  });

  it('rounds half up on the discount', () => {
    // 5 cents with 50% off = 2.5 cents discount -> 3 cents
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 })).toEqual({
      subtotalCents: 5,
      discountCents: 3,
      taxCents: 0,
      totalCents: 2,
    });
  });

  it('rounds half up on tax', () => {
    // 101 cents at 50% tax = 50.5 cents -> 51 cents
    expect(calculateInvoice([{ unitPrice: 1.01, quantity: 1, taxRatePercent: 50 }])).toEqual({
      subtotalCents: 101,
      discountCents: 0,
      taxCents: 51,
      totalCents: 152,
    });
  });

  it('rounds each line before summing, not the total', () => {
    // Each line: 1 cent at 50% tax = 0.5 -> 1 cent. Two lines -> 2 cents.
    // Rounding the combined 2 cents at 50% would give 1 cent.
    const invoice = calculateInvoice([
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(invoice.taxCents).toBe(2);
    expect(invoice.totalCents).toBe(2 + 2);
  });

  it('applies a different tax rate to each line', () => {
    // Line 1: $10.00 at 5% = 50 cents. Line 2: $20.00 at 10% = 200 cents.
    expect(
      calculateInvoice([
        { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
        { unitPrice: 20, quantity: 1, taxRatePercent: 10 },
      ]),
    ).toEqual({
      subtotalCents: 3000,
      discountCents: 0,
      taxCents: 250,
      totalCents: 3250,
    });
  });

  it('is exact for values that binary floats get wrong', () => {
    // 0.1 + 0.2 style errors: 19.99 * 3 must be exactly 5997 cents
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
  });

  it('accepts a 100% discount', () => {
    expect(
      calculateInvoice([{ unitPrice: 9.99, quantity: 1, taxRatePercent: 7 }], { discountPercent: 100 }),
    ).toEqual({
      subtotalCents: 999,
      discountCents: 999,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('accepts a quantity of zero', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0, taxRatePercent: 10 }]).totalCents).toBe(0);
  });

  describe('invalid input', () => {
    it('throws RangeError for a negative unit price', () => {
      expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    });

    it('throws RangeError for a unit price with more than 2 decimal places', () => {
      expect(() => calculateInvoice([{ unitPrice: 0.001, quantity: 1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: 1.555, quantity: 1 }])).toThrow(RangeError);
    });

    it('throws RangeError for a non-finite unit price', () => {
      expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    });

    it('throws RangeError for a fractional or negative quantity', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    });

    it('throws RangeError for a negative tax rate', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    });

    it('throws RangeError for a non-finite tax rate', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])).toThrow(RangeError);
    });

    it('throws RangeError for a discount above 100 or below 0', () => {
      expect(() => calculateInvoice([], { discountPercent: 100.01 })).toThrow(RangeError);
      expect(() => calculateInvoice([], { discountPercent: -0.5 })).toThrow(RangeError);
    });

    it('throws RangeError when items is not an array', () => {
      expect(() => calculateInvoice(null as unknown as [])).toThrow(RangeError);
    });
  });
});

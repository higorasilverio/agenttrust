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

  it('sums lines without tax or discount by default', () => {
    expect(calculateInvoice([
      { unitPrice: 0.1, quantity: 3 },
      { unitPrice: 19.99, quantity: 2 },
    ])).toEqual({
      subtotalCents: 30 + 3998,
      discountCents: 0,
      taxCents: 0,
      totalCents: 4028,
    });
  });

  it('avoids floating-point error (0.1 + 0.2 style)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
  });

  it('rounds half up on tax per line', () => {
    // 10 cents * 5% = 0.5 cent -> 1 cent
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }])).toEqual({
      subtotalCents: 10,
      discountCents: 0,
      taxCents: 1,
      totalCents: 11,
    });
  });

  it('rounds down when below half', () => {
    // 10 cents * 4% = 0.4 cent -> 0
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 4 }]).taxCents).toBe(0);
  });

  it('rounds half up on discount per line', () => {
    // 10 cents * 5% = 0.5 cent discount -> 1 cent
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1 }], { discountPercent: 5 })).toEqual({
      subtotalCents: 10,
      discountCents: 1,
      taxCents: 0,
      totalCents: 9,
    });
  });

  it('applies the discount before tax', () => {
    // 100.00 with 10% discount -> 90.00 net; tax 8.25% on 90.00 = 7.425 -> 743 cents
    const invoice = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }],
      { discountPercent: 10 },
    );
    expect(invoice).toEqual({
      subtotalCents: 10000,
      discountCents: 1000,
      taxCents: 743,
      totalCents: 9743,
    });
  });

  it('is not the same as taxing before discounting', () => {
    // Tax before discount would be 825; after discount it is 743.
    const withDiscount = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }],
      { discountPercent: 10 },
    ).taxCents;
    const withoutDiscount = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]).taxCents;
    expect(withDiscount).not.toBe(withoutDiscount);
    expect(withoutDiscount).toBe(825);
  });

  it('supports different tax rates per line and rounds each line separately', () => {
    // Line A: 0.05 * 1 at 8.25% = 0.4125 -> 0
    // Line B: 0.05 * 1 at 10%   = 0.5    -> 1
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(1);
    expect(invoice.totalCents).toBe(10 + 1);
  });

  it('computes the total as subtotal - discount + tax', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 },
        { unitPrice: 5.5, quantity: 2, taxRatePercent: 0 },
      ],
      { discountPercent: 15 },
    );
    expect(invoice.totalCents).toBe(invoice.subtotalCents - invoice.discountCents + invoice.taxCents);
  });

  it('accepts a 100% discount', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8 }], { discountPercent: 100 })).toEqual({
      subtotalCents: 1000,
      discountCents: 1000,
      taxCents: 0,
      totalCents: 0,
    });
  });

  describe('invalid input throws RangeError', () => {
    it('rejects negative unit price', () => {
      expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    });

    it('rejects unit price with more than 2 decimals', () => {
      expect(() => calculateInvoice([{ unitPrice: 0.005, quantity: 1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: 1.234, quantity: 1 }])).toThrow(RangeError);
    });

    it('rejects non-finite unit price', () => {
      expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    });

    it('rejects non-integer or negative quantity', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
    });

    it('rejects negative or non-finite tax rate', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])).toThrow(RangeError);
    });

    it('rejects discount outside 0..100', () => {
      expect(() => calculateInvoice([], { discountPercent: -0.01 })).toThrow(RangeError);
      expect(() => calculateInvoice([], { discountPercent: 100.01 })).toThrow(RangeError);
      expect(() => calculateInvoice([], { discountPercent: NaN })).toThrow(RangeError);
    });
  });
});
